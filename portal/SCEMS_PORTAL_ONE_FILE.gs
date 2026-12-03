/**
 * SCEMS FIELD TRAINING PORTAL — portal-2.12.0
 * Build b7fd621a
 *
 * The whole portal in one file. Paste it into a new Apps Script project
 * and there is nothing else to add: the page is in here too, as a string
 * at the bottom.
 *
 * BUILT FILE. Do not edit this. Edit the files in portal/ and run
 *   node tools/build-one-file.js
 * A test fails if this file and those sources disagree.
 *
 * Run START from the dropdown above. It tells you the one thing to do
 * next, every time. Nothing else has to be remembered.
 */


/* ======================================================================
 * 00_Config.gs
 * ====================================================================== */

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


/* ======================================================================
 * 01_Start.gs
 * ====================================================================== */

/**
 * START.
 *
 * One function. Run it, read it, do the one thing it says.
 *
 * Everything else in this project is a tool. This is the only thing anyone
 * should have to remember, and it exists because a Run dropdown with thirty
 * function names in it is not a user interface - it is a list of my internals
 * handed to somebody else to sort out.
 *
 * It looks at where the portal is pointed and what state the tracker is in,
 * and answers three questions in order:
 *
 *   Where am I
 *   What is stopping this from working
 *   What do I run next
 *
 * It writes nothing. Ever. It only ever tells you what to run.
 */

function START() {
  requireOwnerRunV1_('START');
  var L = [];
  function say(s) { L.push(s === undefined ? '' : s); }
  function rule() { say('---------------------------------------------------------'); }

  say('SCEMS FIELD TRAINING PORTAL');
  say(PORTAL.VERSION + (typeof PORTAL_BUILD === 'string' ? '   build ' + PORTAL_BUILD : ''));
  rule();
  say();

  /* ---- where am I ---- */

  var id = '';
  try { id = targetIdV1_(); } catch (e) { id = ''; }

  if (!id) {
    say('THE PORTAL IS NOT POINTED AT ANYTHING YET.');
    say();
    say('DO THIS NEXT');
    say('  Run  setUpStaging');
    say();
    say('It builds a practice spreadsheet with made-up people in it and points');
    say('the portal there. Nothing of yours is opened. When you have had a look');
    say('at it, run START again and it will tell you how to go live.');
    return noteV1_(L.join('\n'));
  }

  var name = '(cannot open it)', bookErr = null;
  try { name = targetBookV1_().getName(); } catch (e) { bookErr = e; }
  if (bookErr && bookErr.portalCode === 'NOT_A_TRACKER') name = '(it opens, but it is not the tracker)';
  var mode = safeModeV1_();
  var live = mode === PORTAL.MODE_LIVE;
  var real = live || mode === PORTAL.MODE_PRODUCTION;
  var modeWords = live ? '   your real records, and the portal is doing its job'
    : (real ? '   your real records, read only - nobody can do anything yet'
            : '   practice data');

  say('READING   ' + name);
  say('MODE      ' + mode + modeWords);
  say('YOU       ' + (whoIsAskingV1_() || 'Google is not naming this account'));

  // Phase 3b PR1: it opened, but without its core tabs nothing below can be
  // read, and every screen refuses it rather than showing an empty programme.
  if (bookErr && bookErr.portalCode === 'NOT_A_TRACKER') {
    say();
    say('THIS IS NOT THE TRACKER.');
    say(String(bookErr.message || bookErr));
    say();
    say('DO THIS NEXT');
    say('  Run  productionReadinessCheck   (it lists the tabs this spreadsheet has)');
    return noteV1_(L.join('\n'));
  }

  var others = [];
  try { others = otherBookIdsV1_(); } catch (e) {}
  if (others.length) {
    say('ALSO      ' + others.length + ' other spreadsheet' + (others.length === 1 ? '' : 's') +
        ', read as well:');
    others.forEach(function (o) {
      var on = o;
      try { on = SpreadsheetApp.openById(o).getName(); } catch (e) {}
      say('          ' + on);
    });
    say('          Rows here always win. Another book can only ADD somebody');
    say('          this one has never heard of. If it is an old copy, clear');
    say('          ' + PORTAL_OTHER_IDS_PROPERTY + ' - it has nothing to give.');
  }
  say();

  /* ---- what is stopping this from working ---- */

  var todo = [];      // { what, run, why }
  var good = [];

  // tabs
  var missingTabs = [];
  Object.keys(PORTAL.TAB).forEach(function (k) {
    var tn = PORTAL.TAB[k];
    if (tn === PORTAL.TAB.COACHING || tn === PORTAL.TAB.AUDIT) return;
    if (portalTabIsTolerantV1_(tn)) return;
    if (!readTabV1_(tn).ok) missingTabs.push(tn);
  });
  if (missingTabs.length) {
    todo.push({ what: missingTabs.length + ' tab(s) the portal reads are not here',
      run: 'productionReadinessCheck',
      why: 'It names them. The screens that use them will be empty.' });
  } else {
    good.push('every tab it reads is here');
  }

  // the roster: this is what stops FTOs using it at all. Only the people who
  // still work here - chasing an address for somebody who resigned is the
  // kind of busywork that makes a report worth ignoring.
  var noAddress = [], onRoster = 0, retired = [];
  try {
    rosterPeopleV1_().forEach(function (p) {
      if (!p.active) { retired.push(p.name); return; }
      onRoster++;
      if (p.email.indexOf('@') < 1) noAddress.push(p.name);
    });
  } catch (e) {}
  if (retired.length) {
    good.push(retired.length + ' retired off the roster, and not counted: ' +
      retired.slice(0, 4).join(', ') +
      (retired.length > 4 ? ' and ' + (retired.length - 4) + ' more' : ''));
  }

  if (noAddress.length) {
    var ready = 0;
    try { ready = rosterEmailPlanV1_().set.length; } catch (e) { ready = 0; }
    if (ready) {
      todo.push({ what: noAddress.length + ' of ' + onRoster + ' training officers cannot sign in',
        run: 'applyRosterEmails',
        why: ready + ' address(es) are ready to go in. It fills only empty cells, ' +
             'matches by name, and undoRosterEmails puts it back.' });
    } else {
      // Sending someone to a report that will say "nothing to suggest" is a
      // dead end, and dead ends are what made this exhausting. If the data
      // holds nothing for the people left, say so and name them.
      var haveHint = false;
      try {
        var sub = Object.create(null);   // no prototype (P11): a name such as 'constructor' is an ordinary key
        formResponseTabsV1_().forEach(function (ft) {
          var fi = responseColV1_(ft, [/^(fto|your name)/i]);
          if (fi < 0) return;
          ft.rows.forEach(function (r) { var k = normNameV1_(r[fi]); if (k) sub[k] = true; });
        });
        var dir = directoryEntriesV1_().filter(function (d) { return !!d.name; });
        haveHint = noAddress.some(function (n) {
          if (normNameV1_(n) && sub[normNameV1_(n)]) return true;
          return dir.some(function (d) { return directoryNameMatchV1_(n, d.name); });
        });
      } catch (e) { haveHint = true; }

      if (haveHint) {
        todo.push({ what: noAddress.length + ' of ' + onRoster + ' training officers cannot sign in',
          run: 'suggestFtoEmails',
          why: 'Their EMAIL column is blank. This shows the accounts they have ' +
               'been submitting forms from.' });
      } else {
        todo.push({ what: noAddress.length + ' cannot sign in: ' +
            noAddress.slice(0, 5).join(', ') +
            (noAddress.length > 5 ? ' and ' + (noAddress.length - 5) + ' more' : ''),
          run: '(nothing - this one needs a person)',
          why: 'Nothing in the tracker, the form responses or the directory offers ' +
               'an address for them. Either they have left, or they are on the roster ' +
               'under a different name. Ask, then put it in the EMAIL column by hand ' +
               'or use applyRename.' });
      }
    }
  } else if (onRoster) {
    good.push('all ' + onRoster + ' training officers can sign in');
  }

  // a name on the roster that no trainee is assigned to. Usually a spelling
  // that drifted, or somebody's name changed in one place and not the others.
  try {
    var roster2 = rosterPeopleV1_(true);
    var onRosterAt = Object.create(null), retiredAt = Object.create(null);   // no prototype (P11): a name such as 'constructor' is an ordinary key
    roster2.forEach(function (p) {
      onRosterAt[p.norm] = p.name;
      if (!p.active) retiredAt[p.norm] = p.name;
    });
    var assigned = Object.create(null), asWritten = Object.create(null), orphanFto = [], leftBehind = [];   // no prototype (P11): a name such as 'constructor' is an ordinary key
    traineesV1_().forEach(function (t) {
      if (t.closed || !normNameV1_(t.fto)) return;
      var k = normNameV1_(t.fto);
      asWritten[k] = t.fto;                 // their name as somebody typed it
      (assigned[k] = assigned[k] || []).push(t.name);
    });
    Object.keys(assigned).forEach(function (a) {
      if (retiredAt[a]) leftBehind.push({ fto: retiredAt[a], trainees: assigned[a] });
      else if (!onRosterAt[a]) orphanFto.push(a);
    });

    // Somebody resigning leaves their trainees pointing at them. Nobody sees
    // those trainees until they are reassigned, and nothing else in here will
    // say so, because on paper the assignment is perfectly valid.
    if (leftBehind.length) {
      var stranded = leftBehind.reduce(function (n, l) { return n + l.trainees.length; }, 0);
      todo.push({ what: stranded + ' active trainee(s) are still assigned to somebody who has left: ' +
          leftBehind.map(function (l) {
            return l.trainees.join(' and ') + ' -> ' + l.fto; }).join('; '),
        run: '(nothing - this one needs a person)',
        why: 'They will not appear on any training officer\'s list until the ' +
             'ASSIGNED FTO column on ' + PORTAL.TAB.MASTER + ' names somebody ' +
             'who is still here. Who takes them on is not a decision this can make.' });
    }
    if (orphanFto.length) {
      todo.push({ what: orphanFto.length + ' trainee(s) name a training officer who is not on the roster: ' +
          orphanFto.map(function (a) {
            return assigned[a].join(' and ') + ' -> ' + (asWritten[a] || a); }).join('; '),
        run: 'addFto',
        why: 'Those trainees are on nobody\'s list. If that officer is new, set ' +
             PORTAL_ADD_FTO_PROPERTY + ' to their name and address and run addFto. ' +
             'If it is a name that changed, use PORTAL_RENAME and applyRename instead. ' +
             'To enroll a new trainee from Field Training, use Bring someone on (or addTrainee).' });
    }
  } catch (e) {}

  // somebody waiting to be retired
  try {
    var rp = retirePlanV1_();
    if (!rp.problem && rp.set.length) {
      todo.push({ what: rp.set.length + ' person on ' + PORTAL.TAB.ROSTER +
          ' is waiting to be marked as no longer here: ' +
          rp.set.map(function (x) { return x.name; }).join(', '),
        run: 'retireFto',
        why: 'It writes N in the ' + rp.activeCol + ' column and nothing else. ' +
             'Their history stays under their own name, and unretireFto puts it back.' });
    }
  } catch (e) {}

  // trainees
  try {
    var noMail = traineesV1_().filter(function (t) { return !t.closed && !t.email; });
    if (noMail.length) {
      todo.push({ what: noMail.length + ' trainee(s) have no email address',
        run: 'productionReadinessCheck',
        why: 'They cannot open their own record until one is on the master.' });
    } else {
      good.push('every active trainee can sign in');
    }

    // Nobody assigned at all. This is the quietest failure in the system: an
    // FTO's list is built by matching their name, so a trainee with a blank
    // ASSIGNED FTO is not on anybody's list and does not appear as missing
    // from one either. They simply are not there, and nothing says so.
    // A cell holding something that is not a name at all. Every lookup in this
    // system matches by name, so a sentence in ASSIGNED FTO is simply an
    // officer nobody has heard of - indistinguishable from a typo, and it
    // reads as filled in.
    var notAName = traineesV1_().filter(function (t) {
      return !t.closed && t.fto && !looksLikeANameV1_(t.fto); });
    if (notAName.length) {
      todo.push({ what: notAName.length + ' trainee(s) have something other than a name ' +
          'in ASSIGNED FTO: ' + notAName.map(function (t) {
            return t.name + ' -> "' + String(t.fto).slice(0, 40) +
                   (String(t.fto).length > 40 ? '...' : '') + '"'; }).join('; '),
        run: '(nothing - this one needs a person)',
        why: 'That cell reads as filled in and matches nobody, so they are on ' +
             'no list and nothing else flags them. Clear it and pick a name ' +
             'from the dropdown.' });
    }

    var noFto = traineesV1_().filter(function (t) { return !t.closed && !t.fto; });
    if (noFto.length) {
      todo.push({ what: noFto.length + ' active trainee(s) have no training officer at all: ' +
          noFto.map(function (t) { return t.name; }).join(', '),
        run: '(nothing - this one needs a person)',
        why: 'Their ASSIGNED FTO on ' + PORTAL.TAB.MASTER + ' is blank, so they are ' +
             'on nobody\'s list and nobody is being asked about them. Put a name ' +
             'in that column. Who it is is not a decision this can make.' });
    }
  } catch (e) {}

  // the forms, which are the only thing that writes a record
  try {
    if (!isPracticeV1_() && !formLinksLiveV1_()) {
      todo.push({ what: 'the form links are switched off, so nobody can reach a form from the portal',
        run: 'enableFormLinks',
        why: 'Every screen shows "Form links are switched off in this mode" instead ' +
             'of the form cards. setUpStaging turns them off so a practice user ' +
             'cannot submit to a real form, and that switch outlived its reason.' });
    }
  } catch (e) {}

  // responses sitting unread
  try {
    // Phase 3b PR2: responses with nothing on the logs, by the tracker's join,
    // each counted once - not every row of every response tab.
    var stray = waitingFormResponsesV1_().waiting;
    if (stray) {
      todo.push({ what: stray + ' form response(s) are in this spreadsheet but not in the logs',
        run: 'unprocessedResponses',
        why: 'They arrived and nothing turned them into rows. Nothing is lost.' });
    }
  } catch (e) {}

  // duplicates
  try {
    var dupes = duplicateSubmissionsV1_();
    if (dupes.length) {
      todo.push({ what: dupes.length + ' place(s) where two submissions landed the same day',
        run: 'duplicateSubmissionsReport',
        why: 'Both are kept and both are shown. Somebody has to say which stands.' });
    }
  } catch (e) {}

  // going live, in two steps: point at the real tracker, then switch it on
  if (!real) {
    var prodSet = '';
    try {
      prodSet = spreadsheetIdFromV1_(PropertiesService.getScriptProperties()
        .getProperty(PORTAL_PROD_ID_PROPERTY));
    } catch (e) {}
    todo.push({ what: 'this is still the practice spreadsheet',
      run: prodSet ? 'pointAtProductionReadOnly' : '(set PORTAL_PRODUCTION_SPREADSHEET_ID first)',
      why: prodSet ? 'It points the portal at your real tracker, read only.'
                   : 'Project Settings > Script Properties. Paste the whole address of your tracker.' });
  } else if (!live) {
    // PRODUCTION shows people their records and refuses every action. That is
    // the right place to start and the wrong place to stop.
    todo.push({ what: 'the portal is read only, so nobody can actually do anything in it',
      run: 'goLive',
      why: 'A trainee cannot tick off a coaching note or file a reflection, and ' +
           'you cannot approve a sign-off - all three refuse in ' + mode + ' mode. ' +
           'goLive opens those three and nothing else, and goReadOnly puts it back.' });
  }

  /* ---- what do I run next ---- */

  // Some of these have a function that fixes them and some need somebody to
  // go and ask a question. Both belong in the list, but "DO THIS NEXT" has to
  // be something that can actually be done next, so anything with no function
  // behind it drops to the end. Order within each group is left alone.
  var runnable = todo.filter(function (t) { return t.run.charAt(0) !== '('; });
  var needsAPerson = todo.filter(function (t) { return t.run.charAt(0) === '('; });
  todo = runnable.concat(needsAPerson);

  if (good.length) {
    say('WORKING');
    good.forEach(function (g) { say('  ' + g); });
    say();
  }

  if (!todo.length) {
    rule();
    say('NOTHING IS BLOCKING IT. GO LIVE.');
    say();
    say('1. Deploy > Manage deployments > pencil > Version: New version > Deploy');
    say();
    say('2. Check these two settings on that same screen. They decide whether');
    say('   this is safe, not just whether it loads:');
    say();
    say('   Execute as      Me (' + (whoIsAskingV1_() || 'you') + ')');
    say('     So a trainee does not need edit access to the tracker to read');
    say('     their own record. The portal decides what they see; the');
    say('     spreadsheet stays shut.');
    say();
    say('   Who has access  Anyone with a Google Account');
    say('     NOT "Anyone". "Anyone" lets people in without Google naming');
    say('     them, and a portal that cannot name you cannot show you');
    say('     anything - everyone would get an empty screen.');
    say();
    say('3. Copy the /exec address and open it yourself first. You should see');
    say('   the Training Division screen.');
    say();
    say('4. Send it to one training officer and one trainee before anyone');
    say('   else. Ask each of them what they see. The officer should see');
    say('   their own trainees and nobody else\'s; the trainee should see');
    say('   themselves and nothing else.');
    say();
    say('If somebody gets "Google is not telling this portal which account",');
    say('they are signed into more than one Google account in that browser.');
    say('A private window and the one address on the roster fixes it.');
    return noteV1_(L.join('\n'));
  }

  rule();
  say('DO THIS NEXT');
  say();
  say('  Run  ' + todo[0].run);
  say();
  say('  ' + todo[0].what + '.');
  say('  ' + todo[0].why);
  say();

  if (todo.length > 1) {
    rule();
    say('AFTER THAT  (' + (todo.length - 1) + ' more, in order)');
    say();
    todo.slice(1).forEach(function (t, i) {
      say('  ' + (i + 2) + '. ' + t.what);
      say('     Run  ' + t.run);
      say('     ' + t.why);
      say();
    });
  }

  return noteV1_(L.join('\n'));
}

/* ---------------------------------------------------------------- *
 *  The whole menu, in the words of the job rather than the code.
 *  Every one of these is safe to run and none of them writes.
 * ---------------------------------------------------------------- */

/** What is set, what it is pointed at, whether it can write. */
function WHERE_AM_I() { requireOwnerRunV1_('WHERE_AM_I'); return showSettings(); }

/** Short portal link for the crew (and how to set one). */
function PORTAL_ADDRESS() { requireOwnerRunV1_('PORTAL_ADDRESS'); return portalAddress(); }

/** Everything that is wrong, in one report. */
function CHECK_EVERYTHING() { requireOwnerRunV1_('CHECK_EVERYTHING'); return productionReadinessCheck(); }

/** Put the addresses on the roster so training officers can sign in. */
function FIX_THE_ROSTER() { requireOwnerRunV1_('FIX_THE_ROSTER'); return applyRosterEmails(); }

/** Undo the last thing FIX_THE_ROSTER did. */
function UNDO_THE_ROSTER() { requireOwnerRunV1_('UNDO_THE_ROSTER'); return undoRosterEmails(); }

/** What has been submitted that nothing has read. */
function WHAT_IS_WAITING() { requireOwnerRunV1_('WHAT_IS_WAITING'); return unprocessedResponses(); }

/** Somebody changed their name. Set PORTAL_RENAME first. */
function FIX_A_NAME_EVERYWHERE() { requireOwnerRunV1_('FIX_A_NAME_EVERYWHERE'); return applyRename(); }

/** Everything left, in one go.
 *
 *  START tells you the next thing to run. That was meant to make this easy
 *  and instead produced a queue of eight functions across two script editors,
 *  which is not easier, it is just better documented. This does the portal
 *  side end to end.
 *
 *  Every step is one this project already offers on its own, each is named as
 *  it happens, and each is reversible by the undo already beside it. It stops
 *  at the first thing that genuinely needs a person rather than pressing on.
 *
 *  It does NOT touch the tracker's own script, and it does NOT deploy - a
 *  deployment is a click in a menu no code can reach. */
function FINISH() {
  requireOwnerRunV1_('FINISH');
  var L = [];
  function say(s) { L.push(s === undefined ? '' : s); }
  function rule() { say('---------------------------------------------------------'); }

  say('FINISHING THE PORTAL');
  say(PORTAL.VERSION + (typeof PORTAL_BUILD === 'string' ? '   build ' + PORTAL_BUILD : ''));
  rule();
  say();

  var props = PropertiesService.getScriptProperties();
  var did = [], stopped = '';

  /* 1. stop reading a spreadsheet that only disagrees with this one */
  try {
    var others = otherBookIdsV1_();
    if (others.length) {
      var names = others.map(function (o) {
        try { return SpreadsheetApp.openById(o).getName(); } catch (e) { return o; } });
      props.deleteProperty(PORTAL_OTHER_IDS_PROPERTY);
      forgetTabsV1_(); PEOPLE_CACHE_V1 = null;
      did.push('Stopped reading ' + names.join(', ') + '.');
      did.push('    Nothing in it was missing from here. To read it again, put');
      did.push('    ' + others.join(', ') + ' back in ' + PORTAL_OTHER_IDS_PROPERTY + '.');
    }
  } catch (e) {}

  /* 2. the form links, which the sandbox switched off days ago */
  try {
    if (!isPracticeV1_() && !formLinksLiveV1_()) {
      enableFormLinks();
      did.push('Switched the form links back on. setUpStaging turned them off so a');
      did.push('    practice user could not submit to a real form; that reason is gone.');
    }
  } catch (e) {}

  /* 3. a rename that is set and has something left to do */
  try {
    var rp = renamePlanV1_();
    if (!rp.problem && rp.cells.length) {
      var out = applyRename();
      var n = (String(out).match(/(\d+) cell\(s\) changed/) || [, '0'])[1];
      did.push(n + ' cell(s) renamed: ' +
        rp.pairs.map(function (x) { return x.from + ' -> ' + x.to; }).join(', ') + '.');
      if (/THE SHEET REFUSED/.test(String(out))) {
        did.push('    Some cells were refused by a dropdown. Run applyRename() on its');
        did.push('    own to read the detail. undoRename() reverses what did go in.');
      }
    }
  } catch (e) {}

  /* 4. assignments waiting in the property */
  try {
    var ap = assignPlanV1_();
    if (!ap.problem && ap.set.length) {
      assignFto();
      did.push(ap.set.length + ' trainee(s) assigned: ' +
        ap.set.map(function (x) { return x.trainee + ' -> ' + x.fto; }).join(', ') + '.');
    }
  } catch (e) {}

  /* 5. and switch it on */
  var wasLive = safeModeV1_() === PORTAL.MODE_LIVE;
  if (!wasLive) {
    try {
      goLive();
      did.push('LIVE. A trainee can file their own reflection and you can approve a');
      did.push('    sign-off. goReadOnly() puts that back.');
    } catch (e) {
      stopped = String(e.message || e);
    }
  } else {
    did.push('Already live.');
  }

  if (did.length) {
    say('DONE');
    did.forEach(function (d) { say('  ' + d); });
    say();
  } else {
    say('There was nothing left to do on this side.');
    say();
  }

  if (stopped) {
    rule();
    say('STOPPED BEFORE GOING LIVE');
    say();
    String(stopped).split('\n').forEach(function (x) { say('  ' + x); });
    say();
    say('Everything above this line was done and stands. Fix that one thing and');
    say('run FINISH again - it picks up where it left off.');
    return noteV1_(L.join('\n'));
  }

  rule();
  say('NOW DEPLOY. This is the only step no code can do for you.');
  say();
  say('  Deploy > Manage deployments > pencil > Version: New version > Deploy');
  say();
  say('Until you do, the link serves the code as it was when you last deployed,');
  say('so none of the above reaches anybody.');
  say();
  say('Check these two on that screen:');
  say('  Execute as      Me (' + (whoIsAskingV1_() || 'you') + ')');
  say('  Who has access  Anyone with a Google Account   -- not "Anyone"');
  say();
  say('Then open the link yourself. The footer names the build, so you can see');
  say('whether what you pasted is what is being served.');
  say();
  say('Still to do in the TRACKER\'s script editor, not this one:');
  say('  catchUpUnprocessed   the 12 responses waiting');
  say('  refreshDropdowns     so the forms list the right people');
  say('  goLive               mail out of test mode - read whichMode() first');
  return noteV1_(L.join('\n'));
}

/** The deployment settings, and how to check it actually worked. */
function GO_LIVE() { requireOwnerRunV1_('GO_LIVE'); return START(); }

/** Somebody left the service. Set PORTAL_RETIRE first. Nothing is deleted. */
function SOMEBODY_LEFT_THE_SERVICE() { requireOwnerRunV1_('SOMEBODY_LEFT_THE_SERVICE'); return retireFto(); }

/** Undo the last thing SOMEBODY_LEFT_THE_SERVICE did. */
function UNDO_SOMEBODY_LEAVING() { requireOwnerRunV1_('UNDO_SOMEBODY_LEAVING'); return unretireFto(); }


/* ======================================================================
 * 10_Identity.gs
 * ====================================================================== */

/**
 * Who is asking, and what may they see.
 *
 * Every rule here is enforced on the SERVER. The browser is never trusted to
 * say who it is, and never receives a record it is not entitled to. Filtering
 * happens before the payload is built, not after it reaches the page.
 */

/** The signed-in account, or '' when Google will not say. */
function whoIsAskingV1_() {
  var e = activeUserV1_();
  // Only for something run from the Run dropdown, where the effective user IS
  // the person running it. NEVER for a web request - see whoIsVisitingV1_.
  if (!e) {
    try { e = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase(); } catch (err) {}
  }
  return e;
}

function activeUserV1_() {
  try { return String(Session.getActiveUser().getEmail() || '').trim().toLowerCase(); }
  catch (err) { return ''; }
}

/** Who is looking at the web page. The ONLY identity a web request may use.
 *
 *  There is no fallback here, and that is the whole point. A web app deployed
 *  "Execute as: Me" runs every visitor's request under the owner's account,
 *  so Session.getEffectiveUser() is the OWNER no matter who is looking. Google
 *  also declines to name a visitor from outside the owner's Workspace domain,
 *  and returns '' from getActiveUser() - which is most of this roster, since
 *  most of them sign in with a personal address.
 *
 *  Put those two facts together with a fallback and every trainee who opened
 *  the link would be resolved as the Training Division and handed everybody's
 *  records. It would not look like a failure. It would look like the portal
 *  working.
 *
 *  So: the active user or nobody. An empty answer grants nothing, and the
 *  page says plainly what to change. */
function whoIsVisitingV1_() {
  return activeUserV1_();
}

/** Why Google might not be naming a visitor, in the words of the fix. */
function notNamedV1_() {
  return 'Google is not telling this portal which account you are signed in ' +
    'with, so it cannot show you anything.\n\n' +
    'Two things cause this:\n' +
    '  You are signed into more than one Google account in this browser. ' +
    'Open the link in a private window and sign in with the one address the ' +
    'roster has for you.\n' +
    '  Or the web app is deployed with "Who has access: Anyone", which lets ' +
    'people in without naming them. It has to be "Anyone with a Google ' +
    'Account" or narrower.';
}

/** The join key for a name, identical to the tracker's normalizeNameV20_1_
 *  (and to rule B' Normalise): String; remove the stray U+00C2 (a no-break
 *  space read as Latin-1) and the zero-width characters U+200B, U+200C,
 *  U+200D and U+FEFF; U+00A0 is a space; collapse whitespace; trim;
 *  lower-case. The portal used to keep the invisible characters, so a RAW row
 *  whose name carried one counted for the trainee in the tracker and was
 *  missing from their portal record, with nothing said (D14). */
function normNameV1_(s) {
  return String(s == null ? '' : s)
    .replace(/[\u00C2\u200B\u200C\u200D\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Do two cells name the same person? Only when both ARE names: a cell that
 *  normalises to '' (blank, spaces, or only invisible characters) is no name
 *  and matches nothing, not even another blank. Comparing two normNameV1_
 *  keys directly made '' equal '', so a nameless master or roster row was
 *  joined to every row filed with the Trainee field left blank. */
function sameNameV1_(a, b) {
  var x = normNameV1_(a);
  return x !== '' && x === normNameV1_(b);
}

/** Resolves an email to a role and, for a trainee, to their own record only.
 *
 *  Returns { email, role, name, traineeName, shift, ok, why }.
 *  A person who is both an FTO and a trainee resolves to the HIGHER duty, so
 *  an FTO never loses their queue by also being enrolled. */
function resolveViewerV1_(email) {
  var e = String(email || '').trim().toLowerCase();
  var out = { email: e, role: PORTAL.ROLE.NONE, name: '', traineeName: '',
              shift: '', ok: false, why: '' };
  if (!e) { out.why = notNamedV1_(); return out; }

  var cfg = portalPeopleV1_();

  if (cfg.division.indexOf(e) >= 0) {
    out.role = PORTAL.ROLE.DIVISION; out.name = cfg.names[e] || e; out.ok = true; return out;
  }
  if (cfg.medical.indexOf(e) >= 0) {
    out.role = PORTAL.ROLE.MEDICAL; out.name = cfg.names[e] || e; out.ok = true; return out;
  }
  if (cfg.supervisors[e]) {
    out.role = PORTAL.ROLE.SUPERVISOR; out.name = cfg.names[e] || e;
    out.shift = cfg.supervisors[e]; out.ok = true; return out;
  }
  if (cfg.ftos[e]) {
    out.role = PORTAL.ROLE.FTO; out.name = cfg.ftos[e]; out.ok = true; return out;
  }
  if (cfg.trainees[e]) {
    out.role = PORTAL.ROLE.TRAINEE; out.name = cfg.trainees[e];
    out.traineeName = cfg.trainees[e]; out.ok = true; return out;
  }
  out.why = e + ' is not on the roster, the trainee master, or the leadership list.';
  return out;
}

/** People the portal knows, read from the target book. Cached per execution. */
/** The first of these headers this tab actually has, or ''.
 *
 *  The live roster names its column FTO NAME. The code looked for FTO, found
 *  no such column, read undefined, and every FTO on it resolved to nobody -
 *  silently, because an empty name simply skips the row. A header this layer
 *  depends on is worth naming several ways rather than one. */
/** The index of the first of these headers this tab actually has, or -1.
 *
 *  Deliberately different from pickV1_. This resolves the COLUMN once, from
 *  the header row, and every row is then read from that column - including
 *  the rows where it happens to be blank. pickV1_ falls through to the next
 *  alias when a CELL is empty, which is right for a name that could be in
 *  either of two columns and dangerous for a column that is legitimately
 *  blank sometimes: an empty TRAINEE would quietly be answered with whatever
 *  sits in ROLE, and nothing would look wrong.
 *
 *  -1 means the tab does not have that column at all. That is a defect to
 *  report on screen, never a reason to read a neighbouring one. */
function headerIndexV1_(t, headers) {
  for (var i = 0; i < headers.length; i++) {
    var ci = t.col[headers[i]];
    if (ci !== undefined) return ci;
  }
  return -1;
}

/** One cell from a resolved column index, trimmed. '' when there is no column. */
function atV1_(row, ci) {
  return ci < 0 ? '' : String(row[ci] == null ? '' : row[ci]).trim();
}

/** Is there anything at all in this row? */
function rowHasAnythingV1_(row) {
  for (var i = 0; i < row.length; i++) {
    if (String(row[i] == null ? '' : row[i]).trim() !== '') return true;
  }
  return false;
}

function pickV1_(t, row, headers) {
  for (var i = 0; i < headers.length; i++) {
    var ci = t.col[String(headers[i] || '').toUpperCase()];
    if (ci === undefined) ci = t.col[headers[i]];
    if (ci !== undefined && row[ci] !== undefined && row[ci] !== null && row[ci] !== '') {
      return row[ci];
    }
  }
  return '';
}

/**
 * Tracker presentation renames canonical headers to plain English on the live
 * master (TRAINEE EMAIL → "Email address", etc.). Portal code still speaks
 * canonical names — map the pretty labels back so reads and writes hit the
 * same cells.
 */
var HEADER_ALIASES_BY_TAB_V1 = {};
HEADER_ALIASES_BY_TAB_V1['01 TRAINEE MASTER'] = {
  'EMAIL ADDRESS': 'TRAINEE EMAIL',
  'PROGRAM STATUS': 'SET STATUS',
  'TRAINING OFFICER': 'ASSIGNED FTO',
  'STARTED': 'START DATE',
  'PHASE STARTED': 'PHASE START DATE',
  'HOW THEY CAME IN': 'ENTRY PROFILE',
  'CLEARED DATE': 'CLEARANCE DATE',
  'NOT-RESPONDING-TO-TRAINING DATE': 'NRT DATE'
};
/** 20 SKILL VALIDATION QUEUE — renameHeadersV20_4 plain English. */
HEADER_ALIASES_BY_TAB_V1['20 SKILL VALIDATION QUEUE'] = {
  'REASON FOR THE DECISION': 'RATIONALE',
  'EVIDENCE SO FAR': 'EVIDENCE SUMMARY',
  'READY SINCE': 'READY DATE',
  'LAST EVIDENCE': 'LAST EVIDENCE DATE'
};
/** 21 SKILL SIGN-OFF LOG. */
HEADER_ALIASES_BY_TAB_V1['21 SKILL SIGN-OFF LOG'] = {
  'REASON GIVEN': 'RATIONALE',
  'STANDARD USED': 'STANDARD / CATALOG VERSION'
};
/** 05 SKILLS PROGRESS. */
HEADER_ALIASES_BY_TAB_V1['05 SKILLS PROGRESS'] = {
  'WHERE THIS SKILL STANDS': 'READINESS',
  'SIGNED OFF?': 'SIGN-OFF',
  'SUCCESSFUL': 'SUCCESSFUL REPS',
  'INDEPENDENT': 'INDEPENDENT REPS',
  'SEPARATE DAYS': 'DISTINCT DATES',
  'DIFFERENT FTOS': 'DISTINCT FTOS',
  'NOTE': 'DECISION / EVIDENCE NOTE',
  'LAST LOGGED': 'LAST DATE',
  'HOW IT WENT': 'LAST OUTCOME',
  'WHERE IT HAPPENED': 'LAST CONTEXT'
};
/** 19 SKILL EVIDENCE LOG. */
HEADER_ALIASES_BY_TAB_V1['19 SKILL EVIDENCE LOG'] = {
  'ACCEPTED?': 'VALIDATION RESULT',
  'WHAT THE FTO WROTE': 'EVIDENCE NOTE',
  'CALL NUMBER': 'CALL / SCENARIO REF',
  'PROMPTING NEEDED': 'PROMPTING',
  'LEVEL THEN': 'LEVEL AT EVENT'
};

/** The canonical name of one header on one tab: upper-cased, spaces
 *  collapsed, and the tracker's plain-English label mapped back through
 *  HEADER_ALIASES_BY_TAB_V1. Writers use this so a row lands under the
 *  renamed headers too - the sign-off writer matched 'RATIONALE' by its raw
 *  text and the live column is 'Reason given', so the typed reason was
 *  dropped from the permanent record (B-06). */
function canonicalHeaderV1_(tabName, header) {
  var H = String(header == null ? '' : header).trim().toUpperCase().replace(/\s+/g, ' ');
  var plan = HEADER_ALIASES_BY_TAB_V1[tabName];
  return (plan && plan[H]) ? plan[H] : H;
}

/* ---------------- one writer at a time (B-07, D13) ---------------- */
/* The record writers read a row, check it, then write. Two executions doing
   that at once both pass the check: two approvals of one request each wrote
   a permanent sign-off row. The portal is a separate script from the tracker,
   so the tracker's lock never covered it. Each such writer now runs under
   this project's script lock, with the tabs read fresh once it is held. */
var PORTAL_LOCK_DEPTH_V1 = 0;
function withPortalLockV1_(fn) {
  if (PORTAL_LOCK_DEPTH_V1 > 0) return fn();      // already held by this execution
  var lock = null;
  if (typeof LockService !== 'undefined' && LockService && LockService.getScriptLock) {
    lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) {
      throw new Error('Someone else is saving a change in Field Training right now, so ' +
        'nothing was written. Try again in a moment.');
    }
  }
  PORTAL_LOCK_DEPTH_V1++;
  try {
    forgetTabsV1_();                               // read what is there NOW, not before the lock
    return fn();
  } finally {
    PORTAL_LOCK_DEPTH_V1--;
    if (lock) { try { lock.releaseLock(); } catch (eR) {} }
  }
}

function applyHeaderAliasesV1_(tabName, col) {
  var plan = HEADER_ALIASES_BY_TAB_V1[tabName];
  if (!plan || !col) return col;
  Object.keys(plan).forEach(function (pretty) {
    if (col[pretty] === undefined) return;
    var canon = plan[pretty];
    if (col[canon] === undefined) col[canon] = col[pretty];
  });
  return col;
}

/* ---------------------------------------------------------------- *
 *  The roster, read one way.
 *
 *  Five different places used to reach into the roster and spell out the
 *  header aliases themselves, and every one of them ignored the ACTIVE
 *  column. That is how somebody who has left keeps a working sign-in and
 *  keeps being counted among the people who cannot sign in: not because
 *  anything decided they should, but because nothing ever read the column
 *  that says otherwise.
 * ---------------------------------------------------------------- */

var ROSTER_NAME_HEADERS_V1   = ['FTO NAME', 'FTO', 'NAME', 'TRAINING OFFICER'];
var ROSTER_EMAIL_HEADERS_V1  = ['EMAIL', 'FTO EMAIL', 'WORK EMAIL'];
var ROSTER_ACTIVE_HEADERS_V1 = ['ACTIVE', 'CURRENT', 'ON ROSTER'];

/** The text of an ACTIVE cell, as every ACTIVE reader that treats 'N' / 'No'
 *  as inactive compares it (post3b, the rule the tracker is switching to):
 *  Unicode NFKC first, so a fullwidth 'N' (U+FF2E) is 'N' and U+00A0 or
 *  U+3000 is a space; then every format character (\p{Cf}: U+200B-U+200F,
 *  U+2060-U+2064, U+180E, U+FEFF, U+00AD and the rest) and every non-spacing
 *  mark (\p{Mn}: U+034F and the rest) is removed, and so is the reason
 *  normaliser's set (PORTAL_REASON_INVISIBLE_V1, which adds U+00C2); then the
 *  ends are trimmed. 'N' + U+2063, U+2063 + 'N', 'N' + U+034F and the
 *  fullwidth 'N' all read 'N' (CONTRACT "Registry ACTIVE for roles": fail
 *  closed). Callers compare the result; case is theirs to fold. */
function activeCellTextV1_(v) {
  return String(v == null ? '' : v).normalize('NFKC')
    .replace(/[\p{Cf}\p{Mn}]/gu, '')
    .replace(PORTAL_REASON_INVISIBLE_V1, '')
    .trim();
}

/** Is this roster row a person who still works here?
 *
 *  Blank means yes. It has to: the column is optional, and a roster that
 *  never filled it in must not go dark. Only a value that actually says no
 *  counts as no, and an unrecognised value is left alone rather than
 *  guessed at - the cost of reading "Part-time" as "left" is twenty-odd
 *  people locked out of their own portal with nothing on screen to say why,
 *  and that is far worse than the thing it would be protecting against. */
function rosterActiveV1_(v) {
  // Fail closed (review S1): the row is inactive when EITHER reading of the
  // cell says no. Reading one is the 54f36cc reading: the invisible set
  // (PORTAL_REASON_INVISIBLE_V1) removed, U+00A0 read as a space, trimmed.
  // Reading two is the ACTIVE cell rule (activeCellTextV1_). Neither alone is
  // enough: reading one keeps a fullwidth 'N' (U+FF2E) or 'N' + U+2063 as it
  // is, and NFKC in reading two turns 'Retired' + U+00B9 into 'Retired1' and
  // composes 'N' + U+0303 into one letter, where the word test below (ASCII
  // \b) finds no boundary. A blank cell (on both readings) is active.
  var raw = String(v == null ? '' : v);
  var readings = [
    raw.replace(PORTAL_REASON_INVISIBLE_V1, '').replace(/\u00A0/g, ' ').trim().toLowerCase(),
    activeCellTextV1_(v).toLowerCase()
  ];
  for (var i = 0; i < readings.length; i++) {
    if (readings[i] &&
        /^(n|no|non|not|nope|false|0|x|inactive|retired|resigned|resignation|terminated|term|left|former|removed|separated|quit|gone|deceased)\b/.test(readings[i])) {
      return false;
    }
  }
  return true;
}

/** Everybody on the roster, with the ACTIVE column already read.
 *
 *  Pass true to include rows from the other spreadsheets as well; those come
 *  back with row -1, because a row that is not in this book cannot be
 *  written to and every write checks. */
function rosterPeopleV1_(includeOtherBooks) {
  var t = includeOtherBooks ? readTabAllV1_(PORTAL.TAB.ROSTER)
                            : readTabV1_(PORTAL.TAB.ROSTER);
  var out = [];
  if (!t.ok) return out;
  var dedup = !!includeOtherBooks;
  t.rows.forEach(function (r, i) {
    var nm = String(pickV1_(t, r, ROSTER_NAME_HEADERS_V1)).trim();
    if (!normNameV1_(nm)) return;          // no name (blank or invisible characters only): no officer
    var raw = String(pickV1_(t, r, ROSTER_ACTIVE_HEADERS_V1) || '').trim();
    out.push({
      name: nm,
      norm: normNameV1_(nm),
      // Rule S: the shift a supervisor's view reads for this officer's trainees.
      shift: String(pickV1_(t, r, ['SHIFT']) || '').trim(),
      email: String(pickV1_(t, r, ROSTER_EMAIL_HEADERS_V1)).trim().toLowerCase(),
      active: rosterActiveV1_(raw),
      activeRaw: raw,
      row: realRowV1_(t, i),
      from: rowSourceV1_(t, i)
    });
  });
  return dedup ? rosterOneEachV1_(out) : out;
}

/** Just the ones who still work here. */
function rosterActivePeopleV1_(includeOtherBooks) {
  return rosterPeopleV1_(includeOtherBooks).filter(function (p) { return p.active; });
}

/** Same rule as the trainee master: one person, one row, and THIS book wins.
 *  A stale copy still calling somebody by a name they no longer use must not
 *  put that name back into circulation. */
function rosterOneEachV1_(list) {
  var here = Object.create(null), out = [];   // no prototype (P11): a name such as 'constructor' is an ordinary key
  list.forEach(function (p) { if (!p.from) here[p.norm] = true; });
  list.forEach(function (p) {
    if (p.from && here[p.norm]) return;
    out.push(p);
  });
  return out;
}

/** The ones who have been retired off it. */
function rosterRetiredPeopleV1_(includeOtherBooks) {
  return rosterPeopleV1_(includeOtherBooks).filter(function (p) { return !p.active; });
}

/** Does this look like a person's name, or like something that fell into the
 *  cell by accident?
 *
 *  Linnea Fakeham's ASSIGNED FTO ended up holding the sentence "Now on the tab
 *  called 22 FTO ROSTER. Add or retire an FTO there, then run Refresh form
 *  dropdowns." - the dropdown's own help text, pasted in. Nothing noticed,
 *  because to every name-matching lookup in this system that is simply an
 *  officer nobody has heard of, which is indistinguishable from a typo.
 *
 *  A person's name is short and has few words. Anything else is not one. */
function looksLikeANameV1_(s) {
  var v = String(s == null ? '' : s).trim();
  if (!v) return false;
  if (v.length > 48) return false;
  if (v.split(/\s+/).length > 5) return false;
  if (/[.!?]\s+[A-Z]/.test(v)) return false;      // more than one sentence
  return true;
}

/** Rebuilds the ASSIGNED FTO dropdown from the roster and says so.
 *
 *  Called after every roster change here, because that dropdown is a fixed
 *  list that does not follow the roster, and a stale one refuses names that
 *  are now perfectly correct. Keeping it in step is the difference between
 *  this working and another "violates the data validation rules". */
function rebuiltNoteV1_(L) {
  var r;
  try { r = rebuildFtoDropdownV1_(); } catch (e) { return L; }
  if (r && r.ok) {
    L.push('The ASSIGNED FTO dropdown on ' + PORTAL.TAB.MASTER + ' was rebuilt from');
    L.push('the roster to match: ' + r.names.length + ' name(s). It is a fixed list');
    L.push('that does not follow the roster on its own, and a stale one refuses');
    L.push('names that are perfectly correct.');
    L.push('');
  }
  return L;
}

/** What has to happen in the TRACKER's own script after the roster changes.
 *
 *  The tracker rebuilds the nine forms' "FTO name" dropdowns from the active
 *  roster, and it only does that when refreshDropdowns() is run. This portal
 *  is a separate Apps Script project and cannot call it. So every tool here
 *  that changes a name, or who is active, has to say so - otherwise the forms
 *  keep offering somebody who has left, or fail to offer somebody who just
 *  joined, and nothing anywhere says why. */
function refreshDropdownsNoteV1_(L) {
  L.push('NOW DO THIS IN THE TRACKER\'S OWN SCRIPT');
  L.push('  Run  refreshDropdowns');
  L.push('  It rebuilds the "FTO name" list on all nine forms from the active');
  L.push('  roster. Until it runs, the forms still offer the old roster: a name');
  L.push('  that changed, somebody who has left, and not somebody who just');
  L.push('  joined. This portal is a separate script and cannot run it for you.');
  return L;
}

/** Is this name on the roster as somebody who has left? */
function rosterHasRetiredV1_(name) {
  var n = normNameV1_(name);
  return !!n && rosterRetiredPeopleV1_(true).some(function (p) { return p.norm === n; });
}

var PEOPLE_CACHE_V1 = null;
function portalPeopleV1_() {
  if (PEOPLE_CACHE_V1) return PEOPLE_CACHE_V1;
  // The role lookups are keyed by email, the roster's and the master's as
  // written: maps with no prototype (P11), so no key answers with one of
  // Object's own members.
  var out = { division: [], medical: [], supervisors: Object.create(null), ftos: Object.create(null), trainees: Object.create(null), names: Object.create(null) };

  var props = PropertiesService.getScriptProperties();
  function list(key) {
    return String(props.getProperty(key) || '').toLowerCase()
      .split(/[,;\s]+/).filter(function (x) { return x.indexOf('@') > 0; });
  }
  out.division = list('PORTAL_DIVISION_EMAILS');
  out.medical  = list('PORTAL_MEDICAL_EMAILS');

  var sup = {};
  try { sup = JSON.parse(props.getProperty('PORTAL_SUPERVISORS') || '{}'); } catch (e) {}
  Object.keys(sup).forEach(function (k) { out.supervisors[String(k).toLowerCase()] = sup[k]; });

  // Somebody who has left the service does not keep the training officer
  // screen. Their name is still on the roster and their history is still
  // theirs, but the ACTIVE column saying no is the whole point of the
  // column, and personnel-development records are not something a former
  // employee should still be able to open.
  rosterPeopleV1_(true).forEach(function (p) {
    if (!p.email || !p.name) return;
    out.names[p.email] = p.name;
    if (p.active) out.ftos[p.email] = p.name;
  });
  var m = readTabAllV1_(PORTAL.TAB.MASTER);
  if (m.ok) {
    m.rows.forEach(function (r) {
      var em = String(pickV1_(m, r, [
        'TRAINEE EMAIL', 'EMAIL ADDRESS', 'EMAIL', 'PERSONAL EMAIL', 'WORK EMAIL'
      ])).trim().toLowerCase();
      var nm = String(pickV1_(m, r, ['TRAINEE', 'TRAINEE NAME', 'NAME'])).trim();
      // A name cell of only invisible characters is no name: no trainee.
      if (em && normNameV1_(nm)) { out.trainees[em] = nm; out.names[em] = nm; }
    });
  }
  PEOPLE_CACHE_V1 = out;
  return out;
}

/** Header-mapped read of one tab in the target book.
 *
 *  Cached for the life of one execution. A record screen asks six tabs for one
 *  person and the Division screen asks the same six for everyone on the
 *  roster; without this that is six reads per person instead of six in total,
 *  and a twenty-person roster would spend the whole page load on it.
 *
 *  The cache is dropped after any write, so nothing reads a value it has just
 *  changed. */
var TAB_CACHE_V1 = {};
function forgetTabsV1_() {
  // The opened book (and its trash check) outlives a write; the tab data does not.
  // So do the other books' checks (otherBookStateV1_).
  var book = TAB_CACHE_V1 ? TAB_CACHE_V1[BOOK_MEMO_KEY_V1] : null;
  var others = TAB_CACHE_V1 ? TAB_CACHE_V1[OTHER_BOOKS_MEMO_KEY_V1] : null;
  TAB_CACHE_V1 = {}; ALL_CACHE_V1 = {};
  if (book && !book.error) TAB_CACHE_V1[BOOK_MEMO_KEY_V1] = book;
  if (others) TAB_CACHE_V1[OTHER_BOOKS_MEMO_KEY_V1] = others;
}

function readTabV1_(tabName) {
  if (Object.prototype.hasOwnProperty.call(TAB_CACHE_V1, tabName)) return TAB_CACHE_V1[tabName];
  var out = readTabUncachedV1_(tabName);
  TAB_CACHE_V1[tabName] = out;
  return out;
}

/** The same tab, across THIS spreadsheet and every other one listed.
 *
 *  This is what every screen reads. Rows from the target come first and carry
 *  their real row numbers. Rows from another book are mapped into this book's
 *  column order, deduplicated against everything already seen, and carry
 *  row -1 and the name of the book they came from.
 *
 *  Row -1 is not decoration. A row that is not in this spreadsheet has no row
 *  in this spreadsheet, and every write checks for that before it touches a
 *  cell. Writing to a row number that came from somewhere else is exactly the
 *  kind of mistake that corrupts a record silently.
 *
 *  Nothing here writes to anything. The other books are opened read only. */
var ALL_CACHE_V1 = {};

function readTabAllV1_(tabName) {
  if (Object.prototype.hasOwnProperty.call(ALL_CACHE_V1, tabName)) return ALL_CACHE_V1[tabName];

  var here = readTabV1_(tabName);
  var others = [];
  try { others = otherBookIdsV1_(); } catch (e) { others = []; }
  if (!here.ok || !others.length) { ALL_CACHE_V1[tabName] = here; return here; }

  var idCol = '', noteCol = '';
  try { idCol = responseIdColumnV1_(here); noteCol = notesColumnV1_(here); } catch (e) {}

  // PR6 (review RV3BI-L3): on 19 SKILL EVIDENCE LOG one response is many rows
  // (one per skill, reps), so a row from another book is already here only
  // when THIS book has a row with the same response id and item (SKILL ID,
  // else the skill's name). It used to be the response id alone, and the other
  // book's first row of a response then hid that book's own second and later
  // rows. Only this book's rows count. JI2 (review RV3BI2-S2): EVENT ID is not
  // part of the key - a second tracker that wrote the same form response
  // itself gives its rows their own EVENT IDs, and they are the same evidence.
  // mergePlanV1_ uses the same rule (evidenceMergeIndexV1_). JI8 (review
  // JI2-SKILLID): when either side's SKILL ID is blank, the skill's name.
  var perRow = tabName === PORTAL.TAB.EVIDENCE;
  var evIndex = evidenceMergeIndexV1_();
  var seen = Object.create(null), rows = [], froms = [];   // no prototype (P11): a name such as 'constructor' is an ordinary key
  // JI4 (review L1-OTHERBOOK): the sheet row each other-book row has in ITS
  // book, so two rows of one other book can be told apart (sourceRowV1_).
  var srcRows = [];
  // JI10 (lead check on the OTHERBOOK counts): on 01 TRAINEE MASTER the
  // status column says who is still in training (masterStatusClosedV1_), and
  // a status that is not there reads as active. A listed book whose master
  // has no column that lines up with this book's status column (a second
  // tracker says 'Set Status' where this book says 'Program status') had every row
  // read as active: trainees it shows as cleared came back as active, with no
  // officer. Such a master is left out, as a tab that cannot be read is, and
  // every screen says so (otherBookMasterStatusUnreadV1_). This book's own
  // master is read as before.
  // JI12: a status column of that book which lines up with no status column
  // here is left out too, even beside one that does (otherMasterStatusGapV1_).
  // JI13: "a status column here" is any column traineeRowsV1_ reads status
  // from (pickV1_ over SET STATUS, then PROGRAM STATUS), not only the first,
  // so a book that has both reads another book lined up with either.
  var statusH = '', statusCols = [];
  if (tabName === PORTAL.TAB.MASTER) {
    var si = headerIndexV1_(here, ['SET STATUS', 'PROGRAM STATUS']);
    statusH = si < 0 ? '' : here.headers[si];
    ['SET STATUS', 'PROGRAM STATUS'].forEach(function (k) {
      var ci = here.col[k];
      if (ci !== undefined && here.headers[ci] && statusCols.indexOf(here.headers[ci]) < 0) statusCols.push(here.headers[ci]);
    });
  }
  here.rows.forEach(function (r) {
    rows.push(r);
    froms.push('');
    srcRows.push(0);
    var byHeader = {};
    here.headers.forEach(function (h, ci) { if (h) byHeader[h] = r[ci]; });
    try { seen[sharedFingerprintV1_(here.headers, idCol, noteCol, byHeader)] = true; } catch (e) {}
    if (idCol) {
      var v = String(r[here.col[idCol.toUpperCase()]] || '').trim();
      var cellH = function (H) { return here.col[H] === undefined ? '' : r[here.col[H]]; };
      if (v && perRow) evIndex.add(v, cellH('SKILL ID'), cellH('SKILL'));
      else if (v) seen[v] = true;
    }
  });

  others.forEach(function (bookId) {
    // The same checks as the target (D11): a book in the Drive trash, or one
    // that cannot be opened, is left out, and every screen says so
    // (otherBookWarningsV1_). It used to be opened unchecked and any failure
    // swallowed: a trashed copy merged as if current, an unreadable one
    // silently dropped its rows.
    var st = otherBookStateV1_(bookId);
    if (!st.ok) return;
    var name = st.name || 'another spreadsheet';
    var src;
    try { src = readTabInV1_(bookId, tabName); }
    catch (e) { otherBookReadFailedV1_(bookId, tabName, e); return; }
    if (!src || !src.ok) return;   // that book has no such tab: nothing of it to merge
    if (tabName === PORTAL.TAB.MASTER) {
      var gap = otherMasterStatusGapV1_(src.headers, here.headers, statusCols, src.rows);
      if (gap) { otherBookMasterStatusUnreadV1_(bookId, tabName, statusH, gap); return; }
    }
    var srcIdCol = '';
    try { srcIdCol = responseIdColumnV1_(src); } catch (e) {}

    src.rows.forEach(function (r, si) {
      var empty = r.every(function (v) { return v === '' || v === null || v === undefined; });
      if (empty) return;

      var byHeader = {};
      src.headers.forEach(function (h, ci) {
        if (!h) return;
        var v = r[ci];
        if (v === '' || v === null || v === undefined) return;
        var target;
        try { target = matchHeaderV1_(h, here.headers); } catch (e) { target = ''; }
        if (!target) return;
        if (target === noteCol && byHeader[noteCol]) byHeader[noteCol] += '\n' + v;
        else byHeader[target] = v;
      });

      var own = (srcIdCol && src.col[srcIdCol.toUpperCase()] !== undefined)
        ? String(r[src.col[srcIdCol.toUpperCase()]] || '').trim() : '';
      var fp = '';
      try { fp = sharedFingerprintV1_(here.headers, idCol, noteCol, byHeader); } catch (e) {}
      var mappedH = function (H) { return here.col[H] === undefined ? '' : byHeader[here.headers[here.col[H]]]; };
      var ownSeen = own && (perRow ? evIndex.has(own, mappedH('SKILL ID'), mappedH('SKILL')) : seen[own]);
      if (ownSeen || (fp && seen[fp])) return;
      if (own && !perRow) seen[own] = true;
      if (fp) seen[fp] = true;

      rows.push(here.headers.map(function (h) {
        return (h && byHeader[h] !== undefined) ? byHeader[h] : '';
      }));
      froms.push(name);
      srcRows.push(src.firstDataRow + si);
    });
  });

  var out = { ok: true, sheet: here.sheet, headers: here.headers, col: here.col,
              rows: rows, firstDataRow: here.firstDataRow, froms: froms, srcRows: srcRows,
              combined: true };
  ALL_CACHE_V1[tabName] = out;
  return out;
}

/** JI2 (review RV3BI2-S2), JI8 (review JI2-SKILLID): which 19 SKILL EVIDENCE
 *  LOG rows of THIS book a row from another book is already here as. add()
 *  takes each of this book's rows; has() asks for the other book's row. It is
 *  here when this book has a row of the same response id and item:
 *    - the same SKILL ID, compared as the duplicate rule compares it
 *      (skillItemKeyV1_, JI11); or
 *    - when either side's SKILL ID is blank, the same skill name (normNameV1_)
 *      - the rule markCurrentV1_ keys a response's skill by (PR6 L2,
 *      blankId), so a row the record would call the same skill written twice
 *      is the same evidence here. Two different SKILL IDs are two items.
 *  The record (readTabAllV1_) and the merge plan (mergePlanV1_) both use it,
 *  so they agree on what is already here. */
function evidenceMergeIndexV1_() {
  var byId = Object.create(null), byName = Object.create(null), blankName = Object.create(null);   // no prototype (P11)
  // JI11 (review JI8-SKILLID-NORM): the SKILL ID as responseItemOfV1_ keys it
  // (inner whitespace, NBSP included, as one space), not trimmed alone.
  var sidOf = skillItemKeyV1_;
  return {
    add: function (rid, skillId, skill) {
      var sid = sidOf(skillId), nm = String(rid) + '|' + normNameV1_(skill);
      if (sid) byId[String(rid) + '|' + sid] = true; else blankName[nm] = true;
      byName[nm] = true;
    },
    has: function (rid, skillId, skill) {
      var sid = sidOf(skillId), nm = String(rid) + '|' + normNameV1_(skill);
      if (sid && byId[String(rid) + '|' + sid]) return true;
      return !!byName[nm] && (!sid || !!blankName[nm]);
    }
  };
}

/** The row number in THIS spreadsheet, or -1 for a row that came from another
 *  one. Every write asks this before it touches a cell. */
function realRowV1_(t, index) {
  if (!t || !t.ok) return -1;
  if (t.froms && t.froms[index]) return -1;
  return t.firstDataRow + index;
}

/** Which book a row came from. '' means this one. */
function rowSourceV1_(t, index) {
  return (t && t.froms && t.froms[index]) ? t.froms[index] : '';
}

/** JI4 (review L1-OTHERBOOK): the row's number in the sheet it came from -
 *  this book's sheet row, or, for a row from another book, that book's sheet
 *  row (0 when not known). With rowSourceV1_ it names one row of one book.
 *  Never a row to write to: writes use realRowV1_, which is -1 for those. */
function sourceRowV1_(t, index) {
  if (!t || !t.ok) return 0;
  if (t.froms && t.froms[index]) return (t.srcRows && t.srcRows[index]) || 0;
  return t.firstDataRow + index;
}

function readTabUncachedV1_(tabName) {
  // A book that cannot be opened throws (targetBookV1_ says why, with a code).
  // Only a TAB that is not there comes back ok:false - the two used to look
  // identical, which is how an unreachable tracker became a page of zeros.
  var sh = targetBookV1_().getSheetByName(tabName);
  if (!sh) return { ok: false, sheet: null, headers: [], col: {}, rows: [], firstDataRow: 0 };
  var hr = PORTAL.HEADER_ROW;
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var headers = sh.getRange(hr, 1, 1, lastCol).getValues()[0]
    .map(function (h) { return String(h == null ? '' : h).trim(); });
  var col = {};
  headers.forEach(function (h, i) {
    if (!h) return;
    col[h.toUpperCase()] = i;
    col[h.toUpperCase().replace(/\s+/g, ' ')] = i;
  });
  applyHeaderAliasesV1_(tabName, col);
  var lastRow = sh.getLastRow();
  var rows = lastRow > hr ? sh.getRange(hr + 1, 1, lastRow - hr, lastCol).getValues() : [];
  return { ok: true, sheet: sh, headers: headers, col: col, rows: rows, firstDataRow: hr + 1 };
}


/* ======================================================================
 * 20_Data.gs
 * ====================================================================== */

/**
 * The payload each role receives.
 *
 * One function per role. Each builds ONLY what that role is entitled to, so
 * a filtering mistake cannot leak another person's record into the page: the
 * data was never assembled in the first place.
 */

function daysAgoTextV1_(d) {
  if (!(d instanceof Date) || isNaN(d.getTime())) return 'never';
  var n = Math.floor((new Date() - d) / 86400000);
  if (n <= 0) return 'today';
  if (n === 1) return 'yesterday';
  return n + ' days ago';
}
function asDateV1_(v) {
  if (v instanceof Date && !isNaN(v.getTime())) return v;
  // A date-only text cell such as '2026-10-01' is a calendar day where the
  // programme runs (rule B' R2; the tracker's parseDateSafeV20_1_ reads it the
  // same way). new Date('2026-10-01') reads it as midnight UTC, which in
  // Eastern time is 8 PM the evening BEFORE: a PHASE START DATE typed as text
  // opened the two-key window a day early, and displays showed the day before.
  // An impossible day ('2026-10-00', '2026-13-01') is null, never rolled over
  // into the next or previous month (review4 3).
  var ymd = /^\s*(\d{4})-(\d{2})-(\d{2})\s*$/.exec(String(v == null ? '' : v));
  if (ymd) return localDateTimeV1_(ymd[1], ymd[2], ymd[3], 0, 0, 0);
  var d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}
/** A local (script time zone) Date from calendar parts, or null when the parts
 *  do not name a real date and time: the Date constructor would roll
 *  '2026-10-00' back to 30 September and '2026-13-01' on to next January. */
function localDateTimeV1_(y, mo, d, h, mi, s) {
  var p = [y, mo, d, h, mi, s].map(Number);
  var dt = new Date(p[0], p[1] - 1, p[2], p[3], p[4], p[5]);
  if (isNaN(dt.getTime())) return null;
  if (dt.getFullYear() !== p[0] || dt.getMonth() !== p[1] - 1 || dt.getDate() !== p[2] ||
      dt.getHours() !== p[3] || dt.getMinutes() !== p[4] || dt.getSeconds() !== p[5]) return null;
  return dt;
}
function levelKeyV1_(level) {
  var l = String(level || '').toLowerCase();
  if (l.indexOf('param') >= 0) return 'pmd';
  if (l.indexOf('advanc') >= 0 || l === 'aemt') return 'aemt';
  return 'emt';
}

/** Every trainee on the master, normalized. Closed people are marked, never
 *  silently dropped, so a caller must decide rather than inherit a filter. */
function traineesV1_() {
  return onePersonOneRecordV1_(traineeRowsV1_());
}

/** One person, one record, and THIS spreadsheet is the record.
 *
 *  Another spreadsheet may hold a row the target does not have - that is the
 *  whole reason for reading it. What it must never do is contradict the
 *  target about somebody who is in both, because then every screen shows
 *  whichever copy it happened to reach first.
 *
 *  That is not hypothetical. A four-month-old copy of this tracker was being
 *  read alongside it, and in that copy a trainee who has been closed and
 *  archived was still open, one who had been reassigned still named an
 *  officer who has since resigned, and the officer renamed on the roster
 *  still had her old name. Every one of those came back as a live problem
 *  needing a person, and none of them was real.
 *
 *  So: rows from this book win, by name, every time. A row only survives
 *  from elsewhere if nobody of that name is here at all. */
function onePersonOneRecordV1_(list) {
  var here = Object.create(null), out = [];   // no prototype (P11): a name such as 'constructor' is an ordinary key
  list.forEach(function (t) { if (!t.from) here[t.norm] = true; });
  list.forEach(function (t) {
    if (t.from && here[t.norm]) return;      // this book already has them
    out.push(t);
  });
  return out;
}

function traineeRowsV1_() {
  var t = readTabAllV1_(PORTAL.TAB.MASTER);
  if (!t.ok) return [];
  return t.rows.map(function (r, i) {
    var name = String(pickV1_(t, r, ['TRAINEE', 'TRAINEE NAME', 'NAME']) || '').trim();
    if (!normNameV1_(name)) return null;     // no name (blank or invisible characters only): no trainee
    var status = String(pickV1_(t, r, ['SET STATUS', 'PROGRAM STATUS']) || '').trim();
    var fto = String(pickV1_(t, r, ['ASSIGNED FTO', 'TRAINING OFFICER', 'FTO']) || '').trim();
    var email = String(pickV1_(t, r, [
      'TRAINEE EMAIL', 'EMAIL ADDRESS', 'EMAIL', 'PERSONAL EMAIL', 'WORK EMAIL'
    ]) || '').trim().toLowerCase();
    var started = asDateV1_(pickV1_(t, r, ['START DATE', 'STARTED']));
    // The cell as it is, for the two-key window: rule B' R6 reads it more
    // strictly than the displays do (releaseDateV1_).
    var phaseStartCell = pickV1_(t, r, ['PHASE START DATE', 'PHASE STARTED']);
    var phaseStart = asDateV1_(phaseStartCell);
    var level = String(pickV1_(t, r, ['LEVEL', 'CERT LEVEL', 'CERTIFICATION']) || '').trim();
    var phase = String(pickV1_(t, r, ['CURRENT PHASE', 'PHASE']) || '').trim();
    return {
      row: realRowV1_(t, i),
      from: rowSourceV1_(t, i),
      srcRow: sourceRowV1_(t, i),
      name: name,
      norm: normNameV1_(name),
      level: level,
      levelKey: levelKeyV1_(level),
      phase: phase,
      fto: fto,
      shift: String(pickV1_(t, r, ['SHIFT']) || '').trim(),
      email: email,
      started: started,
      phaseStart: phaseStart,
      phaseStartCell: phaseStartCell,
      status: status,
      closed: masterStatusClosedV1_(status),
      setupComplete: !!(level && phase && fto && started)
    };
  }).filter(Boolean);
}

/** The portal's one reading of SET STATUS / PROGRAM STATUS (round 8b F4):
 *  closed when the cell, as it reads, holds one of these words. */
function masterStatusClosedV1_(status) {
  return /closed|released|cleared|independent|withdraw|archiv/i.test(String(status == null ? '' : status));
}

/* ---------------- rule K1: which master row a name means (Phase 3b I1) ----------------
 *
 * Everywhere a name picks ONE 01 TRAINEE MASTER row (traineesV1_: this book's
 * rows win by name):
 *   - exactly one ACTIVE row of the name: that row, whatever cleared or
 *     closed rows of the name sit above or below it;
 *   - no active row: as before (each caller keeps its own pick);
 *   - MORE THAN ONE active row: fail closed. Two people are enrolled under one
 *     name and every record joined by name belongs to either. A write keyed by
 *     the name refuses with K1_WRITE_REFUSAL_V1 and writes nothing; the trainee,
 *     an FTO and a supervisor get K1_NOTICE_V1 and nothing of either row; the
 *     Training Division and the Medical Director get the record under the
 *     caution (k1CautionV1_). Nothing is merged. */
var K1_WRITE_REFUSAL_V1 = 'More than one active trainee row matches this name. The Training Division must correct ' +
  '01 TRAINEE MASTER first. Nothing was written.';
var K1_NOTICE_V1 = 'This record shares its name with another active enrolment on 01 TRAINEE MASTER, so it cannot be ' +
  'shown: the records filed under the name cannot be told apart. The Training Division must correct the master ' +
  'first. Nothing from either enrolment is shown here.';

/** { norm, rows, active, rec, ambiguous, noActive } for a name. rows: every
 *  traineesV1_ row of the name, in sheet order; active: those not closed; rec:
 *  the one active row, or null. */
function traineeK1V1_(name) {
  var norm = normNameV1_(name);
  var rows = norm ? traineesV1_().filter(function (t) { return t.norm === norm; }) : [];
  var active = rows.filter(function (t) { return !t.closed; });
  return { norm: norm, rows: rows, active: active, rec: active.length === 1 ? active[0] : null,
           ambiguous: active.length > 1, noActive: !active.length };
}

/** The caution the Training Division and the Medical Director read above a
 *  record whose name is on more than one active row ('' when it is not). */
function k1CautionV1_(k) {
  if (!k || !k.ambiguous) return '';
  var rows = k.active.map(function (t) { return masterRowKeyV1_(t) + (t.from ? ' (in ' + t.from + ')' : ''); });
  return 'Caution: ' + k.active.length + ' active enrolments on 01 TRAINEE MASTER share this name (rows ' +
    rows.join(', ') + '). The records below are joined by name, so they cannot be told apart: any of them may ' +
    'belong to either person. Nothing has been merged. Correct the master before acting on this record.';
}

/** For a name on more than one active row: which row a row-specific part
 *  of a screen (status, level, phase, officer, clearance, forms) was read
 *  from - the words the printable report uses. '' otherwise. */
function k1RowNoteV1_(k, t) {
  if (!k || !k.ambiguous || !t) return '';
  return 'Status, level, phase and officer below are row ' + masterRowKeyV1_(t) + (t.from ? ' (in ' + t.from + ')' : '') + '\'s.';
}

/** JI4 (review L1-OTHERBOOK): which master row a desk entry is, with its book
 *  (t.from): this book's sheet row, or the row it has in the other book. A row
 *  from another book used to be -1, so two of one other book were the same
 *  entry to personDetailV1 and to the page. */
function masterRowKeyV1_(t) {
  if (!t) return -1;
  return t.from ? (Number(t.srcRow) > 0 ? Number(t.srcRow) : -1) : t.row;
}

/** Throws K1_WRITE_REFUSAL_V1 when the name is on more than one active row. */
function refuseIfTraineeAmbiguousV1_(name) {
  if (traineeK1V1_(name).ambiguous) throw new Error(K1_WRITE_REFUSAL_V1);
}

/** Catalog threshold helpers — four convictions that make a skill ready. */
function cellNumV1_(r, t, names, fallback) {
  for (var i = 0; i < names.length; i++) {
    if (t.col[names[i]] !== undefined) {
      var n = Number(r[t.col[names[i]]]);
      return isNaN(n) ? (fallback || 0) : n;
    }
  }
  return fallback || 0;
}

/* What a skill needs before it is ready: the minimums on 15 SKILL CATALOG
   (B-12). The portal used to invent 3 / 2 / 2 / 2 whenever the matrix had no
   NEED columns - which it never has in production, where every catalog skill
   asks for 1 / 1 / 1 / 1 - so every bar on every screen was wrong. Now a need
   comes from the matrix's own NEED column, else the catalog row for that
   SKILL ID, else nowhere: the bar shows the count with need:null rather than
   a number nobody set. */
var BAR_NEED_HEADERS_V1 = {
  Successful:  { matrix: ['NEED SUCCESSFUL', 'REQUIRED SUCCESSFUL', 'SUCCESSFUL NEED'],
                 catalog: ['MIN SUCCESSFUL REPS', 'MIN SUCCESSFUL'] },
  Independent: { matrix: ['NEED INDEPENDENT', 'REQUIRED INDEPENDENT', 'INDEPENDENT NEED'],
                 catalog: ['MIN INDEPENDENT REPS', 'MIN INDEPENDENT'] },
  Dates:       { matrix: ['NEED DATES', 'REQUIRED DATES', 'DATES NEED'],
                 catalog: ['MIN DISTINCT DATES', 'MIN DATES'] },
  FTOs:        { matrix: ['NEED FTOS', 'REQUIRED FTOS', 'FTOS NEED'],
                 catalog: ['MIN DISTINCT FTOS', 'MIN FTOS'] }
};
var BAR_LABELS_V1 = ['Successful', 'Independent', 'Dates', 'FTOs'];

/** A count from a cell: a number, or null when blank or not a number. */
function numOrNullV1_(v) {
  if (v === '' || v === null || v === undefined) return null;
  var n = Number(v);
  return isNaN(n) ? null : n;
}

/** { ok, byId: { 'SK-1': { Successful, Independent, Dates, FTOs } } } from
 *  15 SKILL CATALOG; each value a number or null. */
function catalogMinimumsV1_() {
  var out = { ok: false, byId: Object.create(null) };   // no prototype (P11): keyed by SKILL ID
  var t = readTabV1_(PORTAL_CATALOG_TAB);
  if (!t.ok) return out;
  var iId = headerIndexV1_(t, ['SKILL ID']);
  if (iId < 0) return out;
  var idx = {};
  BAR_LABELS_V1.forEach(function (k) { idx[k] = headerIndexV1_(t, BAR_NEED_HEADERS_V1[k].catalog); });
  out.ok = true;
  t.rows.forEach(function (r) {
    var id = atV1_(r, iId);
    if (!id || out.byId[id]) return;
    var m = {};
    BAR_LABELS_V1.forEach(function (k) { m[k] = idx[k] < 0 ? null : numOrNullV1_(r[idx[k]]); });
    out.byId[id] = m;
  });
  return out;
}

/** Joint review UI-PRE-1 (acceptance check 1: no zeros for unreadable
 *  data): why skillsForV1_ had no rows to give, when 05 SKILLS PROGRESS was
 *  never read: the tab could not be read, or it has no TRAINEE column, so no
 *  row could be matched to anyone. '' when it was read (no rows is then a
 *  real answer). The words the printable report uses (U1-a); the read is the
 *  one skillsForV1_ makes (cached). */
function skillsUnreadV1_() {
  var why = '';
  try {
    var t = readTabAllV1_(PORTAL.TAB.SKILLS);
    if (!t.ok) why = 'could not be read';
    else if (t.col['TRAINEE'] === undefined) why = 'has no TRAINEE column, so no row on it could be matched to this trainee';
  } catch (e) { why = 'could not be read'; }
  return why ? PORTAL.TAB.SKILLS + ' ' + why + '. No skill is counted or listed here; this is not a finding that ' +
    'none are signed off.' : '';
}

function skillsForV1_(norm) {
  if (!norm) return [];                      // no name matches nobody's rows, not the blank ones
  var t = readTabAllV1_(PORTAL.TAB.SKILLS);
  if (!t.ok) return [];
  var catalog = null;
  var out = [];
  t.rows.forEach(function (r) {
    if (normNameV1_(r[t.col['TRAINEE']]) !== norm) return;
    var successful = cellNumV1_(r, t, ['SUCCESSFUL REPS', 'SUCCESSFUL'], 0);
    var independent = cellNumV1_(r, t, ['INDEPENDENT REPS', 'INDEPENDENT'], 0);
    var dates = cellNumV1_(r, t, ['DISTINCT DATES', 'DATES', 'DISTINCT DATE COUNT'], 0);
    var ftos = cellNumV1_(r, t, ['DISTINCT FTOS', 'DISTINCT FTO', 'FTOS', 'FTO COUNT'], 0);
    var skillId = t.col['SKILL ID'] !== undefined ? String(r[t.col['SKILL ID']] || '').trim() : '';
    var need = {}, source = {};
    BAR_LABELS_V1.forEach(function (k) {
      var ci = headerIndexV1_(t, BAR_NEED_HEADERS_V1[k].matrix);
      var v = ci < 0 ? null : numOrNullV1_(r[ci]);
      if (v !== null) { need[k] = v; source[k] = 'matrix'; return; }
      if (catalog === null) catalog = catalogMinimumsV1_();
      var c = skillId && catalog.ok && catalog.byId[skillId] ? catalog.byId[skillId][k] : null;
      need[k] = c; source[k] = c === null ? '' : 'catalog';
    });
    var readiness = String(r[t.col['READINESS']] || '').trim();
    var signoff = String(r[t.col['SIGN-OFF']] || '').trim();
    // U1-b (P11+ round 2): signed off in any case or spacing ('Signed off',
    // 'Signed Off', a no-break space), read as the gate reads it
    // (signoffMatchNormV1_), so a screen or report counts and marks every row
    // it shows as signed off. signedExact is the tracker's own reading
    // (exactly SIGNED OFF), which the release gate keeps.
    var signed = signoffMatchNormV1_(signoff) === 'signed off' || signoffMatchNormV1_(readiness) === 'signed off';
    var signedExact = signoff === 'SIGNED OFF' || readiness === 'SIGNED OFF';
    var known = BAR_LABELS_V1.every(function (k) { return need[k] !== null; });
    var row = {
      skill: String(r[t.col['SKILL']] || '').trim(),
      skillId: skillId,
      readiness: readiness,
      // The matrix SIGN-OFF cell as it reads, and whether the approval gate
      // opens for this row with no override (rule G, portalSkillGateReadyV1_).
      signoff: signoff,
      gateReady: false,
      signed: signed,
      signedExact: signedExact,
      successful: successful,
      independent: independent,
      distinctDates: dates,
      distinctFtos: ftos,
      // 'catalog' or 'matrix' when every need is known; '' when any is not.
      thresholds: known ? (BAR_LABELS_V1.every(function (k) { return source[k] === 'matrix'; }) ? 'matrix' : 'catalog') : '',
      bars: [
        { label: 'Successful', have: successful, need: need.Successful },
        { label: 'Independent', have: independent, need: need.Independent },
        { label: 'Dates', have: dates, need: need.Dates },
        { label: 'FTOs', have: ftos, need: need.FTOs }
      ]
    };
    out.push(row);
  });
  // The gate's view of each row, read against every row of this trainee: two
  // rows with one SKILL ID are signed off if either is (P6d).
  out.forEach(function (row) {
    var signedRow = portalGateSignedRowV1_(row, out);
    row.gateSigned = !!signedRow;
    row.gateSignedWhy = signedRow ? portalSignedWhyV1_(signedRow, row) : '';
    row.gateReady = portalSkillGateReadyV1_(row, out);
  });
  return out;
}

/** Hours since a Date, or -1. */
function hoursSinceV1_(d) {
  if (!(d instanceof Date) || isNaN(d.getTime())) return -1;
  return Math.floor((new Date() - d) / 3600000);
}

/** Parse "3/2 · 2/2 · …" style evidence summaries into four counts when columns lack them. */
function parseEvidenceBarsV1_(text) {
  var s = String(text || '');
  var m = s.match(/(\d+)\s*\/\s*(\d+)/g);
  if (!m || m.length < 2) return null;
  var bars = [];
  var labels = ['Successful', 'Independent', 'Dates', 'FTOs'];
  for (var i = 0; i < Math.min(m.length, 4); i++) {
    var p = m[i].match(/(\d+)\s*\/\s*(\d+)/);
    bars.push({ label: labels[i], have: Number(p[1]), need: Number(p[2]) });
  }
  while (bars.length < 4) bars.push({ label: labels[bars.length], have: 0, need: 1 });
  return bars;
}

/** Eval heat for a trainee: count, days since last, optional domain average. */
function evalHeatForV1_(norm) {
  var t = readTabAllV1_(PORTAL.TAB.EVAL);
  var out = { count: 0, days: -1, avg: null, lastEval: 'never' };
  if (!t.ok || !norm) return out;
  var iWho = headerIndexV1_(t, EVAL_TRAINEE_HEADERS_V1);
  var iWhen = headerIndexV1_(t, EVAL_DATE_HEADERS_V1);
  if (iWho < 0 || iWhen < 0) return out;
  var domains = ['Assessment', 'Treatment', 'Communication', 'Documentation',
                 'Scene Leadership', 'Professionalism'];
  var latest = null, sum = 0, nScores = 0;
  t.rows.forEach(function (r) {
    if (normNameV1_(r[iWho]) !== norm) return;
    out.count++;
    var d = asDateV1_(r[iWhen]);
    if (d && (!latest || d > latest)) latest = d;
    domains.forEach(function (h) {
      if (t.col[h] === undefined) return;
      var v = Number(r[t.col[h]]);
      if (v >= 1 && v <= 5) { sum += v; nScores++; }
    });
  });
  if (latest) {
    out.days = Math.floor((new Date() - latest) / 86400000);
    out.lastEval = daysAgoTextV1_(latest);
  }
  if (nScores) out.avg = Math.round((sum / nScores) * 100) / 100;
  return out;
}

/** Day count in current phase (or since start). */
function dayInPhaseV1_(t) {
  var d = t.phaseStart || t.started;
  if (!(d instanceof Date) || isNaN(d.getTime())) return null;
  return Math.max(0, Math.floor((new Date() - d) / 86400000));
}

/* ---------------- two-key release (B-02, rule B', owner decision D-2) ---------------- */
/* The tracker's rule, mirrored, not invented: releasing a Paramedic in Phase 4
   needs a Training Decision Record "Advancement review" from BOTH the Division
   Chief of Training and the Medical Director, recorded as separate rows on
   16 DECISIONS RAW (tracker DUAL_SIGNOFF_LEVELS_V19, DUAL_SIGNOFF_PHASE_V19,
   DUAL_ROLE_TRAINING_V19, DUAL_ROLE_MEDICAL_V19, decisionAlerts /
   signaturesOnFileV19_). Owner decision D-2 (2026-12-02, "Just paramedics"):
   the two keys are for Paramedic only; an Advanced EMT, like an EMT, is
   released on the Training Division key alone.

   Rule B' is shared with the tracker, and test/fixtures/release-key-vectors.json
   pins it (test/portal-release-keys.test.js). Normalised is the rule's
   Normalise (releaseNormV1_): the stray U+00C2 and the zero-width characters
   U+200B, U+200C, U+200D and U+FEFF removed, U+00A0 read as a space,
   whitespace collapsed, trimmed and lower-cased.
   R1 Two keys are required when CURRENT PHASE reads as Phase 4 and LEVEL is
      not a one-key level. CURRENT PHASE reads as Phase 4 when, normalised, it
      matches /^(p|phase)?\s*0*4\b/ ('Phase 4', '4', 'phase4', 'P4',
      'Phase 04', 'Phase 4 (extended)'; not 'Phase 14', 'Phase 3', '4th'),
      exactly as the rule says. One-key levels: 'EMT', 'Advanced EMT', 'AEMT'.
      A blank LEVEL, or any other ('Paramedic', 'EMT-P'), needs two keys (fail
      closed). The release screen's own Phase 4 gate (phaseIndexV1_) is a
      separate, wider check; when it reads Phase 4 and R1 does not, R7
      applies.
   R2 The window opens at the Raised time of the FIRST open 12 DECISION QUEUE
      row for the trainee whose item contains 'Advancement', scanning from the
      top, as the tracker's openQueueRowV19_ does. Open is the tracker's one
      closure rule: DECISION blank and STATUS not CLOSED. With no open row, the
      window opens at local midnight of the PHASE START DATE (date-only text
      such as '2026-10-01' is that local calendar day; a value with a time of
      day still opens at midnight of its day). With neither, nothing counts. When 12 DECISION QUEUE cannot be read (no tab, or not in
      the tracker's layout), the PHASE START DATE window is used and
      dualAuth.why says that it is the wider one.
   R3 For each role, only the NEWEST 'Advancement review' filing for the
      trainee in the window counts: it is that role's key only if its DECISION
      is 'Approved' or 'Released' AND its PHASE AT DECISION reads as Phase 4
      (R1's reading) AND its FILED BY is not blank. Anything else ('Reviewed : No Action', a
      Phase 3 stamp, a blank stamp, a blank FILED BY) means that role has no
      key. On equal timestamps the row lower on the sheet is the newer.
   R4 One person cannot turn both keys: when the two FILED BY values are the
      same, the Medical Director key does not count. v5: the same FILED BY once
      one leading title ('Dr', 'Dr.') is removed, or the same verified email.
   R6 A date is readable only as a valid Date, or as ISO text yyyy-mm-dd,
      yyyy-mm-ddThh:mm or yyyy-mm-ddThh:mm:ss naming a real local date and
      time (releaseDateV1_). Other text ('11/10', '10/01/2026'), ISO text
      with any character before or after it (' 2026-10-01'), a plain
      number and an impossible date ('2026-13-01') are unreadable. That
      applies to the queue Raised time, PHASE START DATE and the 16 TIMESTAMP;
      a filing with an unreadable TIMESTAMP is ignored.
   R7 (portal only) When the release screen's Phase 4 gate reads Phase 4 but
      CURRENT PHASE does not read as Phase 4 under R1, the release is refused
      and nothing is written, asking for CURRENT PHASE to be corrected on
      01 TRAINEE MASTER; the release screen shows the same reason as a
      caution (releasePhaseProblemV1_).
   R8 (rule K1, round 8) The trainee is the 01 TRAINEE MASTER row of that
      name; when the name is on more than one row, the one row that is an
      active trainee by the portal's one active-trainee test, the traineeRowsV1_
      `closed` flag on PROGRAM STATUS (releaseRowActiveV1_, the tracker's
      INACTIVE_STATUS_RE_V20_8; dualReleaseTraineeV1_). With none or more than one
      active, two keys are required at any phase and nothing counts; when the
      rows disagree on LEVEL, the level is treated as unrecognised. Whichever
      row of the name the caller holds, the answer is the same.
   R9 (rule K2, round 8) The Medical Director key counts only from the
      Medical Director on record: an active 90 PERSON REGISTRY row whose ROLE
      is Medical Director, matched by the filing's verified email when 16
      DECISIONS RAW has one, else by FILED BY with one leading title ignored
      (medicalDirectorsOnRecordV1_). Read-only.
   An open review whose Raised time cannot be read counts nothing (R2). Every
   refusal says why. */
var DUAL_RELEASE_LEVELS_V1        = ['Paramedic'];            // owner decision D-2
var DUAL_RELEASE_ONE_KEY_LEVELS_V1 = ['EMT', 'Advanced EMT', 'AEMT'];  // released on the Division key alone
var DUAL_RELEASE_PHASE_V1         = 'Phase 4';
var DUAL_RELEASE_PHASE_READING_V1 = /^(p|phase)?\s*0*4\b/;   // rule B' R1, on the normalised CURRENT PHASE
var DUAL_RELEASE_QUEUE_KEY_V1     = 'Advancement';            // the tracker's queue key (openQueueRowV19_)
var DUAL_RELEASE_ROLE_DIVISION_V1 = 'Division Chief of Training';
var DUAL_RELEASE_ROLE_MEDICAL_V1  = 'Medical Director';
var DUAL_RELEASE_ITEM_V1          = 'Advancement review';
var DUAL_RELEASE_DECISIONS_V1     = ['Approved', 'Released'];
var DECISIONS_WHEN_HEADERS_V1  = ['TIMESTAMP', 'DATE'];
var DECISIONS_BY_HEADERS_V1    = ['FILED BY', 'YOUR NAME', 'NAME'];
var DECISIONS_ROLE_HEADERS_V1  = ['ROLE', 'YOUR ROLE'];
var DECISIONS_WHO_HEADERS_V1   = ['TRAINEE', 'TRAINEE NAME'];
var DECISIONS_ITEM_HEADERS_V1  = ['ITEM TYPE', 'ITEM', 'DECISION TYPE'];
var DECISIONS_WHAT_HEADERS_V1  = ['DECISION'];
// The tracker stamps the phase into PHASE (or PHASE AT DECISION) by name.
var DECISIONS_PHASE_HEADERS_V1 = ['PHASE AT DECISION', 'PHASE'];

/** Rule B' Normalise, for every value the release path compares: String;
 *  remove U+00C2 (what a no-break space becomes when UTF-8 is read as
 *  Latin-1) and the zero-width characters U+200B, U+200C, U+200D and U+FEFF;
 *  U+00A0 is a space; collapse whitespace; trim; lower-case. A zero-width
 *  space cannot be seen on screen or in the sheet, so it must not change
 *  what a cell reads as. Names elsewhere in the portal keep normNameV1_. */
function releaseNormV1_(s) {
  return String(s == null ? '' : s)
    .replace(/[\u00C2\u200B\u200C\u200D\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function inNormListV1_(v, list) {
  var n = releaseNormV1_(v);
  return list.some(function (x) { return releaseNormV1_(x) === n; });
}

/* Rule K1 / K2 (round 8; release-key-vectors.json R8, R9). The words both
   projects use, so the screens and the tracker's mails say the same thing. */
var DUAL_RELEASE_DUP_PHRASE_V1 = 'more than one trainee row matches this name';
var DUAL_RELEASE_MD_PHRASE_V1 = 'Medical Director filing could not be matched to the Medical Director on record';
var PERSON_REGISTRY_TAB_V1 = '90 PERSON REGISTRY';
var DECISIONS_EMAIL_HEADERS_V1 = ['EMAIL ADDRESS', 'EMAIL'];

/** R8: is this master row (a traineeRowsV1_ record) an active trainee? Round
 *  8b: the portal's one definition of an active trainee, the `closed` flag
 *  traineeRowsV1_ sets for every screen (/closed|released|cleared|independent|
 *  withdraw|archiv/i on PROGRAM STATUS as the cell reads, not normalised), the
 *  same test as the tracker's INACTIVE_STATUS_RE_V20_8 (masterTraineeRowsV20_1_
 *  `closed`). So the release reads the same rows as active as the roster, the
 *  digests and the tracker do. 'Inactive' contains none of those words and is
 *  active; a 'Closed' with a zero-width character inside it is active too. */
function releaseRowActiveV1_(t) {
  return !!t && !t.closed;
}

/** R8 (rule K1). Which 01 TRAINEE MASTER row of this book is the trainee the
 *  caller holds? Every row whose TRAINEE normalises to the trainee's name is a
 *  candidate. Returns { rec, candidates, rows, unresolved, levelInDoubt }:
 *  rec is the one candidate, or the one active candidate; unresolved is true
 *  when there is more than one candidate and not exactly one is active (rec is
 *  then null). A trainee with no row of the name in this book (another book's
 *  row, or a record built by hand) is used as it is. Round 8b (F8): a name
 *  that normalises to '' (blank, spaces, or only invisible characters) is no
 *  name: it matches no row and no filing, and is unresolved (blankName). */
function dualReleaseTraineeV1_(trainee) {
  var want = releaseNormV1_(trainee.name || trainee.norm);
  if (!want) return { rec: null, candidates: 0, rows: [], unresolved: true, blankName: true, levelInDoubt: false };
  var cands = traineeRowsV1_().filter(function (t) {
    return !t.from && releaseNormV1_(t.name) === want;
  });
  var out = { rec: trainee, candidates: cands.length, rows: cands.map(function (t) { return t.row; }),
              unresolved: false, levelInDoubt: false };
  if (cands.length === 1) out.rec = cands[0];
  if (cands.length <= 1) return out;
  var active = cands.filter(function (t) { return releaseRowActiveV1_(t); });
  if (active.length !== 1) { out.unresolved = true; out.rec = null; return out; }
  out.rec = active[0];
  out.levelInDoubt = cands.some(function (t) { return releaseNormV1_(t.level) !== releaseNormV1_(cands[0].level); });
  return out;
}

/** R8: the words for a name on more than one master row, or ''. */
function dualReleaseDupNoteV1_(k) {
  if (!k || k.candidates < 2) return '';
  return DUAL_RELEASE_DUP_PHRASE_V1 + ' on ' + PORTAL.TAB.MASTER + ' (rows ' + k.rows.join(', ') + ')';
}

/** R9: a filer's name as the release rule compares it: normalised, with ONE
 *  leading title removed ('Dr. Syn Turner', 'Dr.Syn Turner', 'dr syn turner'
 *  read 'syn turner'; 'Drew Syn' is unchanged; 'Dr. Dr. Syn' reads 'dr. syn'). */
function releaseFilerKeyV1_(v) {
  return releaseNormV1_(v).replace(/^dr(\.\s*|\s+)/, '');
}

/** Round 8b (F8): the words for a FILED BY that is only a title ('Dr.'). Its
 *  filer key is '', so it is no FILED BY (R3), as the tracker reads it. */
var DUAL_RELEASE_TITLE_ONLY_PHRASE_V1 = 'a title with no name';

/** R9 (rule K2). The Medical Director(s) on record: every 90 PERSON REGISTRY
 *  row whose ROLE normalises to 'medical director' and whose ACTIVE normalises
 *  to '', 'y' or 'yes' (no ACTIVE column is the registry's default Y).
 *  Columns by header: DISPLAY NAME (else NAME), EMAIL, ROLE, ACTIVE; the
 *  NORMALIZED NAME column is not used. READ-ONLY.
 *  { ok, problem, rows: [{ name, nameKey, email }] }. */
function medicalDirectorsOnRecordV1_() {
  var out = { ok: false, problem: '', rows: [] };
  var t = readTabV1_(PERSON_REGISTRY_TAB_V1);
  if (!t.ok) { out.problem = 'there is no ' + PERSON_REGISTRY_TAB_V1 + ' tab in this spreadsheet'; return out; }
  var iName = headerIndexV1_(t, ['DISPLAY NAME', 'NAME']);
  var iEmail = headerIndexV1_(t, ['EMAIL']);
  var iRole = headerIndexV1_(t, ['ROLE']);
  var iActive = headerIndexV1_(t, ['ACTIVE']);
  if (iName < 0 || iRole < 0) {
    out.problem = PERSON_REGISTRY_TAB_V1 + ' has no ' + (iName < 0 ? 'DISPLAY NAME' : 'ROLE') + ' column';
    return out;
  }
  t.rows.forEach(function (r) {
    if (releaseNormV1_(r[iRole]) !== 'medical director') return;
    var a = iActive < 0 ? '' : releaseNormV1_(r[iActive]);
    if (a !== '' && a !== 'y' && a !== 'yes') return;
    out.rows.push({ name: atV1_(r, iName), nameKey: releaseFilerKeyV1_(r[iName]),
                    email: iEmail < 0 ? '' : releaseNormV1_(r[iEmail]) });
  });
  out.ok = out.rows.length > 0;
  if (!out.ok) {
    out.problem = 'there is no active Medical Director on ' + PERSON_REGISTRY_TAB_V1 + ' (no row whose ROLE is ' +
      'Medical Director with ACTIVE Y or blank)';
  }
  return out;
}

/** Does this LEVEL need both keys? Paramedic does; EMT, Advanced EMT and
 *  AEMT do not (D-2, R1). Blank, or anything else, is unreadable and does
 *  (fail closed). */
function dualReleaseLevelV1_(level) {
  if (inNormListV1_(level, DUAL_RELEASE_LEVELS_V1)) return true;
  return !inNormListV1_(level, DUAL_RELEASE_ONE_KEY_LEVELS_V1);
}

/** Does this phase read as Phase 4 for the two keys? Rule B' R1, word for
 *  word and as the tracker reads it: the normalised value matches
 *  /^(p|phase)?\s*0*4\b/. Used for CURRENT PHASE and, by R3, for PHASE AT
 *  DECISION. Not phaseIndexV1_, which takes the first number it finds
 *  ('Phase-4', 'Step 4'), so the portal and the tracker cannot disagree about
 *  whether the Medical Director is needed. */
function dualReleasePhaseV1_(phase) {
  return DUAL_RELEASE_PHASE_READING_V1.test(releaseNormV1_(phase));
}

/** R1: does releasing this trainee need both keys? v20.8 round 8 (R8): read
 *  from the trainee's one active master row; a name that cannot be resolved to
 *  one row needs both at any phase, and a LEVEL the rows disagree on is
 *  treated as unrecognised. */
function dualReleaseRequiredV1_(trainee) {
  if (!trainee) return false;
  return dualReleaseRequiredForV1_(dualReleaseTraineeV1_(trainee));
}
function dualReleaseRequiredForV1_(k) {
  if (k.unresolved) return true;
  return dualReleasePhaseV1_(k.rec.phase) && (k.levelInDoubt || dualReleaseLevelV1_(k.rec.level));
}

/** Rule B' R7 (portal only, conservative). The release screen's Phase 4 gate
 *  (phaseIndexV1_, the first number in CURRENT PHASE) is wider than R1:
 *  'Phase-4', 'Ph. 4', '4th' or a 'Phase 4' behind an invisible character
 *  outside Normalise pass the gate, while R1 does not read them as Phase 4
 *  and so would ask for no Medical Director key. Rather than guess which
 *  reading is meant, the release waits until CURRENT PHASE is corrected.
 *  Returns the reason, for the release screen and the refusal alike, or ''
 *  when the two readings agree. Any level is refused: the problem is the
 *  phase. The reason is worded by level: a one-key level (EMT, Advanced EMT,
 *  AEMT) never needs a Medical Director authorisation, so for it the reason
 *  says only that the two readings differ; for a two-key level (Paramedic,
 *  or a level that is blank or not recognised, fail closed) that key is in
 *  doubt and the reason says so. */
function releasePhaseProblemV1_(trainee) {
  if (!trainee) return '';
  if (phaseIndexV1_(trainee.phase) !== PORTAL_PHASES_V1.length - 1) return '';
  if (dualReleasePhaseV1_(trainee.phase)) return '';
  var shown = String(trainee.phase == null ? '' : trainee.phase).trim();
  var why = dualReleaseLevelV1_(trainee.level)
    ? '. The release screen takes that as ' + DUAL_RELEASE_PHASE_V1 + ', but the two-key release rule does ' +
      'not, so the portal cannot tell whether a ' + DUAL_RELEASE_ROLE_MEDICAL_V1 + ' authorisation is needed. '
    : '. The release screen and the release rule read the phase differently: the release screen takes that ' +
      'as ' + DUAL_RELEASE_PHASE_V1 + ', the release rule does not. ';
  return 'CURRENT PHASE on ' + PORTAL.TAB.MASTER + ' reads "' + shown + '"' +
    (/[^\x20-\x7E]/.test(shown) ? ', which holds a character that may not show on screen' : '') + why +
    'Correct CURRENT PHASE on ' + PORTAL.TAB.MASTER + ' to "' + DUAL_RELEASE_PHASE_V1 + '" before clearing';
}

/** Is this DECISION value a release key? Exactly one of
 *  DUAL_RELEASE_DECISIONS_V1, ignoring case and spacing; nothing else. */
function releaseDecisionQualifiesV1_(v) {
  var d = releaseNormV1_(v);
  return !!d && DUAL_RELEASE_DECISIONS_V1.some(function (x) { return releaseNormV1_(x) === d; });
}

/** Rule B' R6: a cell as a date for the two-key window, or null. Readable
 *  only as a valid Date, or as ISO text 'yyyy-mm-dd', 'yyyy-mm-ddThh:mm' or
 *  'yyyy-mm-ddThh:mm:ss' (local time) naming a real date and time. Anything
 *  else is unreadable: other text ('11/10', '10/01/2026'), a plain number
 *  (a sheet serial read as milliseconds is 1970, which would count every
 *  key ever filed), an impossible date ('2026-13-01', '2026-10-00'), and
 *  ISO text with anything before or after it (' 2026-10-01', a leading tab
 *  or U+FEFF, a trailing U+00A0). The text is matched as it is, never
 *  trimmed, exactly as the tracker's readableDateV20_8_ reads it.
 *  A blank cell is null, never 1970. Stricter than asDateV1_, which the
 *  displays keep. */
function releaseDateV1_(cell) {
  if (cell instanceof Date) return isNaN(cell.getTime()) ? null : cell;
  if (typeof cell !== 'string') return null;
  var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(cell);
  if (!m) return null;
  return localDateTimeV1_(m[1], m[2], m[3], m[4] || 0, m[5] || 0, m[6] || 0);
}

/** R2: where the keys are counted from, for one trainee.
 *  { at: Date|null, text, note, why }: `text` describes the window for the
 *  messages, `note` is set when 12 DECISION QUEUE could not be read and the
 *  wider PHASE START DATE window was used, `why` when no window is known. */
function dualReleaseWindowV1_(trainee, want) {
  var out = { at: null, text: '', note: '', why: '' };
  var q = readTabV1_(PORTAL.TAB.DECISION_QUEUE);
  var readable = q.ok && decisionQueueLayoutOkV1_(q);
  if (readable) {
    for (var i = 0; i < q.rows.length; i++) {
      var r = q.rows[i];
      if (!want || releaseNormV1_(r[DQ_POS_V1.trainee]) !== want) continue;   // F8: '' matches no row
      if (String(r[DQ_POS_V1.item] == null ? '' : r[DQ_POS_V1.item]).indexOf(DUAL_RELEASE_QUEUE_KEY_V1) < 0) continue;
      if (!decisionQueueRowOpenV1_(r)) continue;
      var raised = releaseDateV1_(r[DQ_POS_V1.raised]);
      if (!raised) {
        out.why = 'the open ' + DUAL_RELEASE_ITEM_V1 + ' on ' + PORTAL.TAB.DECISION_QUEUE + ' (row ' +
          realRowV1_(q, i) + ') has no Raised time the portal can read, so it cannot tell which ' +
          'authorisations were filed for it';
        return out;
      }
      out.at = new Date(raised.getTime());
      out.text = 'since the open ' + DUAL_RELEASE_ITEM_V1 + ' was raised on ' + raised.toDateString();
      return out;
    }
  }
  // R6 on the cell as it is on the master (phaseStartCell); a record built
  // without it falls back to the Date the record holds.
  var cell = trainee.hasOwnProperty('phaseStartCell') ? trainee.phaseStartCell : trainee.phaseStart;
  var read = releaseDateV1_(cell);
  var start = read ? new Date(read.getTime()) : null;
  if (!start) {
    var given = cell instanceof Date || String(cell == null ? '' : cell).trim() !== '';
    // Text that only reads as a date once trimmed is shown trimmed, so say
    // what is around it (R6: nothing may be).
    var around = cell instanceof Date || String(cell) === String(cell).trim() ? ''
      : ', with a space or a hidden character before or after it';
    out.why = 'there is no open ' + DUAL_RELEASE_ITEM_V1 + ' on ' + PORTAL.TAB.DECISION_QUEUE +
      (readable ? '' : ' the portal can read') + ' and ' +
      (given ? 'the PHASE START DATE on ' + PORTAL.TAB.MASTER + ' (' +
        (cell instanceof Date ? 'an invalid date' : '"' + String(cell).trim() + '"' + around) +
        ') is not a date the portal can read (a date, or text written like 2026-10-01)'
        : 'the Phase 4 start date is blank on ' + PORTAL.TAB.MASTER) +
      ', so the portal cannot tell which authorisations were filed in Phase 4';
    return out;
  }
  start.setHours(0, 0, 0, 0);
  out.at = start;
  out.text = 'since Phase 4 began on ' + start.toDateString();
  if (!readable) {
    out.note = PORTAL.TAB.DECISION_QUEUE + (q.ok ? ' is not in the layout the tracker writes' :
      ' is not in this spreadsheet') + ', so the authorisations are counted from the Phase 4 start (' +
      start.toDateString() + ', the PHASE START DATE), a wider window than the open ' + DUAL_RELEASE_ITEM_V1 +
      ' would give: an authorisation filed for an earlier review in this Phase 4 counts too';
  }
  return out;
}

/** { required, division, medical, complete, why } for one trainee (rule B').
 *  complete = required && division && medical. Round 8b: also keyRow, the
 *  01 TRAINEE MASTER row these answers were read from (0 when the name is on
 *  more than one row and not exactly one is active: unresolved is then true),
 *  so a release writes that row or nothing (releaseTraineeUnlockedV1_). */
function dualAuthForV1_(trainee) {
  var out = { required: false, division: false, medical: false, complete: false, why: '', keyRow: 0, unresolved: false };
  if (!trainee) return out;
  // R8 (rule K1): the trainee's one active master row, whichever row the caller holds
  var k = dualReleaseTraineeV1_(trainee);
  out.unresolved = !!k.unresolved;
  out.keyRow = k.rec && !k.rec.from && k.rec.row > 0 ? k.rec.row : 0;
  out.required = dualReleaseRequiredForV1_(k);
  if (!out.required) return out;
  var dupNote = dualReleaseDupNoteV1_(k);
  if (dupNote) { out.duplicateRows = k.rows.slice(); out.levelInDoubt = k.levelInDoubt; }
  if (k.blankName) {          // round 8b (F8): as the tracker says it for a blank trainee name
    out.why = 'no authorisation can count: the trainee name is blank once spaces and invisible characters are ' +
      'removed, so it matches no row on ' + PORTAL.TAB.MASTER + ' and no filing. Correct the TRAINEE cell on ' +
      PORTAL.TAB.MASTER;
    return out;
  }
  if (k.unresolved) {
    out.why = 'no authorisation can count: ' + dupNote + ', and none of them, or more than one, is active by ' +
      'PROGRAM STATUS, so the portal cannot tell which one is ' + String(trainee.name || '').trim() +
      '. Close the rows that are not the current trainee (PROGRAM STATUS), or correct the names';
    return out;
  }
  var activeNote = dupNote ? 'note: ' + dupNote + '; row ' + k.rec.row + ', the one active row, is the trainee' +
    (k.levelInDoubt ? ', and as the rows disagree on LEVEL it is treated as ' + DUAL_RELEASE_LEVELS_V1.join(' or ') : '') : '';
  trainee = k.rec;

  var want = releaseNormV1_(trainee.name || trainee.norm);
  var win = dualReleaseWindowV1_(trainee, want);
  var withNote = function (s) { return [win.note, s, activeNote].filter(Boolean).join('; '); };
  if (!win.at) {
    out.why = [win.why, activeNote].filter(Boolean).join('; ');
    return out;
  }
  if (win.note) out.windowNote = win.note;

  var t = readTabV1_(PORTAL.TAB.DECISIONS);
  if (!t.ok) {
    out.why = withNote(PORTAL.TAB.DECISIONS + ' is not in this spreadsheet, so neither authorisation ' +
      'can be checked');
    return out;
  }
  var iWhen  = headerIndexV1_(t, DECISIONS_WHEN_HEADERS_V1);
  var iBy    = headerIndexV1_(t, DECISIONS_BY_HEADERS_V1);
  var iRole  = headerIndexV1_(t, DECISIONS_ROLE_HEADERS_V1);
  var iWho   = headerIndexV1_(t, DECISIONS_WHO_HEADERS_V1);
  var iItem  = headerIndexV1_(t, DECISIONS_ITEM_HEADERS_V1);
  var iWhat  = headerIndexV1_(t, DECISIONS_WHAT_HEADERS_V1);
  var iPhase = headerIndexV1_(t, DECISIONS_PHASE_HEADERS_V1);
  var iEmail = headerIndexV1_(t, DECISIONS_EMAIL_HEADERS_V1);   // R9: only when the form collects verified emails
  if (iWhen < 0 || iBy < 0 || iRole < 0 || iWho < 0 || iItem < 0 || iWhat < 0 || iPhase < 0) {
    out.why = withNote(PORTAL.TAB.DECISIONS + ' is missing a TIMESTAMP, FILED BY, ROLE, TRAINEE, ' +
      'ITEM TYPE, DECISION or PHASE AT DECISION column, so the authorisations cannot be read');
    return out;
  }

  // R3: the newest filing of each role in the window. On an equal timestamp
  // the lower row (filed later) is the newer.
  var roleDiv = releaseNormV1_(DUAL_RELEASE_ROLE_DIVISION_V1);
  var roleMd = releaseNormV1_(DUAL_RELEASE_ROLE_MEDICAL_V1);
  var item = releaseNormV1_(DUAL_RELEASE_ITEM_V1);
  var newest = { division: null, medical: null };
  t.rows.forEach(function (r) {
    if (!want || releaseNormV1_(r[iWho]) !== want) return;   // F8: a blank name matches no filing
    if (releaseNormV1_(r[iItem]) !== item) return;
    var when = releaseDateV1_(r[iWhen]);          // R6: unreadable TIMESTAMP, ignored
    if (!when || when < win.at) return;
    var role = releaseNormV1_(r[iRole]);
    var slot = role === roleDiv ? 'division' : (role === roleMd ? 'medical' : '');
    if (!slot) return;
    var f = { by: releaseNormV1_(r[iBy]), byKey: releaseFilerKeyV1_(r[iBy]), shownBy: atV1_(r, iBy),
              email: iEmail < 0 ? '' : releaseNormV1_(r[iEmail]),
              when: when, decision: atV1_(r, iWhat), phase: atV1_(r, iPhase) };
    f.decides = releaseDecisionQualifiesV1_(f.decision);
    f.inPhase4 = dualReleasePhaseV1_(f.phase);    // R3: R1's reading
    // F8 (round 8b): FILED BY must name somebody once one leading title is removed ('Dr.' alone does not)
    f.key = f.decides && f.inPhase4 && !!f.byKey;
    if (!newest[slot] || when.getTime() >= newest[slot].when.getTime()) newest[slot] = f;
  });
  var div = newest.division, md = newest.medical;
  // R9 (rule K2): the Medical Director's newest filing counts only from the
  // Medical Director on record. A verified email decides when the filing has
  // one; otherwise FILED BY, one leading title ignored. It used to be any
  // FILED BY at all under the Medical Director role (Phase 3 D6).
  var onRecord = null;
  if (md && md.byKey) {
    onRecord = medicalDirectorsOnRecordV1_();
    md.onRecord = onRecord.ok && onRecord.rows.some(function (p) {
      return md.email ? (p.email !== '' && p.email === md.email) : (p.nameKey !== '' && p.nameKey === md.byKey);
    });
    if (!md.onRecord) md.key = false;
  }
  out.division = !!(div && div.key);
  // R4 (v5): the second key only counts when somebody else turned it: not the
  // same FILED BY once one leading title is removed, nor the same verified email.
  var samePerson = function (a, b) { return a.byKey === b.byKey || (a.email !== '' && a.email === b.email); };
  var sameFiler = !!(div && div.key && md && md.key && samePerson(div, md));
  out.medical = !!(md && md.key) && !sameFiler;
  out.complete = out.division && out.medical;
  if (md && md.byKey && md.decides && md.inPhase4 && !md.onRecord) out.medicalNotOnRecord = true;

  var parts = [];
  var notKey = function (role, f) {
    var head = 'the ' + role + '\'s newest ' + DUAL_RELEASE_ITEM_V1 + ' filing (' + f.when.toDateString() + ') ';
    if (!f.decides) {
      return head + 'reads ' + (f.decision ? '"' + f.decision + '"' : 'blank (no decision)') + ', which is not a ' +
        'release key: only "' + DUAL_RELEASE_DECISIONS_V1.join('" or "') + '" is';
    }
    if (!f.inPhase4) {
      return head + (f.phase ? 'is stamped PHASE AT DECISION "' + f.phase + '"' : 'has a blank PHASE AT DECISION') +
        ', not ' + DUAL_RELEASE_PHASE_V1 + ', so it is not a release key for this ' + DUAL_RELEASE_PHASE_V1 + ' release';
    }
    if (!f.byKey) {
      return head + 'has no FILED BY' + (f.by ? ' (it reads "' + f.shownBy + '", ' + DUAL_RELEASE_TITLE_ONLY_PHRASE_V1 + ')' : '') +
        ', so nobody can show it was filed by a second person; it is not a release key';
    }
    return head + 'is not a release key: ' + DUAL_RELEASE_MD_PHRASE_V1 + ' (' + (!onRecord.ok ? onRecord.problem
      : (f.email ? 'the verified email on the filing is not the EMAIL of an active Medical Director row on ' +
          PERSON_REGISTRY_TAB_V1
        : 'FILED BY "' + f.shownBy + '" is not the DISPLAY NAME of an active Medical Director row on ' +
          PERSON_REGISTRY_TAB_V1 + ' (a leading "Dr" is ignored)')) + '): the Medical Director on record must ' +
      'file the ' + DUAL_RELEASE_ITEM_V1 + ', or ' + PERSON_REGISTRY_TAB_V1 + ' must be corrected' +
      (div && div.key && samePerson(div, f) ? '; it was also filed by the same person as the ' +
        DUAL_RELEASE_ROLE_DIVISION_V1 + '\'s, and one person cannot turn both keys' : '');
  };
  if (!out.division) {
    parts.push(div ? notKey(DUAL_RELEASE_ROLE_DIVISION_V1, div)
      : 'no ' + DUAL_RELEASE_ROLE_DIVISION_V1 + ' "' + DUAL_RELEASE_ITEM_V1 + '" decision is on ' +
        PORTAL.TAB.DECISIONS);
  }
  if (!out.medical) {
    if (sameFiler) {
      parts.push('the ' + DUAL_RELEASE_ROLE_MEDICAL_V1 + '\'s ' + DUAL_RELEASE_ITEM_V1 + ' filing was filed by the ' +
        'same person as the ' + DUAL_RELEASE_ROLE_DIVISION_V1 + '\'s, and one person cannot turn both keys: a ' +
        DUAL_RELEASE_ROLE_MEDICAL_V1 + '\'s decision filed by a different person is needed');
    } else {
      parts.push(md ? notKey(DUAL_RELEASE_ROLE_MEDICAL_V1, md)
        : 'no ' + DUAL_RELEASE_ROLE_MEDICAL_V1 + ' "' + DUAL_RELEASE_ITEM_V1 + '" decision is on ' +
          PORTAL.TAB.DECISIONS);
    }
  }
  if (parts.length) parts[parts.length - 1] += ' (counting filings ' + win.text + ')';
  out.why = withNote(parts.join('; '));
  return out;
}

/** Open urgent concerns on 04, newest first, by the same closure rules the
 *  Medical Director's screen uses. `keepUnnamed` keeps rows whose trainee cell
 *  is blank. Returns { ok, cases, warnings }. */
function openUrgentConcernsV1_(keepUnnamed) {
  var t = readTabAllV1_(PORTAL.TAB.URGENT);
  if (!t.ok) {
    return { ok: false, cases: [], warnings: [PORTAL.TAB.URGENT +
      ' is not in this spreadsheet, so nothing can be shown here.'] };
  }
  var iWho  = headerIndexV1_(t, URGENT_TRAINEE_HEADERS_V1);
  var iFrom = headerIndexV1_(t, URGENT_REPORTER_HEADERS_V1);
  var iWhat = headerIndexV1_(t, URGENT_WHAT_HEADERS_V1);
  var iWhen = headerIndexV1_(t, URGENT_WHEN_HEADERS_V1);
  var iCat  = headerIndexV1_(t, URGENT_CATEGORY_HEADERS_V1);
  var iStat = headerIndexV1_(t, URGENT_STATUS_HEADERS_V1);
  var iShut = headerIndexV1_(t, URGENT_CLOSED_HEADERS_V1);
  var iRes  = headerIndexV1_(t, URGENT_RESOLUTION_HEADERS_V1);

  var warnings = [];
  // JI18: whoMissing goes back for a reader that lists by name. JI21 (review
  // JI18-WHO-MISSING-WORDING): that reader is the Division desk, where other
  // items are attributed to people, so it gets its own sentence; the Medical
  // Director's screen keeps its warning as it was.
  var whoMissing = iWho >= 0 ? '' : PORTAL.TAB.URGENT + ' has no column naming the trainee, so it is not ' +
    'known whether an open urgent concern names someone on no trainee master.';
  if (whoMissing) warnings.push(PORTAL.TAB.URGENT + ' has no column naming the trainee, ' +
    'so nothing on this screen can be attributed to a person. Nothing is being guessed at.');
  if (iWhat < 0) warnings.push(PORTAL.TAB.URGENT + ' has no column holding the account ' +
    'of what happened, so these cases are shown without one.');
  if (iRes < 0) warnings.push(PORTAL.TAB.URGENT + ' has no RESOLUTION (TCO) column, so no concern ' +
    'on it can be read as resolved: every one is treated as open.');

  var cases = [];
  t.rows.forEach(function (r, i) {
    if (!rowHasAnythingV1_(r)) return;
    var who = atV1_(r, iWho);
    if (!normNameV1_(who)) who = '';         // invisible characters only: nobody is named
    if (iWho >= 0 && !who && !keepUnnamed) return;

    // Rule U: only a recorded resolution closes a concern.
    var state = urgentRowStateV1_(r, iRes, iStat, iShut);
    if (!state.open) return;

    var when = iWhen < 0 ? null : asDateV1_(r[iWhen]);
    cases.push({
      row: realRowV1_(t, i),
      book: rowSourceV1_(t, i),
      srcRow: sourceRowV1_(t, i),   // JI15: the row in its own book, to name it (never to write to)
      trainee: who || '(nobody is named on this row)',
      named: !!who,
      norm: normNameV1_(who),
      from: atV1_(r, iFrom) || '(the reporter is not named)',
      category: atV1_(r, iCat),
      when: when ? when.toDateString() : 'no date on the row',
      at: when ? when.getTime() : 0,
      what: atV1_(r, iWhat),
      note: state.note
    });
  });
  cases.sort(function (a, b) { return b.at - a.at; });
  return { ok: true, cases: cases, warnings: warnings, whoMissing: whoMissing };
}

/** JI15 (check 7): open urgent concerns whose trainee is on no trainee master
 *  - not this book's 01 TRAINEE MASTER in any status, not a listed book's
 *  that was read, and not 17 TRAINEE ARCHIVE. A misspelt name, or a name
 *  only on another book's master that was left out (JI10, JI12), reached no
 *  Division screen: the person cards, the released list and the archive are
 *  all by master name. Only the Medical Director's list showed it.
 *  Open is rule U, as openUrgentConcernsV1_ reads it for that list. A row
 *  that names nobody is not here (the Medical Director's list shows it).
 *  masterRows: traineesV1_() (every status); archiveList: archive.list.
 *  { read, list: [{ trainee, when, ref, note }], total, why }. Read only.
 *  JI18 (review JI15-READ-FAILURE-PATHS): with no column naming the trainee
 *  on 04 no row can be matched to a name, so read is false and why is
 *  openUrgentConcernsV1_'s own warning (JI25: only while a concern is open;
 *  with none open the list is known to be empty). archiveNote (archive.note: 17 TRAINEE
 *  ARCHIVE could not be read) is passed back: the list then also holds names
 *  that may be on the archive, and the page says so. */
function urgentOnNoMasterV1_(masterRows, archiveList, archiveNote) {
  var known = Object.create(null);   // no prototype (P11): a name such as 'constructor' is an ordinary key
  (masterRows || []).forEach(function (m) { if (m && m.norm) known[m.norm] = true; });
  (archiveList || []).forEach(function (a) { var n = normNameV1_(a && a.name); if (n) known[n] = true; });
  var open = openUrgentConcernsV1_(false);
  // JI21: the Division desk's own words when 04 is missing (the Medical
  // Director's screen keeps "so nothing can be shown here").
  if (!open.ok) return { read: false, list: [], total: 0, why: PORTAL.TAB.URGENT + ' is not in this spreadsheet, so it could not be read.' };
  // JI25 (review JI21-NOT-KNOWN-WHEN-NOTHING-OPEN): with no trainee column
  // every open row is in open.cases, so when there is none it is known that
  // none is open: an empty list, as the Medical Director's total of 0.
  if (open.whoMissing && open.cases.length) return { read: false, list: [], total: 0, why: open.whoMissing };
  var list = open.cases.filter(function (c) { return c.named && c.norm && !known[c.norm]; }).map(function (c) {
    return { trainee: c.trainee, when: c.when,
             ref: PORTAL.TAB.URGENT + (c.srcRow ? ' row ' + c.srcRow : ', row not known') + (c.book ? ' in ' + c.book : ''),
             note: c.note || '' };
  });
  return { read: true, list: list.slice(0, 25), total: list.length, why: '', archiveNote: archiveNote || '' };
}

/** Non-blocking cautions for the release card and screen (C's D9). They do
 *  not change who can be cleared; they make sure nobody clears a trainee
 *  without seeing them. */
function clearanceWarningsV1_(trainee) {
  var w = [];
  var evalProblem = '';
  try { evalProblem = evalHeaderProblemV1_(); } catch (e0) { evalProblem = ''; }
  if (evalProblem) w.push('Evaluation dates cannot be read: ' + evalProblem);
  else if (!lastEvalForV1_(trainee.norm)) w.push('Never evaluated');
  var open = openUrgentConcernsV1_(false);
  if (!open.ok) w.push('Urgent concerns cannot be read: ' + PORTAL.TAB.URGENT + ' is not in this spreadsheet');
  var mine = open.cases.filter(function (c) { return c.norm === trainee.norm; });
  if (mine.length) {
    var marked = mine.filter(function (c) { return !!c.note; }).length;
    var note = URGENT_MARKED_CLOSED_NOTE_V1.charAt(0).toLowerCase() + URGENT_MARKED_CLOSED_NOTE_V1.slice(1);
    w.push((mine.length === 1 ? 'Open urgent concern' : mine.length + ' open urgent concerns') +
      (!marked ? '' : ' (' + (mine.length === 1 ? '' : marked + ' ') + note + ')'));
  }
  return w;
}

/**
 * Can they clear for the truck? Phase 4 + every matrix skill signed off +
 * no open skill-validation items. Gaps are human-readable for the desk.
 *
 * Also returned, and not part of canClear (the criteria are unchanged):
 *   dualAuth  the two-key status (rule B': a Paramedic in Phase 4, owner
 *             decision D-2). releaseTraineeV1 refuses until both keys are on
 *             file.
 *   warnings  cautions to show beside the release ('Never evaluated', 'Open
 *             urgent concern', and the wider-window note when 12 DECISION
 *             QUEUE cannot be read).
 */
function clearanceAssessmentV1_(trainee) {
  var out = {
    phase4: false,
    canClear: false,
    signed: 0,
    total: 0,
    gaps: [],
    warnings: [],
    dualAuth: { required: false, division: false, medical: false, complete: false, why: '' }
  };
  if (!trainee || trainee.closed) {
    out.gaps.push('Not an active trainee.');
    return out;
  }
  out.phase4 = phaseIndexV1_(trainee.phase) === 3;
  if (!out.phase4) {
    out.gaps.push('Still in ' + (trainee.phase || 'an earlier phase') +
      ' — Phase 4 comes first.');
    return out;
  }
  out.dualAuth = dualAuthForV1_(trainee);
  out.warnings = clearanceWarningsV1_(trainee);
  // R7: shown first, because releaseTraineeV1 refuses until it is fixed.
  var phaseProblem = releasePhaseProblemV1_(trainee);
  if (phaseProblem) out.warnings.unshift(phaseProblem);
  if (out.dualAuth.windowNote) out.warnings.push(out.dualAuth.windowNote);
  // R8 / R9 (round 8): an identity problem behind a missing key is a caution
  // too, so the release card shows it and not only the release screen.
  var k = dualReleaseTraineeV1_(trainee);
  if (k.candidates > 1) {
    // Round 8b: the release clears only the row its two keys were read from
    // (releaseTraineeUnlockedV1_ refuses any other), so say which row that is.
    out.warnings.push('Note: ' + dualReleaseDupNoteV1_(k) + '. ' + (k.unresolved
      ? 'None of them, or more than one, is active by PROGRAM STATUS, so no authorisation can count and the ' +
        'release is refused until only the current trainee\'s row is active'
      : (k.rec.row === trainee.row
        ? 'Row ' + k.rec.row + ', the one active row, is the trainee: the two keys are read from it, and the ' +
          'release clears that row and no other'
        : 'Row ' + k.rec.row + ' is the one active row, but this screen is showing row ' + trainee.row +
          ', so the release is refused: it clears only the row the two keys are read from') +
        (k.levelInDoubt ? '; the rows disagree on LEVEL, so it is treated as ' + DUAL_RELEASE_LEVELS_V1.join(' or ') : '')));
  }
  if (out.dualAuth.medicalNotOnRecord) {
    out.warnings.push('The ' + DUAL_RELEASE_MD_PHRASE_V1 + ' (' + PERSON_REGISTRY_TAB_V1 + '), so it is not a ' +
      'release key. The Medical Director on record must file the ' + DUAL_RELEASE_ITEM_V1 + ', or ' +
      PERSON_REGISTRY_TAB_V1 + ' must be corrected');
  }

  var skills = [];
  try { skills = skillsForV1_(trainee.norm); } catch (e) { skills = []; }
  out.total = skills.length;
  // The release gate counts what the tracker counts: exactly SIGNED OFF
  // (signedExact). A row that reads 'Signed off' in another case is shown as
  // signed off elsewhere (U1-b) but does not clear a trainee for the truck.
  out.signed = skills.filter(function (s) { return s.signedExact; }).length;

  if (!skills.length) {
    out.gaps.push('No skills on the matrix yet. Log skills and rebuild before clearing.');
  } else {
    var openSkills = skills.filter(function (s) { return !s.signedExact; });
    openSkills.slice(0, 6).forEach(function (s) {
      out.gaps.push(s.skill + (s.signed
        ? ' — reads "' + (signoffMatchNormV1_(s.readiness) === 'signed off' ? s.readiness : s.signoff) +
          '", not SIGNED OFF as the tracker writes it'
        : (s.readiness ? ' — ' + s.readiness : ' — not signed off')));
    });
    if (openSkills.length > 6) {
      out.gaps.push('…and ' + (openSkills.length - 6) + ' more skills still open');
    }
  }

  try {
    var waiting = openQueueV1_().filter(function (q) {
      return q.norm === trainee.norm && !q.decision;
    });
    if (waiting.length) {
      out.gaps.push(waiting.length + ' skill sign-off' +
        (waiting.length === 1 ? '' : 's') + ' still waiting on Division');
    }
  } catch (e2) {}

  out.canClear = out.gaps.length === 0;
  return out;
}

/** Imperative next-move cards — replace "flags" language for humans. */
function nextMovesForTraineeV1_(t, heat, waiting, coaching, freshness) {
  var moves = [];
  (coaching || []).forEach(function (c) {
    if (c.acknowledged) return;
    moves.push({
      kind: 'coaching', urgency: 'soon', title: 'Acknowledge coaching from ' + (c.from || 'your FTO'),
      blurb: String(c.text || '').slice(0, 120), action: 'ack', row: c.row
    });
  });
  var reflectAgo = '';
  (freshness || []).forEach(function (f) {
    if (/reflect/i.test(f.title || '')) reflectAgo = f.ago;
  });
  if (reflectAgo === 'never' || /days ago/.test(reflectAgo)) {
    var n = parseInt(reflectAgo, 10);
    if (reflectAgo === 'never' || (n && n >= 7)) {
      moves.push({
        kind: 'reflect', urgency: 'soon',
        title: 'File your reflection',
        blurb: reflectAgo === 'never' ? 'None on file yet. Two minutes.' :
               'Last one was ' + reflectAgo + '.',
        action: 'reflect'
      });
    }
  }
  if (heat.days < 0) {
    moves.push({
      kind: 'eval', urgency: 'due',
      title: 'No evaluation on file yet',
      blurb: 'Your FTO files one after a shift together.',
      action: 'wait'
    });
  } else if (heat.days > 14) {
    moves.push({
      kind: 'eval', urgency: 'soon',
      title: heat.days + ' days since an evaluation',
      blurb: 'Ask your FTO to schedule one.',
      action: 'wait'
    });
  }
  (waiting || []).forEach(function (q) {
    moves.push({
      kind: 'queue', urgency: 'ok',
      title: q.skill + ' is with Training Division',
      // daysAgoTextV1_, not the Date itself: a raw Date printed as
      // "Sun Aug 16 2026 20:00:00 GMT-0400 (Eastern Daylight Time)" (C's D5).
      blurb: (q.since instanceof Date && !isNaN(q.since.getTime())
        ? 'Ready ' + daysAgoTextV1_(q.since) + '. ' : '') + 'Nothing for you to do.',
      action: 'wait'
    });
  });
  return moves.slice(0, 6);
}

function nextMoveFromFindingV1_(why, name) {
  var w = String(why || '');
  if (!w) return null;
  var title = w, blurb = 'Open their chart and decide the next honest move.', urgency = 'soon';
  if (/never evaluated/i.test(w)) {
    title = 'Get an evaluation on the board'; blurb = name + ' has never been evaluated.'; urgency = 'due';
  } else if (/days since/i.test(w)) {
    title = 'Schedule an evaluation'; blurb = capFindingV1_(w) + '.'; urgency = 'soon';
  } else if (/no training officer|no one on the roster|has left|sentence, not a name/i.test(w)) {
    title = 'Fix the training officer assignment'; blurb = capFindingV1_(w) + '.'; urgency = 'due';
  } else if (/not responding|remediation|concern/i.test(w)) {
    title = 'Address status: ' + w; blurb = 'This stays visible until the status changes.'; urgency = 'due';
  } else if (/missing|incomplete/i.test(w)) {
    title = 'Finish the trainee record'; blurb = capFindingV1_(w) + '.'; urgency = 'soon';
  }
  return { kind: 'finding', urgency: urgency, title: title, blurb: blurb, finding: w };
}
function capFindingV1_(s) {
  s = String(s || '');
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function openQueueV1_() {
  var t = readTabAllV1_(PORTAL.TAB.QUEUE);
  if (!t.ok) return [];
  var out = [];
  t.rows.forEach(function (r, i) {
    if (String(r[t.col['RECORD STATUS']] || '').trim() !== 'OPEN') return;
    var since = asDateV1_(r[t.col['READY DATE']]);
    var evidence = String(r[t.col['EVIDENCE SUMMARY']] || '').trim();
    var bars = parseEvidenceBarsV1_(evidence);
    var recommend = String(r[t.col['FTO RECOMMENDATION']] || r[t.col['RECOMMENDATION']] ||
                           r[t.col['FTO NOTES']] || '').trim();
    out.push({
      row: realRowV1_(t, i),
      from: rowSourceV1_(t, i),
      trainee: String(r[t.col['TRAINEE']] || '').trim(),
      norm: normNameV1_(r[t.col['TRAINEE']]),
      skill: String(r[t.col['SKILL']] || '').trim(),
      skillId: String(r[t.col['SKILL ID']] || '').trim(),
      evidence: evidence,
      bars: bars,
      recommend: recommend,
      since: since,
      hours: hoursSinceV1_(since),
      requestId: String(r[t.col['REQUEST ID']] || '').trim(),
      decision: String(r[t.col['DECISION']] || '').trim(),
      decidedBy: String(r[t.col['DECIDED BY']] || '').trim()
    });
  });
  return out;
}

/* The evaluation tab, read by its headers.
 *
 *  This used to be r[2] for the trainee and r[0] for the date. Both happen to
 *  be right on today's live tab - and that is the whole problem with a
 *  positional read: it is right until somebody adds a question to the form,
 *  and then it is silently wrong on every screen at once, with every trainee
 *  reading "never evaluated" and nothing anywhere saying why.
 *
 *  Shift Date first, then the form's own timestamp. An officer who files three
 *  days late did not evaluate anybody today, and the Division screen counts
 *  days from this. */
var EVAL_TRAINEE_HEADERS_V1 = ['TRAINEE', 'TRAINEE NAME', 'NAME'];
var EVAL_DATE_HEADERS_V1    = ['SHIFT DATE', 'DATE', 'TIMESTAMP'];

/** What is wrong with the evaluation tab, in a sentence, or ''. */
function evalHeaderProblemV1_() {
  var t = readTabAllV1_(PORTAL.TAB.EVAL);
  if (!t.ok) return PORTAL.TAB.EVAL + ' is not in this spreadsheet.';
  var missing = [];
  if (headerIndexV1_(t, EVAL_TRAINEE_HEADERS_V1) < 0) missing.push('one naming the trainee');
  if (headerIndexV1_(t, EVAL_DATE_HEADERS_V1) < 0) missing.push('one holding the date');
  return missing.length
    ? PORTAL.TAB.EVAL + ' is missing ' + missing.join(' and ') + ', so nothing on ' +
      'these screens can say when anybody was last evaluated. Nothing is being guessed at.'
    : '';
}

function lastEvalForV1_(norm) {
  var t = readTabAllV1_(PORTAL.TAB.EVAL);
  if (!t.ok || !norm) return null;
  var iWho = headerIndexV1_(t, EVAL_TRAINEE_HEADERS_V1);
  var iWhen = headerIndexV1_(t, EVAL_DATE_HEADERS_V1);
  if (iWho < 0 || iWhen < 0) return null;
  var latest = null;
  t.rows.forEach(function (r) {
    if (normNameV1_(r[iWho]) !== norm) return;
    var d = asDateV1_(r[iWhen]);
    if (d && (!latest || d > latest)) latest = d;
  });
  return latest;
}

function coachingForV1_(norm) {
  var t = readTabAllV1_(PORTAL.TAB.COACHING);
  if (!t.ok || !norm) return [];
  var out = [];
  t.rows.forEach(function (r, i) {
    if (normNameV1_(r[t.col['TRAINEE']]) !== norm) return;
    out.push({
      row: realRowV1_(t, i),
      book: rowSourceV1_(t, i),
      when: asDateV1_(r[t.col['DATE']]),
      from: String(r[t.col['FROM']] || '').trim(),
      text: String(r[t.col['NOTE']] || '').trim(),
      acknowledged: String(r[t.col['ACKNOWLEDGED']] || '').trim() === 'YES'
    });
  });
  return out;
}

/* ---------------- role payloads ---------------- */

function traineePayloadV1_(viewer) {
  // Rule K1: the one active row of the name; with none, the first row as before.
  var k = traineeK1V1_(viewer.traineeName);
  if (k.ambiguous) {
    return { product: PORTAL.PRODUCT, name: k.rows[0].name, ambiguous: true, notice: K1_NOTICE_V1,
             warnings: [], forms: [] };
  }
  var me = k.rec || k.rows[0];
  if (!me) return { error: 'No training record found for ' + viewer.email + '.' };
  var skills = skillsForV1_(me.norm);
  var signed = skills.filter(function (s) { return s.signed; }).length;
  var waiting = openQueueV1_().filter(function (q) { return q.norm === me.norm; });
  var coaching = coachingForV1_(me.norm);
  var heat = evalHeatForV1_(me.norm);
  var freshness = safeFormsV1_(function () { return freshnessForV1_(me.name); });
  var day = dayInPhaseV1_(me);
  var unacked = coaching.filter(function (c) { return !c.acknowledged; });
  return {
    product: PORTAL.PRODUCT,
    name: me.name, level: me.level, levelKey: me.levelKey, phase: me.phase,
    fto: me.fto, phaseStart: me.phaseStart ? me.phaseStart.toDateString() : '',
    dayInPhase: day,
    lastEval: heat.lastEval,
    evalCount: heat.count,
    evalAvg: heat.avg,
    signed: signed, applicable: skills.length,
    percent: skills.length ? Math.round(signed / skills.length * 100) : 0,
    waiting: waiting.map(function (q) { return { skill: q.skill, since: daysAgoTextV1_(q.since) }; }),
    coaching: unacked.map(function (c) { return { row: c.row, from: c.from, text: c.text,
                                   book: c.book || '',
                                   when: c.when ? c.when.toDateString() : '' }; }),
    nextMoves: nextMovesForTraineeV1_(me, heat, waiting, coaching, freshness),
    skills: skills.slice(0, 40),
    forms: safeFormsV1_(function () {
      return generalFormsForV1_(PORTAL.ROLE.TRAINEE, { trainee: me.name });
    }),
    freshness: freshness
  };
}

function ftoPayloadV1_(viewer) {
  var mine = traineesV1_().filter(function (t) {
    return !t.closed && sameNameV1_(t.fto, viewer.name); });
  // Rule K1: a name on more than one active row is one notice, nothing of either row.
  var noticed = Object.create(null);   // no prototype (P11)
  // Forms + freshness open FormApp / every source tab — load on openTrainee via personDetailV1.
  return {
    product: PORTAL.PRODUCT,
    name: viewer.name,
    trainees: mine.map(function (t) {
      if (traineeK1V1_(t.name).ambiguous) {
        if (noticed[t.norm]) return null;
        noticed[t.norm] = true;
        return { name: t.name, ambiguous: true, notice: K1_NOTICE_V1, urgency: '' };
      }
      var heat = evalHeatForV1_(t.norm);
      var waiting = openQueueV1_().filter(function (q) { return q.norm === t.norm && !q.decision; });
      var urgency = '';
      if (!t.setupComplete) urgency = 'soon';
      else if (heat.days < 0 || heat.days > 7) urgency = 'due';
      else if (heat.days > 4) urgency = 'soon';
      return {
        name: t.name, level: t.level, levelKey: t.levelKey, phase: t.phase,
        dayInPhase: dayInPhaseV1_(t),
        lastEval: heat.lastEval,
        evalCount: heat.count,
        evalAvg: heat.avg,
        daysSinceEval: heat.days,
        waitingCount: waiting.length,
        urgency: urgency,
        setupComplete: t.setupComplete,
        forms: null,
        freshness: null,
        detailLoaded: false
      };
    }).filter(Boolean),
    forms: safeFormsV1_(function () {
      return generalFormsForV1_(PORTAL.ROLE.FTO, { fto: viewer.name });
    }),
    // U4-d: whether form links are live, so the "File tonight" card promises
    // pre-filled forms only when they are (otherwise it opens their sheet).
    formLinks: safeBoolV1_(function () { return formLinksLiveV1_(); })
  };
}

/** Why a trainee's ASSIGNED FTO does not reach anybody, or '' if it does.
 *
 *  This is the difference between a system that loses people and one that
 *  does not. An officer's list is built by matching their name, so anything
 *  in that cell which is not an active officer's name means the trainee is on
 *  no list at all - and nothing looks wrong, because the cell is filled in.
 *
 *  Every one of these has actually happened here: a blank cell, a name that
 *  changed on the roster and not on the trainee, an officer who resigned, and
 *  the dropdown's own help text pasted in as a whole sentence. */
function ftoProblemV1_(t) {
  var v = String(t.fto == null ? '' : t.fto).trim();
  if (!normNameV1_(v)) return 'no training officer is named';
  if (!looksLikeANameV1_(v)) return 'that cell holds a sentence, not a name';
  var n = normNameV1_(v);
  var hit = null;
  rosterPeopleV1_(true).forEach(function (p) { if (p.norm === n) hit = p; });
  if (!hit) return 'no one on the roster is called that';
  if (!hit.active) return hit.name + ' has left';
  return '';
}

/** Every active trainee who is on nobody's list, and why. */
function strandedTraineesV1_() {
  return traineesV1_().filter(function (t) { return !t.closed; })
    .map(function (t) { return { t: t, why: ftoProblemV1_(t) }; })
    .filter(function (x) { return !!x.why; })
    .map(function (x) {
      return { name: x.t.name, level: x.t.level, phase: x.t.phase,
               fto: String(x.t.fto || ''), why: x.why,
               lastEval: daysAgoTextV1_(lastEvalForV1_(x.t.norm)) };
    });
}

function divisionPayloadV1_() {
  var all = traineesV1_();
  var active = all.filter(function (t) { return !t.closed; });
  var queueAll = openQueueV1_();
  var open = queueAll.filter(function (q) { return !q.decision; });
  // Oldest OPEN first — the desk works the backlog, not sheet order.
  open.sort(function (a, b) {
    var ha = (a.hours < 0 ? 0 : a.hours);
    var hb = (b.hours < 0 ? 0 : b.hours);
    return hb - ha;
  });
  var staged = queueAll.filter(function (q) { return !!q.decision; });

  // A trainee whose officer does not resolve is not "set up", whatever else
  // is filled in. Counting them as complete is how they went missing.
  var stranded = safeFormsV1_(function () { return strandedTraineesV1_(); }) || [];
  var strandedBy = Object.create(null);   // no prototype (P11): a name such as 'constructor' is an ordinary key
  stranded.forEach(function (s) { strandedBy[normNameV1_(s.name)] = true; });
  var incomplete = active.filter(function (t) {
    return !t.setupComplete || strandedBy[t.norm]; });

  // Read the acknowledgment log once, not once per person.
  var acks = safeFormsV1_(function () { return ackRowsV1_(); }) || [];

  var seen = Object.create(null), dupes = [];   // no prototype (P11): a name such as 'constructor' is an ordinary key
  var seenTwice = Object.create(null);
  active.forEach(function (t) {
    if (seen[t.norm]) { dupes.push(t.name); seenTwice[t.norm] = true; } else seen[t.norm] = true;
  });

  // Rule S: the shift each person is on, and who has none recorded.
  var rosterShift = rosterShiftByNameV1_();
  var archive = archivedTraineesV1_(all);
  // JI15 (check 7): open urgent concerns for a name on no trainee master. A
  // failure to list them is said on the desk, not allowed to take it down.
  var noMasterUrgent;
  try { noMasterUrgent = urgentOnNoMasterV1_(all, archive.list, archive.note); }
  catch (eUn) {
    noMasterUrgent = { read: false, list: [], total: 0,
                       why: 'The open urgent concerns could not be checked against the trainee masters: ' +
                            ((eUn && eUn.message) || String(eUn)) };
  }

  // PR3 (check 7): the open 12 DECISION QUEUE items. A failure to list them
  // is said on the desk, not allowed to take the desk down with it.
  var dd;
  try { dd = divisionDecisionsV1_(); }
  catch (eDq) {
    dd = { read: false, decisions: [], unnamed: 0, total: 0,
           warnings: ['The open items on ' + PORTAL.TAB.DECISION_QUEUE + ' could not be listed: ' +
                      ((eDq && eDq.message) || String(eDq))] };
  }

  // Home load stays sheet-only. FormApp, form-response scans, freshness, and
  // per-trainee skills used to run here for every active person — that is why
  // Division felt frozen on open. Inbox + person sheet load those on demand.
  var releaseReady = [];
  var people = active.map(function (t) {
    var last = lastEvalForV1_(t.norm);
    var days = last ? Math.floor((new Date() - last) / 86400000) : -1;
    var why = '';
    if (ftoProblemV1_(t)) why = ftoProblemV1_(t);
    else if (/not responding|remediation|concern/i.test(t.status)) why = t.status;
    else if (days < 0) why = 'never evaluated';
    else if (days > 14) why = days + ' days since an evaluation';
    else if (!t.setupComplete) why = 'record incomplete';
    var ack = why ? liveAckForV1_(t.norm, why, acks) : null;
    var move = why ? nextMoveFromFindingV1_(why, t.name) : null;
    var next = nextPhaseV1_(t.phase);
    var phase4 = phaseIndexV1_(t.phase) === 3;
    // Clearance only when Phase 4 — skips skills matrix for everyone earlier.
    var clear = phase4 ? clearanceAssessmentV1_(t)
                       : { phase4: false, canClear: false, signed: 0, total: 0, gaps: [],
                           warnings: [], dualAuth: { required: false, division: false,
                           medical: false, complete: false, why: '' } };
    if (clear.canClear) {
      releaseReady.push({ name: t.name, level: t.level, signed: clear.signed, total: clear.total,
                          warnings: clear.warnings, dualAuth: clear.dualAuth });
    }
    var shiftNow = traineeShiftV1_(t, rosterShift);
    // Rule K1: a name on more than one active row is shown, under the caution.
    // Each entry is one row: its master row goes with it, so the record the
    // sheet loads is that row's (PR6, review RV3BI-L1).
    var k1 = seenTwice[t.norm] ? traineeK1V1_(t.name) : null;
    var caution = k1 ? k1CautionV1_(k1) : '';
    var entry = { name: t.name, level: t.level, levelKey: t.levelKey, phase: t.phase,
             ambiguous: !!caution, caution: caution,
             fto: t.fto || '', shift: shiftNow.shift, shiftSource: shiftNow.source,
             dayInPhase: dayInPhaseV1_(t),
             nextPhase: next,
             canAdvance: !!next,
             releaseReady: !!clear.canClear,
             phase4: phase4,
             clearance: clear,
             days: days, status: t.status || '', needs: why, ack: ack,
             nextMove: move,
             // Filled by personDetailV1 when the record opens.
             skills: null, forms: null, freshness: null, detailLoaded: false };
    if (caution) {
      entry.masterRow = masterRowKeyV1_(t);
      entry.masterFrom = t.from || '';
      entry.rowNote = k1RowNoteV1_(k1, t);
    }
    return entry;
  });

  return {
    activeCount: active.length,
    closedCount: all.length - active.length,
    queue: (function (gateMemo) { return open.slice(0, 25).map(function (q) {
      var hours = q.hours;
      var clock = 72;
      if (hours < 0) hours = 0;
      var left = Math.max(0, clock - hours);
      // What the approval gate reads for this skill (rule G): the page offers
      // a plain Approve only when gateReady, and an override otherwise.
      var gate = portalGateStateV1_(q.trainee, q.skill, q.skillId, gateMemo);
      return {
        trainee: q.trainee, skill: q.skill, skillId: q.skillId || '', evidence: q.evidence,
        bars: q.bars, recommend: q.recommend || '',
        since: daysAgoTextV1_(q.since), hours: hours, hoursLeft: left,
        clockPct: Math.max(0, Math.min(100, Math.round((left / clock) * 100))),
        readiness: gate.readiness, signoff: gate.signoff, matrixRow: gate.matrixRow,
        gateReady: gate.gateReady,
        // Signed off for the gate (P6d), so the card can say so (P6c).
        gateSigned: gate.gateSigned, gateSignedWhy: gate.gateSignedWhy,
        requestId: q.requestId, row: q.row, from: q.from
      };
    }); })(Object.create(null)),
    queueCount: open.length,
    staged: staged.map(function (q) {
      return { trainee: q.trainee, skill: q.skill, decision: q.decision,
               by: q.decidedBy, since: daysAgoTextV1_(q.since) };
    }),
    canAssignFto: mayWriteV1_(),
    warnings: [evalHeaderProblemV1_()].concat(dd.warnings).filter(function (w) { return !!w; }),
    decisions: dd.decisions.slice(0, 25),
    decisionsTotal: dd.total,
    decisionsOwnTotal: dd.own || 0,
    decisionsMedicalTotal: dd.medical || 0,
    decisionsUnnamed: dd.unnamed,
    decisionsRead: dd.read,
    // Joint review UI-PR3-1: why it could not be read, for the Decide tab's headline.
    decisionsWhy: dd.read ? '' : (dd.warnings[0] || ''),
    incomplete: incomplete.map(function (t) {
      var missing = [];
      if (!t.level) missing.push('level');
      if (!t.phase) missing.push('phase');
      if (!t.started) missing.push('start date');
      var f = ftoProblemV1_(t);
      if (f) missing.push(f);
      return { name: t.name, missing: missing.join(', ') };
    }),
    stranded: stranded,
    duplicates: dupes,
    releaseReady: releaseReady,
    people: people,
    noShift: noShiftTraineesV1_(active, rosterShift),
    // 17 TRAINEE ARCHIVE, read only; each entry opens the record view (check 3).
    archived: archive.list,
    archivedNote: archive.note,
    // JI15: read only, on the Decide tab (divUrgentNoMasterHtml_).
    urgentNoMaster: noMasterUrgent,
    // Inbox extras — filled by divisionInboxV1 after first paint.
    forms: [],
    retiredForms: [],
    duplicateSubs: [],
    formWaiting: { waiting: 0, skillsWaiting: 0, total: 0, list: [], pending: true },
    inboxLoaded: false,
    officers: (function () {
      try {
        return rosterActivePeopleV1_().map(function (p) {
          return { name: p.name, email: p.email || '' };
        }).sort(function (a, b) {
          return String(a.name).localeCompare(String(b.name));
        });
      } catch (e) { return []; }
    })(),
    canAddTrainee: mayWriteV1_(),
    canAddFto: mayWriteV1_(),
    closedPeople: all.filter(function (t) { return t.closed; }).map(function (t) {
      return { name: t.name, level: t.level, levelKey: t.levelKey,
               status: t.status || 'Closed', fto: t.fto || '', phase: t.phase || '' };
    }),
    formLinks: safeBoolV1_(function () { return formLinksLiveV1_(); }),
    mode: modeV1_(),
    product: PORTAL.PRODUCT,
    portalUrl: portalPublicUrlV1_()
  };
}

/* ---------------- archived trainees (acceptance check 3) ---------------- */
/* Three people archived off 01 TRAINEE MASTER had records no portal list
   reached. The Training Division gets 17 TRAINEE ARCHIVE as a read-only list;
   each entry opens the existing record view (recordV1), which the Division may
   open for anyone and which writes nothing to the record. Division only. */
var PORTAL_ARCHIVE_TAB_V1 = '17 TRAINEE ARCHIVE';

/** { list, note }: one entry per archived person (newest archive row first),
 *  { name, level, finalStatus, phaseAtExit, archived, entries, onMaster }.
 *  The NOTES free text is not sent. */
function archivedTraineesV1_(masterRows) {
  var out = { list: [], note: '' };
  var t = readTabAllV1_(PORTAL_ARCHIVE_TAB_V1);
  if (!t.ok) {
    out.note = PORTAL_ARCHIVE_TAB_V1 + ' is not in this spreadsheet, so no archived trainee can be listed.';
    return out;
  }
  var iName = headerIndexV1_(t, ['TRAINEE', 'TRAINEE NAME', 'NAME']);
  if (iName < 0) {
    out.note = PORTAL_ARCHIVE_TAB_V1 + ' has no TRAINEE column, so its rows cannot be listed by name.';
    return out;
  }
  var iWhen = headerIndexV1_(t, ['DATE ARCHIVED', 'ARCHIVED', 'DATE']);
  var iLevel = headerIndexV1_(t, ['LEVEL', 'CERT LEVEL']);
  var iFinal = headerIndexV1_(t, ['FINAL STATUS', 'STATUS']);
  var iPhase = headerIndexV1_(t, ['PHASE AT EXIT', 'PHASE']);
  var onMaster = Object.create(null);   // no prototype (P11): a name such as 'constructor' is an ordinary key
  (masterRows || []).forEach(function (m) { onMaster[m.norm] = true; });
  var by = Object.create(null), order = [];
  t.rows.forEach(function (r) {
    var name = atV1_(r, iName);
    var norm = normNameV1_(name);
    if (!norm) return;
    var when = iWhen < 0 ? null : asDateV1_(r[iWhen]);
    var at = when ? when.getTime() : 0;
    var e = by[norm];
    if (!e) { e = by[norm] = { entries: 0, at: -1 }; order.push(norm); }
    e.entries++;
    if (at >= e.at) {
      e.at = at;
      e.row = { name: name, level: atV1_(r, iLevel), finalStatus: atV1_(r, iFinal),
                phaseAtExit: atV1_(r, iPhase), archived: when ? when.toDateString() : '' };
    }
  });
  out.list = order.map(function (n) {
    var e = by[n];
    return { name: e.row.name, level: e.row.level, finalStatus: e.row.finalStatus,
             phaseAtExit: e.row.phaseAtExit, archived: e.row.archived, entries: e.entries,
             onMaster: !!onMaster[n], at: e.at };
  }).sort(function (a, b) { return b.at - a.at; })
    .map(function (x) { delete x.at; return x; });
  return out;
}

/**
 * Heavy Inbox pieces — form waiting, Settle duplicates, file-something links.
 * Called after Division home paints so the desk is usable first.
 */
function divisionInboxV1() {
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (!viewer.ok || viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error(viewer.why || 'Only the Training Division may open the inbox.');
  }
  var settleWarn = '';
  var duplicateSubs = [];
  try {
    duplicateSubs = duplicateSubmissionsV1_() || [];
  } catch (eDup) {
    settleWarn = 'Settle list could not be built — ' + String((eDup && eDup.message) || eDup) +
      '. The rest of the desk is still live.';
    duplicateSubs = [];
  }
  var formWaiting = { waiting: 0, skillsWaiting: 0, total: 0, list: [] };
  try {
    var w = waitingFormResponsesV1_();
    formWaiting = {
      waiting: w.waiting,
      skillsWaiting: w.skillsWaiting,
      total: w.total,
      list: (w.waitingList || []).slice(0, 25),
      // JI6: Trainee Handover Card responses, counts only - never waiting.
      handover: w.handover ? { responses: w.handover.responses, logged: w.handover.logged,
                               unlogged: w.handover.unlogged, accessLog: w.handover.accessLog } : null
    };
  } catch (eW) {}
  return {
    inboxLoaded: true,
    settleWarn: settleWarn,
    duplicateSubs: duplicateSubs,
    formWaiting: formWaiting,
    forms: safeFormsV1_(function () {
      return generalFormsForV1_(PORTAL.ROLE.DIVISION, {});
    }) || [],
    retiredForms: safeFormsV1_(function () { return retiredFormsV1_(); }) || []
  };
}

/**
 * Skills / forms / freshness for one trainee — loaded when Division opens
 * their record, not when the desk first paints.
 *
 * PR6 (review RV3BI-L1). For a name on more than one active row the desk
 * lists one entry per row, and the page sends the entry's master row
 * (masterRow, and masterFrom for a row in another book). Clearance, Phase 4,
 * release readiness and the level's forms are read from THAT row, and the
 * answer says which (row, from, rowNote). They used to come from the first
 * active row whichever entry was open, so one sheet mixed two enrolments.
 * No row sent (an older page): the first active row, named the same way.
 * A row sent that is no longer one of the name's active rows: refused, so
 * the sheet says so and offers Try again instead of another row's state.
 */
function personDetailV1(traineeName, masterRow, masterFrom) {
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (!viewer.ok) throw new Error(viewer.why || 'This account is not recognised.');
  if (viewer.role !== PORTAL.ROLE.DIVISION && viewer.role !== PORTAL.ROLE.FTO) {
    throw new Error('Only Division or an FTO may open that detail.');
  }
  var who = String(traineeName || '').trim();
  var want = normNameV1_(who);
  if (!want) throw new Error('No name was given.');
  // Rule K1 (I1, I2): the one active row of the name; with none, the last row
  // as before. An FTO reaches the record only through that row.
  var k = traineeK1V1_(who);
  var picked = null;
  if (k.ambiguous && masterRow !== undefined && masterRow !== null && masterRow !== '') {
    var pickRow = Number(masterRow), pickFrom = String(masterFrom == null ? '' : masterFrom);
    k.active.forEach(function (t) {
      if (!picked && masterRowKeyV1_(t) === pickRow && String(t.from || '') === pickFrom) picked = t;
    });
    if (!picked && viewer.role === PORTAL.ROLE.DIVISION) {
      throw new Error('Row ' + pickRow + (pickFrom ? ' (in ' + pickFrom + ')' : '') + ' of ' + PORTAL.TAB.MASTER +
        ' is no longer one of the active rows named "' + who + '". Reload to see the master as it is now.');
    }
  }
  var rec = k.rec || (k.ambiguous ? (picked || k.active[0]) : k.rows[k.rows.length - 1]) || null;
  if (!rec) throw new Error('No trainee named "' + who + '" on the master.');
  var mineVia = k.ambiguous ? k.active : [rec];
  if (viewer.role === PORTAL.ROLE.FTO && !mineVia.some(function (t) { return sameNameV1_(t.fto, viewer.name); })) {
    throw new Error('That trainee is not assigned to you.');
  }
  if (k.ambiguous && viewer.role !== PORTAL.ROLE.DIVISION) {
    return { name: rec.name, ambiguous: true, notice: K1_NOTICE_V1, skills: [], forms: [], freshness: [],
             warnings: otherBookWarningsV1_(), detailLoaded: true };
  }
  var clear = clearanceAssessmentV1_(rec);
  var out = {
    name: rec.name,
    ambiguous: k.ambiguous, caution: k1CautionV1_(k),
    skills: safeFormsV1_(function () { return skillsForV1_(rec.norm); }) || [],
    skillsUnread: skillsUnreadV1_(),          // UI-PRE-1: 'Not read', not an empty list
    forms: safeFormsV1_(function () {
      if (viewer.role === PORTAL.ROLE.FTO) {
        return traineeFormsForV1_(PORTAL.ROLE.FTO, rec,
          { fto: viewer.name, trainee: rec.name });
      }
      return traineeFormsForV1_(PORTAL.ROLE.DIVISION, rec, { trainee: rec.name });
    }) || [],
    freshness: safeFormsV1_(function () { return freshnessForV1_(rec.name); }) || [],
    clearance: clear,
    releaseReady: !!clear.canClear,
    phase4: !!clear.phase4,
    // A listed other spreadsheet left out of this sheet is said on it (no file id).
    warnings: otherBookWarningsV1_(),
    detailLoaded: true
  };
  if (k.ambiguous) {
    out.row = masterRowKeyV1_(rec);
    out.from = rec.from || '';
    out.rowNote = k1RowNoteV1_(k, rec);
  }
  return out;
}

/* ---------------- shared rule S: a trainee's shift (D10) ---------------- */
/* The supervisor screen read a SHIFT column on 01 TRAINEE MASTER, and the
   production master has none (the shift lives on 22 FTO ROSTER), so every
   shift-mapped supervisor saw an empty shift and "Nobody on shift". */

/** The roster SHIFT of each officer, by normalised name. An officer whose
 *  roster rows disagree, or give no shift, maps to '' (unknown): not guessed. */
function rosterShiftByNameV1_() {
  var seen = Object.create(null);   // no prototype (P11): a name such as 'constructor' is an ordinary key
  rosterPeopleV1_(true).forEach(function (p) {
    if (!p.norm) return;
    var e = seen[p.norm] || (seen[p.norm] = Object.create(null));
    var sh = String(p.shift || '').trim();
    if (normNameV1_(sh)) e[normNameV1_(sh)] = sh;   // invisible characters only: no shift
  });
  var out = Object.create(null);
  Object.keys(seen).forEach(function (n) {
    var ks = Object.keys(seen[n]);
    out[n] = ks.length === 1 ? seen[n][ks[0]] : '';
  });
  return out;
}

/** Rule S: 01 TRAINEE MASTER SHIFT when that column exists and is filled;
 *  otherwise the SHIFT of the trainee's assigned FTO on 22 FTO ROSTER
 *  (matched with normNameV1_); otherwise unknown. { shift, source } with
 *  source 'master' | 'roster' | ''. */
function traineeShiftV1_(t, rosterShift) {
  var own = String((t && t.shift) || '').trim();
  if (normNameV1_(own)) return { shift: own, source: 'master' };   // blank after Normalise: not recorded
  var f = normNameV1_(t && t.fto);
  var r = f && rosterShift && rosterShift[f] ? rosterShift[f] : '';
  return r ? { shift: r, source: 'roster' } : { shift: '', source: '' };
}

/** Active trainees whose shift is unknown under rule S, for the Training
 *  Division: named, as 'shift not recorded'. */
function noShiftTraineesV1_(active, rosterShift) {
  return active.filter(function (t) { return !traineeShiftV1_(t, rosterShift).shift; })
    .map(function (t) {
      return { name: t.name, level: t.level, fto: String(t.fto || ''), why: 'shift not recorded' };
    });
}

function supervisorPayloadV1_(viewer) {
  var shift = normNameV1_(viewer.shift);
  var rosterShift = rosterShiftByNameV1_();
  var active = traineesV1_().filter(function (t) { return !t.closed; });
  // Never a silent 0 (rule S): trainees whose shift is not recorded are not on
  // any shift's list, so the screen says how many there are. A count only -
  // supervisors open no records (R3), and the names go to the Division.
  // A supervisor whose PORTAL_SUPERVISORS shift reads as nothing (spaces or
  // invisible characters) sees nobody: that used to be "All shifts", every
  // active trainee by name, which nothing documents. Fail closed, and say why.
  var noShift = 0;
  // Rule K1: a name on more than one active row is one notice on each shift
  // any of its rows is on, and counted shiftless only when none of them has a
  // shift; nothing of either row is shown.
  var k1Rows = Object.create(null);   // no prototype (P11)
  active.forEach(function (t) { (k1Rows[t.norm] = k1Rows[t.norm] || []).push(t); });
  var k1Done = Object.create(null);
  var mine = active.filter(function (t) {
    if (k1Rows[t.norm].length > 1) {
      if (k1Done[t.norm]) return false;
      k1Done[t.norm] = true;
      var shifts = k1Rows[t.norm].map(function (x) { return traineeShiftV1_(x, rosterShift).shift; })
        .filter(function (x) { return !!x; });
      if (!shifts.length) { noShift++; return false; }
      return !!shift && shifts.some(function (x) { return normNameV1_(x) === shift; });
    }
    var sh = traineeShiftV1_(t, rosterShift).shift;
    if (!sh) { noShift++; return false; }
    return !!shift && normNameV1_(sh) === shift;
  });
  var trainees = mine.map(function (t) {
    if (k1Rows[t.norm].length > 1) {
      return { name: t.name, ambiguous: true, notice: K1_NOTICE_V1, urgency: '', why: '' };
    }
    var heat = evalHeatForV1_(t.norm);
    var why = '';
    var urgency = '';
    if (heat.days < 0) { why = 'never evaluated'; urgency = 'due'; }
    else if (heat.days > 14) { why = heat.days + 'd silent'; urgency = 'due'; }
    else if (heat.days > 7) { why = heat.days + 'd since eval'; urgency = 'soon'; }
    var ftoWhy = ftoProblemV1_(t);
    if (ftoWhy) { why = ftoWhy; urgency = 'due'; }
    return {
      name: t.name, level: t.level, levelKey: t.levelKey,
      phase: t.phase, fto: t.fto,
      lastEval: heat.lastEval,
      daysSinceEval: heat.days,
      evalCount: heat.count,
      why: why,
      urgency: urgency,
      nextMove: why ? nextMoveFromFindingV1_(why, t.name) : null
    };
  });
  // People, not findings: one trainee never evaluated AND with no officer was
  // counted twice (C's D11).
  var hot = trainees.filter(function (t) { return t.urgency === 'due' || t.urgency === 'soon'; }).length;
  // Hot first — the strip should put tonight's problems at the start.
  trainees.sort(function (a, b) {
    var rank = { due: 0, soon: 1, '': 2 };
    return (rank[a.urgency] || 2) - (rank[b.urgency] || 2);
  });
  return {
    product: PORTAL.PRODUCT,
    shift: shift ? viewer.shift : 'Shift not set',
    shiftScoped: !!shift,
    shiftUnread: !shift,
    warnings: shift ? [] : ['Your shift setting could not be read: the portal\'s supervisor list (PORTAL_SUPERVISORS) ' +
      'gives your shift as blank, spaces or invisible characters, so no trainees are listed here. Ask the owner of ' +
      'this portal to set it.'],
    noShiftCount: noShift,
    hotCount: hot,
    trainees: trainees,
    forms: safeFormsV1_(function () {
      return generalFormsForV1_(PORTAL.ROLE.SUPERVISOR, { fto: viewer.name });
    })
  };
}

/* ---------------- the medical director ---------------- */
/* This screen was reading the urgent-concern tab by position, and the live
   tab is
     Timestamp | TRAINING OFFICER CONTACTED | Reporter | Role | Trainee |
     Date | Shift | Category | What Happened | Action Taken |
     RESOLUTION (TCO) | DATE CLOSED | STATUS | OWNER
   so column 3 is the REPORTER'S ROLE, not the trainee, and column 4 is the
   trainee's NAME, not the account of what happened. Every case on the
   physician's screen named the wrong thing as the person and printed a name
   where the narrative should be.

   Three more, found with it: the twenty shown were the twenty OLDEST, so
   nothing recent ever appeared; concerns already closed kept appearing, since
   nothing read DATE CLOSED or STATUS; and the key saying which book a row came
   from was declared twice in the same object literal, so it was overwritten
   and lost every time.

   A physician is the last person in this system who should be handed a
   mislabelled record. Every column is resolved once, by name, and a column
   that is not there is said out loud rather than answered with a neighbour. */

var URGENT_TRAINEE_HEADERS_V1  = ['TRAINEE', 'TRAINEE INVOLVED', 'TRAINEE NAME', 'NAME'];
var URGENT_REPORTER_HEADERS_V1 = ['REPORTER', 'REPORTED BY', 'YOUR NAME', 'FTO', 'TRAINING OFFICER'];
var URGENT_WHAT_HEADERS_V1     = ['WHAT HAPPENED', 'DETAIL', 'DETAILS', 'DESCRIPTION', 'NARRATIVE'];
var URGENT_WHEN_HEADERS_V1     = ['DATE', 'SHIFT DATE', 'TIMESTAMP'];
var URGENT_CATEGORY_HEADERS_V1 = ['CATEGORY', 'CONCERN TYPE', 'TYPE'];
var URGENT_STATUS_HEADERS_V1   = ['STATUS', 'RECORD STATUS'];
var URGENT_CLOSED_HEADERS_V1   = ['DATE CLOSED', 'CLOSED'];
var URGENT_RESOLUTION_HEADERS_V1 = ['RESOLUTION (TCO)', 'RESOLUTION'];
var URGENT_MARKED_CLOSED_NOTE_V1 = 'Marked closed, but no resolution is recorded';

/** Rule U Normalise for one cell: trim, U+00A0 is a space, and the stray
 *  U+00C2 and the zero-width characters U+200B, U+200C, U+200D and U+FEFF
 *  are removed. A cell holding only those is blank. */
function urgentCellV1_(v) {
  return String(v == null ? '' : v)
    .replace(/[\u00C2\u200B\u200C\u200D\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .trim();
}

/** Rule U note wording (lead, round 8b; the tracker uses the same list). The
 *  normalised STATUS (Normalise, collapse spaces, lower case) BEGINS WITH one
 *  of these, as a whole word: the listed word is not followed by a letter
 *  (\p{L}) or a digit (\p{N}) in any script, so 'closed\u00E9' and
 *  'resolved\u00DF' do not begin with a listed word (the tracker's
 *  urgentStatusReadsClosedV20_8_; this read only ASCII a-z and 0-9) ... */
var URGENT_CLOSING_START_RE_V1 = /^(closed|resolved|complete|completed|done|case closed|no action)(?![\p{L}\p{N}])/u;
/** ... and holds none of these whole words, nor a word ending in n't (with a
 *  straight or a curly apostrophe). 'cannot', 'noted', 'notified' and
 *  'opening' are not negations. What a WORD is (lead, round 8b, the same in
 *  the tracker): a maximal run of letters (Unicode L), digits (Unicode N) and
 *  apostrophes (' or \u2019). Every other character - space, hyphen,
 *  underscore, slash, brackets, punctuation - separates words, so
 *  'Closed (re-open)', 'closed_not' and 'closed/open' hold a negation, while
 *  "closed'not" is one word and holds none. */
var URGENT_NEGATIONS_V1 = ['not', 'never', 'open', 'opened', 'reopen', 'reopened', 're-opened', 'pending'];
var URGENT_WORD_RE_V1 = /[\p{L}\p{N}'\u2019]+/gu;
/** Does the normalised STATUS hold a negation word (rule U note)? */
function urgentStatusNegatedV1_(st) {
  return (String(st == null ? '' : st).match(URGENT_WORD_RE_V1) || []).some(function (w) {
    return URGENT_NEGATIONS_V1.indexOf(w) >= 0 || /n['\u2019]t$/.test(w);
  });
}

/** STATUS as the note rule reads it: Normalise, collapse spaces, lower case. */
function urgentStatusTextV1_(v) {
  return urgentCellV1_(v).replace(/\s+/g, ' ').toLowerCase();
}

/** Shared rule U (D9; R7 is the documented rule, and the tracker's HOME
 *  totals and dailyChecks sweep use the same one): a row on 04 URGENT
 *  CONCERNS RAW is RESOLVED when its RESOLUTION (TCO) cell is non-blank after
 *  Normalise, and OPEN otherwise, whatever STATUS or DATE CLOSED say. The
 *  portal used to close a concern on DATE CLOSED or a closing STATUS word
 *  alone, so the Medical Director stopped seeing one the tracker was still
 *  escalating, and kept seeing one the TCO had resolved in words only.
 *  { open, note }: note is 'Marked closed, but no resolution is recorded' on
 *  an open row when DATE CLOSED is non-blank after Normalise, or when the
 *  STATUS begins with a closing word and negates nothing (the lists above).
 *  The note is information only: it never changes open or closed. */
function urgentRowStateV1_(r, iRes, iStat, iShut) {
  if (iRes >= 0 && urgentCellV1_(r[iRes]) !== '') return { open: false, note: '' };
  var st = urgentStatusTextV1_(iStat < 0 ? '' : r[iStat]);
  var marked = (iShut >= 0 && urgentCellV1_(r[iShut]) !== '') ||
    (URGENT_CLOSING_START_RE_V1.test(st) && !urgentStatusNegatedV1_(st));
  return { open: true, note: marked ? URGENT_MARKED_CLOSED_NOTE_V1 : '' };
}

function medicalPayloadV1_(viewer) {
  // Every open concern, including one filed with the Trainee field blank: it
  // used to be dropped without a count or a word (C's D8). It is shown, under
  // "(nobody is named on this row)", and marked named:false so the page does
  // not offer a record for nobody.
  var open = openUrgentConcernsV1_(true);
  // Rule K1: a concern about a name on more than one active row carries the caution.
  var k1Memo = Object.create(null);   // no prototype (P11)
  var cautionFor = function (name) {
    var n = normNameV1_(name);
    if (!n) return '';
    if (!(n in k1Memo)) k1Memo[n] = k1CautionV1_(traineeK1V1_(name));
    return k1Memo[n];
  };
  var cases = open.cases.map(function (c) {
    var caution = c.named ? cautionFor(c.trainee) : '';
    return { row: c.row, book: c.book, trainee: c.trainee, named: c.named, from: c.from,
             category: c.category, when: c.when, at: c.at, what: c.what, note: c.note || '',
             ambiguous: !!caution, caution: caution };
  });
  var dq = medicalDecisionsV1_(viewer);
  dq.decisions.forEach(function (d) {
    d.caution = cautionFor(d.trainee);
    d.ambiguous = !!d.caution;
  });
  // Newest first. It showed the oldest twenty, which on a tab that only ever
  // grows means the physician never saw anything that had just happened.
  return {
    cases: cases.slice(0, 20),
    total: cases.length,
    warnings: open.warnings.concat(dq.warnings),
    decisions: dq.decisions.slice(0, 20),
    decisionsTotal: dq.decisions.length
  };
}

/* ---------------- the Medical Director's review path (B-09) ---------------- */
/* The tracker routes clinical-disagreement items, and the second key of a
   Paramedic release, to the Medical Director through 12
   DECISION QUEUE, with a 72-hour clock. This screen never read that tab, so
   the Medical Director could not see what was waiting for a decision. Read only: the decision itself
   is still the Training Decision Record form -> 16 DECISIONS RAW -> the
   tracker closing the queue row. Nothing here writes. */

/* 12 DECISION QUEUE as the tracker writes it (queueAdd, decisionAlerts,
   dailyChecks): A raised | B trainee | C item | D owner | E due (=A+3) |
   F decision | G decided by | H decided on | I status. The live header row
   sits one column to the right from E on (A-D04), so the header cannot be
   trusted to name these; the positions are what the tracker itself uses. */
var DQ_POS_V1 = { raised: 0, trainee: 1, item: 2, owner: 3, due: 4,
                  decision: 5, decidedBy: 6, decidedOn: 7, status: 8 };

/** Is this 12 DECISION QUEUE read in the tracker's layout? Columns B and C
 *  must be headed TRAINEE and What it is (or ITEM); nothing is guessed at. */
function decisionQueueLayoutOkV1_(t) {
  var h = t.headers.map(function (x) { return normNameV1_(x); });
  return /^trainee/.test(h[DQ_POS_V1.trainee] || '') &&
         /^(what it is|item)/.test(h[DQ_POS_V1.item] || '');
}

/** The tracker's one closure rule (decisionQueueRowClosedV20_8_), used by the
 *  Medical Director's list and by the two-key window alike: a 12 DECISION
 *  QUEUE row is open while DECISION is blank and STATUS does not read CLOSED. */
function decisionQueueRowOpenV1_(r) {
  if (String(r[DQ_POS_V1.decision] == null ? '' : r[DQ_POS_V1.decision]).trim()) return false;
  return !/^CLOSED$/i.test(String(r[DQ_POS_V1.status] == null ? '' : r[DQ_POS_V1.status]).trim());
}

/** Open 12 DECISION QUEUE items: { ok, items, warnings }. Open is the
 *  tracker's own rule: a trainee, no DECISION, and STATUS not CLOSED. */
function decisionQueueOpenV1_() {
  // unnamed (PR3): open rows whose TRAINEE cell holds something that is blank
  // once trimmed. The tracker counts them as open work (openWorkTotalsV20_1_
  // tests the cell, not its trimmed text); they are counted here, never listed.
  var out = { ok: false, items: [], warnings: [], unnamed: 0 };
  var t = readTabV1_(PORTAL.TAB.DECISION_QUEUE);
  if (!t.ok) {
    out.warnings.push(PORTAL.TAB.DECISION_QUEUE + ' is not in this spreadsheet, so its open items ' +
      '(the 72-hour decisions) cannot be shown.');
    return out;
  }
  if (!decisionQueueLayoutOkV1_(t)) {
    out.warnings.push(PORTAL.TAB.DECISION_QUEUE + ' does not have the layout the tracker ' +
      'writes (Raised | TRAINEE | What it is | ...), so its items cannot be read safely. ' +
      'Nothing is being guessed at.');
    return out;
  }
  out.ok = true;
  var now = new Date();
  t.rows.forEach(function (r, i) {
    var trainee = String(r[DQ_POS_V1.trainee] == null ? '' : r[DQ_POS_V1.trainee]).trim();
    if (!trainee) {
      if (r[DQ_POS_V1.trainee] && decisionQueueRowOpenV1_(r)) out.unnamed++;
      return;
    }
    if (!decisionQueueRowOpenV1_(r)) return;
    var status = String(r[DQ_POS_V1.status] == null ? '' : r[DQ_POS_V1.status]).trim();
    var raised = r[DQ_POS_V1.raised] instanceof Date && !isNaN(r[DQ_POS_V1.raised].getTime())
      ? r[DQ_POS_V1.raised] : asDateV1_(r[DQ_POS_V1.raised]);
    var dueCell = r[DQ_POS_V1.due];
    // The tracker's own formula is =A+3; when the cell has no date, that.
    // dueEstimated (joint review PR3-BREACHED-NONDATE-DUE): the due time was
    // worked out here, not read from E, so it is never called "breached".
    var dueReal = dueCell instanceof Date && !isNaN(dueCell.getTime());
    var due = dueReal ? dueCell : (raised ? new Date(raised.getTime() + 72 * 3600000) : null);
    var ms = due ? due.getTime() - now.getTime() : null;
    out.items.push({
      row: realRowV1_(t, i),
      trainee: trainee,
      norm: normNameV1_(trainee),
      item: String(r[DQ_POS_V1.item] == null ? '' : r[DQ_POS_V1.item]).trim(),
      owner: String(r[DQ_POS_V1.owner] == null ? '' : r[DQ_POS_V1.owner]).trim(),
      decidedBy: String(r[DQ_POS_V1.decidedBy] == null ? '' : r[DQ_POS_V1.decidedBy]).trim(),
      status: status,
      raisedAt: raised,
      dueAt: due,
      dueEstimated: !!due && !dueReal,
      hoursLeft: ms === null ? null : Math.floor(ms / 3600000),
      overdue: ms !== null && ms < 0
    });
  });
  return out;
}

/** Is this open item one the Medical Director must act on? Items whose type
 *  names the Medical Director or a clinical matter, and Advancement reviews of a two-key level
 *  (Paramedic, or a level nobody can read; D-2) that the tracker has marked
 *  AWAITING MEDICAL DIRECTOR. */
function routedToMedicalDirectorV1_(item, byNorm) {
  if (/medical director|clinical/i.test(item.item)) return true;
  if (!/advancement/i.test(item.item)) return false;
  if (!/AWAITING MEDICAL DIRECTOR/i.test(item.decidedBy + ' ' + item.status)) return false;
  var rec = byNorm[item.norm];
  if (!rec) return true;
  // R8 (rule K1, round 8): the trainee's one active master row, not the first
  // row of the name (an old cleared EMT row used to hide a Paramedic's review).
  var k = dualReleaseTraineeV1_(rec);
  return k.unresolved || k.levelInDoubt || dualReleaseLevelV1_(k.rec.level);
}

/** Every open 12 DECISION QUEUE item, oldest deadline first, each marked
 *  `medical` when it is routed to the Medical Director (PR3: the Division's
 *  "Decisions due" and the Medical Director's list read the same items). */
function decisionQueueRoutedV1_() {
  var q = decisionQueueOpenV1_();
  var byNorm = Object.create(null);   // no prototype (P11): a name such as 'constructor' is an ordinary key
  traineesV1_().forEach(function (t) { if (!byNorm[t.norm]) byNorm[t.norm] = t; });
  q.items.forEach(function (it) { it.medical = routedToMedicalDirectorV1_(it, byNorm); });
  q.items.sort(function (a, b) {
    var da = a.dueAt ? a.dueAt.getTime() : Infinity, db = b.dueAt ? b.dueAt.getTime() : Infinity;
    return da - db;
  });
  return q;
}

/** The open items routed to the Medical Director, oldest deadline first. */
function medicalRoutedItemsV1_() {
  var q = decisionQueueRoutedV1_();
  return { items: q.items.filter(function (it) { return it.medical; }), warnings: q.warnings };
}

/** Trainees with an open item routed to the Medical Director, by name. */
function medicalOpenItemTraineesV1_() {
  var out = Object.create(null);   // no prototype (P11): a name such as 'constructor' is an ordinary key
  medicalRoutedItemsV1_().items.forEach(function (it) { if (it.norm) out[it.norm] = true; });
  return out;
}

var EVAL_FLAG_HEADERS_V1 = {
  clinical: ['CLINICAL DISAGREEMENT'],
  advancement: ['ADVANCEMENT REVIEW'],
  nrt: ['NRT']                       // PR3: the NRT outcome item (the tracker's EV.NRT)
};
var EVAL_FLAG_WORDS_V1 = { clinical: 'Clinical disagreement', advancement: 'Advancement review',
                           nrt: 'NRT designation' };

/** Joint review (PR3-K1-NRT-EVIDENCE): what an evidence line says in place of
 *  its written text when the item's name is on more than one active row. */
var K1_EVIDENCE_HELD_V1 = 'Its written text is not shown: more than one active row on 01 TRAINEE MASTER ' +
  'shares this name, so it may belong to the other enrolment.';

/** The record(s) that raised an item. For a clinical disagreement, an
 *  advancement request or an NRT outcome: the shift evaluation that ticked
 *  that box, at or before the item was raised. For an advancement awaiting the Medical
 *  Director: the Division Chief's decision record filed since. Nothing is
 *  guessed at: when no row fits, the list is empty. ambiguous (rule K1, the
 *  name is on more than one active master row): each record keeps its label,
 *  its date and what was ticked or decided, and its written text (Strength,
 *  Improve, Rationale) is withheld, since it may be the other enrolment's. */
function decisionEvidenceV1_(item, ambiguous) {
  var out = [];
  if (!item.norm) return out;                // an item for no name joins no row (not the blank ones)
  var kind = /clinical|medical director/i.test(item.item) ? 'clinical'
           : (/advancement/i.test(item.item) ? 'advancement'
           : (/^NRT outcome/i.test(item.item) ? 'nrt' : ''));
  var limit = item.raisedAt ? item.raisedAt.getTime() + 24 * 3600000 : Infinity;

  if (kind) {
    var t = readTabAllV1_(PORTAL.TAB.EVAL);
    if (t.ok) {
      var iWho = headerIndexV1_(t, EVAL_TRAINEE_HEADERS_V1);
      var iTs = headerIndexV1_(t, ['TIMESTAMP', 'SHIFT DATE', 'DATE']);
      var iShift = headerIndexV1_(t, ['SHIFT DATE', 'DATE', 'TIMESTAMP']);
      var iFlag = headerIndexV1_(t, EVAL_FLAG_HEADERS_V1[kind]);
      var iFto = headerIndexV1_(t, ['FTO', 'FTO NAME', 'EVALUATOR', 'TRAINING OFFICER']);
      var iStr = headerIndexV1_(t, ['STRENGTH']);
      var iImp = headerIndexV1_(t, ['IMPROVE']);
      if (iWho >= 0 && iFlag >= 0) {
        var hits = [];
        t.rows.forEach(function (r) {
          if (normNameV1_(r[iWho]) !== item.norm) return;
          if (!/^y/i.test(atV1_(r, iFlag))) return;
          var ts = iTs >= 0 ? asDateV1_(r[iTs]) : null;
          if (ts && ts.getTime() > limit) return;
          hits.push({ r: r, ts: ts });
        });
        hits.sort(function (a, b) { return (b.ts ? b.ts.getTime() : 0) - (a.ts ? a.ts.getTime() : 0); });
        hits.slice(0, 1).forEach(function (h) {
          var shift = iShift >= 0 ? asDateV1_(h.r[iShift]) : null;
          var parts = [EVAL_FLAG_WORDS_V1[kind] + ' marked Yes.'];
          if (ambiguous) {
            if (atV1_(h.r, iStr) || atV1_(h.r, iImp)) parts.push(K1_EVIDENCE_HELD_V1);
          } else {
            if (atV1_(h.r, iStr)) parts.push('Strength: ' + atV1_(h.r, iStr).slice(0, 240));
            if (atV1_(h.r, iImp)) parts.push('Improve: ' + atV1_(h.r, iImp).slice(0, 240));
          }
          out.push({
            label: 'Shift evaluation' + (atV1_(h.r, iFto) ? ' by ' + atV1_(h.r, iFto) : ''),
            when: shift ? shift.toDateString() : (h.ts ? h.ts.toDateString() : 'no date on the row'),
            summary: parts.join(' ')
          });
        });
      }
    }
  }

  if (kind === 'advancement') {
    var d = readTabV1_(PORTAL.TAB.DECISIONS);
    if (d.ok) {
      var dWhen = headerIndexV1_(d, DECISIONS_WHEN_HEADERS_V1);
      var dBy = headerIndexV1_(d, DECISIONS_BY_HEADERS_V1);
      var dRole = headerIndexV1_(d, DECISIONS_ROLE_HEADERS_V1);
      var dWho = headerIndexV1_(d, DECISIONS_WHO_HEADERS_V1);
      var dItem = headerIndexV1_(d, DECISIONS_ITEM_HEADERS_V1);
      var dWhat = headerIndexV1_(d, DECISIONS_WHAT_HEADERS_V1);
      var dWhy = headerIndexV1_(d, ['RATIONALE']);
      if (dWho >= 0 && dItem >= 0) {
        d.rows.forEach(function (r) {
          if (normNameV1_(r[dWho]) !== item.norm) return;
          if (normNameV1_(r[dItem]) !== normNameV1_(DUAL_RELEASE_ITEM_V1)) return;
          var ts = dWhen >= 0 ? asDateV1_(r[dWhen]) : null;
          if (item.raisedAt && (!ts || ts < item.raisedAt)) return;
          out.push({
            label: 'Training Decision Record' + (atV1_(r, dRole) ? ' (' + atV1_(r, dRole) + ')' : '') +
              (atV1_(r, dBy) ? ' filed by ' + atV1_(r, dBy) : ''),
            when: ts ? ts.toDateString() : 'no date on the row',
            summary: 'Decision: ' + (atV1_(r, dWhat) || '(blank)') +
              (!atV1_(r, dWhy) ? '' : (ambiguous ? '. ' + K1_EVIDENCE_HELD_V1
                                                  : '. Rationale: ' + atV1_(r, dWhy).slice(0, 240)))
          });
        });
      }
    }
  }
  return out;
}

/** The Medical Director's queue, shaped for the page: display strings only.
 *  viewer is the signed-in person the screen is for (resolveViewerV1_). */
function medicalDecisionsV1_(viewer) {
  var routed = medicalRoutedItemsV1_();
  var entry = formByKeyV1_('DECISION_RECORD');
  var links = safeBoolV1_(function () { return formLinksLiveV1_(); });
  // R9 (round 8): FILED BY is prefilled with the Medical Director on record,
  // and only when the registry names exactly one (nobody is guessed at).
  // Round 8b: and only for that person - the signed-in email must be the EMAIL
  // on that registry row. Everybody else listed in PORTAL_MEDICAL_EMAILS (a
  // deputy) gets the link without it: a name prefilled for them would invite a
  // filing under the Medical Director's name, which by name alone is the key.
  var filedBy = '';
  var me = releaseNormV1_(viewer && viewer.email);
  if (links && entry && me) {
    try {
      var onRecord = medicalDirectorsOnRecordV1_();
      if (onRecord.rows.length === 1 && onRecord.rows[0].email !== '' && onRecord.rows[0].email === me &&
          onRecord.rows[0].nameKey !== '') {      // F8: a registry name that is blank once cleaned is not prefilled
        filedBy = onRecord.rows[0].name;
      }
    } catch (eReg) { filedBy = ''; }
  }
  var decisions = routed.items.map(function (it) {
    return decisionCardV1_(it, decisionRecordUrlV1_(entry, links, it.trainee, filedBy));
  });
  return { decisions: decisions, warnings: routed.warnings };
}

/** The prefilled Training Decision Record for one trainee, or '' (form links
 *  off, no form, or no link could be made). FILED BY only when given. */
function decisionRecordUrlV1_(entry, links, trainee, filedBy) {
  if (!links || !entry) return '';
  try { return prefilledUrlV1_(entry, { trainee: trainee, filedBy: filedBy || '' }) || ''; } catch (e) { return ''; }
}

/** One open 12 item as a decider's screen shows it, display strings only: the
 *  Medical Director's list and the Division's "Decisions due" (PR3) both.
 *  Rule K1 (joint review PR3-K1-NRT-EVIDENCE): a name on more than one active
 *  master row carries the caution and the ambiguous flag on either list, and
 *  its evidence is withheld to labels (decisionEvidenceV1_). */
function decisionCardV1_(it, url) {
  var awaiting = /AWAITING/i.test(it.decidedBy) ? it.decidedBy : '';
  var caution = it.norm ? k1CautionV1_(traineeK1V1_(it.trainee)) : '';
  return {
    trainee: it.trainee,
    item: it.item,
    raised: it.raisedAt ? it.raisedAt.toDateString() : '',
    due: it.dueAt ? it.dueAt.toDateString() : '',
    hoursLeft: it.hoursLeft,
    overdue: !!it.overdue,
    deadline: decisionDeadlineV1_(it),
    dueEstimated: !!it.dueEstimated,
    status: awaiting || it.status || 'OPEN',
    owner: it.owner,
    evidence: decisionEvidenceV1_(it, !!caution).concat(releaseKeysEvidenceV1_(it)),
    decisionFormUrl: url || '',
    ambiguous: !!caution,
    caution: caution
  };
}

/** PR3: 'due' inside the 72-hour window; 'overdue' once the due time has
 *  passed (the tracker's STATUS formula and HOME's DUE list read BREACHED from
 *  then); 'breached' when it was due before today, the rule of the tracker's
 *  daily check (dailyChecks), which mails it as a missed 72-hour window;
 *  'none' when the row has no date to count from. A due time estimated from
 *  the raised date (column E holds no Date) is never 'breached': the daily
 *  check reads only a Date in E (joint review PR3-BREACHED-NONDATE-DUE). */
function decisionDeadlineV1_(it) {
  if (!it.dueAt) return 'none';
  if (!it.overdue) return 'due';
  if (it.dueEstimated) return 'overdue';
  var today = new Date(); today.setHours(0, 0, 0, 0);
  return it.dueAt.getTime() < today.getTime() ? 'breached' : 'overdue';
}

/** PR3 (check 7): the Training Division's "Decisions due". Every open 12
 *  DECISION QUEUE item, by the tracker's one closure rule, so the count is
 *  the tracker's open decisions (openWorkTotalsV20_1_, HOME H7). An item
 *  routed to the Medical Director is for the Medical Director to decide: it
 *  is listed with waitingOn and no link. A row that names nobody is counted,
 *  not listed. Read only: the decision is the Training Decision Record form. */
function divisionDecisionsV1_() {
  var q = decisionQueueRoutedV1_();
  var entry = formByKeyV1_('DECISION_RECORD');
  var links = safeBoolV1_(function () { return formLinksLiveV1_(); });
  // Joint review UI-PR3-2: the home load stays sheet-only. The link is made
  // only from the cached form URL and field ids (no FormApp, no write); when
  // they are not cached, the card offers it on request (decisionRecordLinkV1).
  var cached = null;
  if (links && entry) { try { cached = cachedFormEntryV1_(entry, ['trainee']); } catch (eC) { cached = null; } }
  var list = q.items.map(function (it) {
    // FILED BY is not prefilled: nobody on the Division is guessed at.
    var own = !it.medical;
    var card = decisionCardV1_(it, own && cached ? decisionRecordUrlV1_(cached, links, it.trainee, '') : '');
    card.waitingOn = it.medical ? 'MEDICAL_DIRECTOR' : '';
    card.linkOnRequest = own && links && !!entry && !cached;
    return card;
  });
  // Joint review UI-PR3-3: the Division's and the Medical Director's totals
  // over every open item, for the breakdown line and the badge (the page
  // lists only the first 25).
  var md = list.filter(function (c) { return c.waitingOn === 'MEDICAL_DIRECTOR'; }).length;
  return { read: !!q.ok, decisions: list, unnamed: q.unnamed || 0,
           total: list.length + (q.unnamed || 0), own: list.length - md, medical: md, warnings: q.warnings };
}

/** Joint review UI-PR3-2: the form entry narrowed to the given prefill
 *  fields, when the form's published URL and those fields' ids are already
 *  cached in script properties; null when they are not. With it,
 *  prefilledUrlV1_ answers from the cache alone (formUrlV1_ and formFieldsV1_
 *  return their hits for these fields): no FormApp, no write. Only reads
 *  properties. */
function cachedFormEntryV1_(entry, fields) {
  if (!entry) return null;
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('PORTAL_FORM_URL_' + entry.key)) return null;
  var raw = props.getProperty('PORTAL_FORM_FIELDS_' + entry.key), ids = null;
  try { ids = raw ? JSON.parse(raw) : null; } catch (e) { ids = null; }
  if (!ids || typeof ids !== 'object') return null;
  var prefill = {};
  for (var i = 0; i < fields.length; i++) {
    if (!entry.prefill || !entry.prefill[fields[i]]) continue;
    if (!Object.prototype.hasOwnProperty.call(ids, fields[i])) return null;
    prefill[fields[i]] = entry.prefill[fields[i]];
  }
  return { key: entry.key, id: entry.id, title: entry.title, prefill: prefill };
}

/** Joint review UI-PR3-2: the prefilled Training Decision Record for one of
 *  the Division's own open 12 DECISION QUEUE items, made when the Division
 *  asks for it (the home load does not open FormApp). TRAINEE only; FILED BY
 *  is never prefilled. Refused for anyone but the Training Division, for a
 *  name with no open item of the Division's (an item waiting on the Medical
 *  Director included), and while form links are off. Writes no sheet; the
 *  form lookups cache what they read, as on the Medical Director's screen.
 *  Joint review PJ14 (PJ4-RPC-FAILURE-ANSWERS): when 12 DECISION QUEUE
 *  cannot be read it says so (not "no open item"); and `prefilled` is false
 *  when the link carries no filled-in field (FormApp could not read the
 *  form, so formUrlV1_ gave the plain form address), so the page can say
 *  the trainee is not filled in.
 *  { trainee, url, prefilled } */
function decisionRecordLinkV1(trainee) {
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (!viewer.ok || viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error(viewer.why || 'Only the Training Division may open the Training Decision Record from here.');
  }
  var entry = formByKeyV1_('DECISION_RECORD');
  if (!entry || !safeBoolV1_(function () { return formLinksLiveV1_(); })) {
    throw new Error('Form links are switched off in this mode, so this page cannot open the Training Decision ' +
      'Record. Nothing was looked up.');
  }
  var norm = normNameV1_(trainee);
  var it = null;
  if (norm) {
    var q = decisionQueueRoutedV1_();
    if (!q.ok) {
      throw new Error((PORTAL.TAB.DECISION_QUEUE + ' could not be read just now, so no link was made. ' +
        (q.warnings || []).join(' ')).trim());
    }
    q.items.forEach(function (x) { if (!it && x.norm === norm && !x.medical) it = x; });
  }
  if (!it) {
    throw new Error('No open item on ' + PORTAL.TAB.DECISION_QUEUE + ' for that name is the Training Division\'s ' +
      'to decide, so no link was made.');
  }
  var url = decisionRecordUrlV1_(entry, true, it.trainee, '');
  if (!url) throw new Error('The Training Decision Record link could not be made just now. Try again.');
  return { trainee: it.trainee, url: url, prefilled: /[?&]entry\.[^=&]+=/.test(url) };
}

/** Round 8 (R8, R9): for an Advancement review of a trainee whose release
 *  needs both keys and is not complete, the reason the portal gives (the same
 *  words as the release screen), so the Medical Director sees why a filing on
 *  file does not count, or that the trainee's name is on more than one row. */
function releaseKeysEvidenceV1_(it) {
  if (!/advancement/i.test(it.item)) return [];
  var rec = findTraineeOnMasterV1_(it.trainee);
  if (!rec) return [];
  var d = dualAuthForV1_(rec);
  if (!d.required || d.complete || !d.why) return [];
  return [{ label: 'Release authorisations not complete', when: '',
            summary: d.why.charAt(0).toUpperCase() + d.why.slice(1) + '.' }];
}

/* ---------------- forms, defensively ---------------- */
/* The registry reads Google Forms to discover published URLs and prefill
   ids. That is a network call against nine documents, and any one of them
   can be moved, unshared, or simply slow. A portal that cannot show a
   person their own record because a form link failed to resolve is worse
   than a portal with no links, so every call goes through here and a
   failure costs the links and nothing else. */
function safeFormsV1_(fn) {
  try { return fn() || []; } catch (e) { return []; }
}
function safeBoolV1_(fn) {
  try { return !!fn(); } catch (e) { return false; }
}

/** Phase 3b PR5. The skill standard for a 21 SKILL SIGN-OFF LOG row
 *  ("Standard used", STANDARD / CATALOG VERSION). The tracker stamps
 *  CONFIG.SKILL_STANDARD on every row it writes (recordDecisionForRowV20_1_);
 *  portal rows were left blank. The portal holds no copy of the tracker's
 *  config, and the value is nowhere else in the workbook (15 SKILL CATALOG's
 *  STANDARD / SOURCE is a different thing; the control tab does not hold it),
 *  so it is read back from the newest row the tracker itself wrote (WRITER
 *  VERSION "SCEMS ...") that carries one. With no such row it is '' - a
 *  standard is never guessed, and older unversioned rows are not used (they
 *  hold earlier standards). `t` is the sign-off log as readTabV1_ reads it. */
function trackerSkillStandardV1_(t) {
  if (!t || !t.ok) return '';
  var cs = t.col['STANDARD / CATALOG VERSION'], cw = t.col['WRITER VERSION'];
  if (cs === undefined || cw === undefined) return '';
  for (var i = t.rows.length - 1; i >= 0; i--) {
    if (!/^SCEMS\b/.test(String(t.rows[i][cw] == null ? '' : t.rows[i][cw]).trim())) continue;
    var v = String(t.rows[i][cs] == null ? '' : t.rows[i][cs]).trim();
    if (v) return clean_(v);
  }
  return '';
}


/* ======================================================================
 * 30_WebApp.gs
 * ====================================================================== */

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
  if (why.length < 8) {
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


/* ======================================================================
 * 40_Forms.gs
 * ====================================================================== */

/**
 * The form registry.
 *
 * The nine Google Forms already in service stay exactly as they are. They are
 * the WRITE surface of this system: a submission goes where it has always
 * gone, through the triggers that already exist. This portal is the READ
 * surface and the router. It never changes a trigger, never rewrites form
 * structure, and never submits on anyone's behalf.
 *
 * One exception, on purpose: when a trainee or FTO is added here,
 * syncRegisteredFormChoicesV1_ refreshes Trainee / FTO LIST choices on those
 * same registered forms so the dropdowns already in service offer the new
 * name. That is how Field Training links a new person to the forms you already have
 * — without creating a tenth form.
 *
 * What this file adds is the part that was missing: one authoritative list of
 * which form is which, who it belongs to, and what it is for, so that a person
 * is shown the one form their situation calls for instead of a page of nine
 * links they have to choose between.
 *
 * Two things are cached in script properties because they cost an API call:
 *   PORTAL_FORM_URL_<KEY>   the published URL
 *   PORTAL_FORM_FIELDS_<KEY> the entry.NNN ids used for prefilling
 * Both are discovered by READING the form. Discovery uses createResponse(),
 * which builds a response object in memory; it is never submitted. Nothing in
 * this file writes to a form.
 */

/** Level a form belongs to, when it is level-specific. '' means any level. */
var PORTAL_FORMS = [

  { key: 'FTO_EVAL',
    id: '1VzbpZvnOqpxOFReKctU6XeJdQDZPIlcgL3a4JkomCrQ',
    title: 'End-of-shift evaluation',
    blurb: 'The shift you just worked. Ratings, one strength, one thing to work on.',
    roles: ['FTO'],
    perTrainee: true,
    level: '',
    landsIn: '02 FTO SHIFT EVAL RAW',
    prefill: { fto: /^(fto|your name|evaluat|training officer)/i,
               trainee: /trainee/i } },

  { key: 'SELF_REFLECTION',
    id: '1L5SOaVOlpaZLn-Xn5ZJxyFUtCFZ0PLsQLpENbUqNVm0',
    title: 'Self-reflection',
    blurb: 'Your own account of how it went. Your FTO reads it before your next shift.',
    roles: ['TRAINEE'],
    perTrainee: false,
    level: '',
    landsIn: '03 SELF-REFLECTION RAW',
    prefill: { trainee: /^(trainee|your name|name)/i } },

  { key: 'URGENT_CONCERN',
    id: '1L5qB6Mqq9kGir1jdlQrjl7HznPcdyPmHXQocoMvness',
    title: 'Urgent concern',
    blurb: 'Patient safety or conduct that cannot wait for the next evaluation.',
    roles: ['TRAINEE', 'FTO', 'SUPERVISOR', 'TRAINING_DIVISION'],
    perTrainee: false,
    level: '',
    urgent: true,
    landsIn: '04 URGENT CONCERNS RAW',
    prefill: { fto: /^(your name|reported by|name)/i,
               trainee: /trainee/i } },

  { key: 'DECISION_RECORD',
    id: '1SkwoC-RxkNPu85F4OXFUVj41Jvv8vj8YBI_QqWizNgU',
    title: 'Training decision record',
    blurb: 'Advance a phase, extend, or hold. The written record of the decision.',
    roles: ['TRAINING_DIVISION'],
    perTrainee: true,
    level: '',
    landsIn: '12 DECISION QUEUE',
    // round 8 (rule K2): FILED BY, for the Medical Director on record
    prefill: { trainee: /trainee/i, filedBy: /^(filed by|your name)/i } },

  { key: 'HANDOVER',
    id: '1IKwMUneMjH-OL3nx_r_k-d4gnq6WlwLQxEbxOKHL_uE',
    title: 'Handover card',
    blurb: 'Covering someone else’s trainee today. What the regular FTO needs to know.',
    roles: ['FTO'],
    perTrainee: true,
    level: '',
    landsIn: '',
    prefill: { fto: /^(your name|covering|name)/i, trainee: /trainee/i } },

  { key: 'SKILLS_EMT',
    id: '1nhl49xC6v6gMzFb_CZafJaM1zlIVEvbrquDOGSg6YDQ',
    title: 'Log a skill',
    blurb: 'One skill your trainee performed. Takes under a minute.',
    roles: ['FTO'],
    perTrainee: true,
    level: 'emt',
    landsIn: '19 SKILL EVIDENCE LOG',
    prefill: { fto: /^(fto|your name|name)/i, trainee: /trainee/i } },

  { key: 'SKILLS_AEMT',
    id: '1H39FqiIQGIJ-CWFnhDfWs7MWjJMJyMIYfdGqVhFOdgw',
    title: 'Log a skill',
    blurb: 'One skill your trainee performed. Takes under a minute.',
    roles: ['FTO'],
    perTrainee: true,
    level: 'aemt',
    landsIn: '19 SKILL EVIDENCE LOG',
    prefill: { fto: /^(fto|your name|name)/i, trainee: /trainee/i } },

  { key: 'SKILLS_PMD',
    id: '1Ykg2qmx-C3Q2TzUPK287loucSPYlOhW8t6dtpYR0VTI',
    title: 'Log a skill',
    blurb: 'One skill your trainee performed. Takes under a minute.',
    roles: ['FTO'],
    perTrainee: true,
    level: 'pmd',
    landsIn: '19 SKILL EVIDENCE LOG',
    prefill: { fto: /^(fto|your name|name)/i, trainee: /trainee/i } },

  /* Retired, and the reason is not cosmetic - but it is narrower than it
     first looked. This form IS linked to the tracker, so its responses do
     arrive: Google drops them into a response tab of their own. What has
     never happened is the step that turns a response into a row in the
     evidence log, because no submit trigger is bound to the form. So the
     answers are present and unused rather than absent.

     The portal must not send anyone here while that is true, and the Training
     Division view says so. unprocessedResponses() lists what is waiting.
     Nothing about the form itself is changed by this portal. */
  { key: 'SKILLS_COMBINED',
    id: '1Q1R2bQPQe3eDbiDQTGJJHtzgAOC9jhEJJUkeh2w2u4s',
    title: 'Skills quick log (all levels)',
    blurb: 'Superseded by the three level-specific logs.',
    roles: [],
    perTrainee: false,
    level: '',
    retired: true,
    retiredWhy: 'No submit trigger is bound to it. Responses do land in the ' +
      'tracker, in a response tab of their own, but nothing turns them into rows ' +
      'in the evidence log. Run unprocessedResponses() to see them.',
    landsIn: '19 SKILL EVIDENCE LOG',
    prefill: {} }
];

/** Registry lookup by key. Returns null rather than throwing, because a
 *  missing form must degrade to "no link" and never to a broken page. */
function formByKeyV1_(key) {
  for (var i = 0; i < PORTAL_FORMS.length; i++) {
    if (PORTAL_FORMS[i].key === key) return PORTAL_FORMS[i];
  }
  return null;
}

/** Are form links live? Off in staging by default: a sandbox user tapping a
 *  link would land on the REAL form, and a submission there is a production
 *  write nobody approved. Turn it on deliberately with enableFormLinks(). */
function formLinksLiveV1_() {
  var p = String(PropertiesService.getScriptProperties()
    .getProperty('PORTAL_FORM_LINKS') || '').toUpperCase();
  if (p === 'ON') return true;
  if (p === 'OFF') return false;
  return modeV1_() !== PORTAL.MODE_STAGING;
}

/* ---------------- URLs ---------------- */

/* PR6 (review RV3BI-N3). A lookup that failed (the form could not be read,
 * or a readable form gave no usable answer) is remembered in CacheService for
 * ten minutes, so a page load does not open the form again on every screen,
 * and a passing failure is still retried soon. Successes stay in script
 * properties as before. warmFormCache looks again whatever is remembered;
 * clearFormCache forgets both. */
var PORTAL_FORM_FAIL_SECONDS_V1 = 600;
function formFailKeyV1_(what, entry) { return 'portal-form-fail|' + what + '|' + entry.key; }
function formFailRememberedV1_(what, entry) {
  if (typeof CacheService === 'undefined' || !CacheService) return false;
  try { return CacheService.getScriptCache().get(formFailKeyV1_(what, entry)) != null; } catch (e) { return false; }
}
function rememberFormFailV1_(what, entry) {
  if (typeof CacheService === 'undefined' || !CacheService) return;
  try { CacheService.getScriptCache().put(formFailKeyV1_(what, entry), '1', PORTAL_FORM_FAIL_SECONDS_V1); } catch (e) {}
}
function forgetFormFailV1_(what, entry) {
  if (typeof CacheService === 'undefined' || !CacheService) return;
  try { CacheService.getScriptCache().remove(formFailKeyV1_(what, entry)); } catch (e) {}
}

/** The published URL, cached. Falls back to the document URL, which resolves
 *  for anyone in the county domain, so a forms-scope failure costs prefill
 *  but never costs the link. Only a published URL read from the form is
 *  cached (v6 N2): the fallback is answered, not written to script
 *  properties, so a moment when FormApp could not read the form is not
 *  remembered as the answer. A failure is remembered for ten minutes in
 *  CacheService (PR6); recheck (warmFormCache) looks again regardless. */
function formUrlV1_(entry, recheck) {
  var props = PropertiesService.getScriptProperties();
  var cacheKey = 'PORTAL_FORM_URL_' + entry.key;
  var hit = props.getProperty(cacheKey);
  if (hit) return hit;
  var fallback = 'https://docs.google.com/forms/d/' + entry.id + '/viewform';
  if (!recheck && formFailRememberedV1_('url', entry)) return fallback;
  var url = '';
  try { url = String(FormApp.openById(entry.id).getPublishedUrl() || '').trim(); } catch (e) { url = ''; }
  if (!url) { rememberFormFailV1_('url', entry); return fallback; }
  try { props.setProperty(cacheKey, url); } catch (e) {}
  forgetFormFailV1_('url', entry);
  return url;
}

/** entry.NNN ids for the fields this portal knows how to prefill, cached.
 *  Discovery reads the form and builds an unsubmitted response to see which
 *  parameter carries which item. It never calls submit(). recheck (round 8b,
 *  warmFormCache): look again for the fields cached as null (not found),
 *  keeping the ids already found.
 *
 *  What is written to script properties (v6 N2): only a lookup that read the
 *  form and found at least one id. A field the readable form has no item for
 *  is kept as null beside them (so a page load does not open the form again
 *  for it; warmFormCache looks again). A lookup that could not read the form,
 *  a field whose matching item could not be probed, and a lookup that found
 *  nothing at all are answered (as null) but not written, so the next load
 *  looks again. */
function formFieldsV1_(entry, recheck) {
  var props = PropertiesService.getScriptProperties();
  var cacheKey = 'PORTAL_FORM_FIELDS_' + entry.key;
  var hit = props.getProperty(cacheKey);
  var cached = null;
  if (hit) { try { cached = JSON.parse(hit); } catch (e) { cached = null; } }
  var wanted = entry.prefill || {};
  // Round 8: a cache written before a field was added to entry.prefill is
  // topped up once for that field; the ids already cached are kept. A field
  // looked for on a readable form and not found is cached as null, so a page
  // load does not look for it again; warmFormCache (recheck) does.
  var todo = Object.keys(wanted).filter(function (field) {
    return !cached || !(field in cached) || (recheck && !cached[field]);
  });
  if (cached && !todo.length) return cached;
  // PR6 (review RV3BI-N3): a lookup that failed in the last ten minutes is
  // answered as it was (null for what is still unknown), without the form.
  if (!recheck && todo.length && formFailRememberedV1_('fields', entry)) {
    var held = {};
    if (cached) Object.keys(cached).forEach(function (k) { held[k] = cached[k]; });
    todo.forEach(function (field) { if (!(field in held)) held[field] = null; });
    return held;
  }

  var map = {};
  if (cached) Object.keys(cached).forEach(function (k) { map[k] = cached[k]; });
  var read = false;
  try {
    var form = FormApp.openById(entry.id);
    var items = form.getItems();
    read = true;
    todo.forEach(function (field) {
      var re = wanted[field], why = { failed: false }, found = null;
      for (var i = 0; i < items.length; i++) {
        found = probeItemV1_(form, items[i], re, why);
        if (found) break;
      }
      if (found) map[field] = found;
      else if (!why.failed) map[field] = null;     // the readable form has no such item
    });
  } catch (e) { read = false; }

  var anyId = false;
  if (read) {
    anyId = Object.keys(map).some(function (k) { return !!map[k]; });
    var json = JSON.stringify(map);
    if (anyId && json !== hit) {
      try { props.setProperty(cacheKey, json); } catch (e) {}
    }
  }
  // A failure: the form could not be read, nothing usable was found, or a
  // field still has no answer (its item could not be probed). Remembered for
  // ten minutes, so the next loads do not open the form for it again.
  var unresolved = todo.some(function (field) { return !(field in map); });
  if (!read || !anyId || unresolved) rememberFormFailV1_('fields', entry);
  else forgetFormFailV1_('fields', entry);
  var out = {};
  Object.keys(map).forEach(function (k) { out[k] = map[k]; });
  todo.forEach(function (field) { if (!(field in out)) out[field] = null; });
  return out;
}

/** One item: does its title match, and if so what is its entry id?
 *  Text items prefill with anything. Choice items prefill only with a value
 *  the form already offers, so the choices come back with the id. */
function probeItemV1_(form, item, re, why) {
  var fail = function () { if (why) why.failed = true; return null; };   // v6 N2: not "not found"
  var title = '';
  try { title = String(item.getTitle() || ''); } catch (e) { return fail(); }
  if (!re.test(title)) return null;

  var type = String(item.getType());
  var response = null, choices = null;
  try {
    if (type === 'TEXT') {
      response = item.asTextItem().createResponse('SCEMSPREFILLPROBE');
    } else if (type === 'PARAGRAPH_TEXT') {
      response = item.asParagraphTextItem().createResponse('SCEMSPREFILLPROBE');
    } else if (type === 'LIST') {
      choices = item.asListItem().getChoices().map(function (c) { return c.getValue(); });
      if (!choices.length) return null;
      response = item.asListItem().createResponse(choices[0]);
    } else if (type === 'MULTIPLE_CHOICE') {
      choices = item.asMultipleChoiceItem().getChoices().map(function (c) { return c.getValue(); });
      if (!choices.length) return null;
      response = item.asMultipleChoiceItem().createResponse(choices[0]);
    } else {
      return null;
    }
  } catch (e) { return fail(); }

  var url = '';
  try { url = String(form.createResponse().withItemResponse(response).toPrefilledUrl() || ''); } catch (e) { return fail(); }
  var m = url.match(/[?&](entry\.[0-9]+(?:_sentinel)?)=/);
  if (!m) return fail();
  return { id: m[1], type: type, choices: choices, title: title };
}

/** A prefilled link, or the plain link when nothing can be prefilled.
 *  values is { fto: 'Dana Whitlock', trainee: 'Jamie Rivers' }. */
function prefilledUrlV1_(entry, values) {
  var base = formUrlV1_(entry);
  var vals = values || {};
  var fields;
  try { fields = formFieldsV1_(entry); } catch (e) { fields = {}; }

  var parts = [];
  Object.keys(vals).forEach(function (field) {
    var v = String(vals[field] == null ? '' : vals[field]).trim();
    var f = fields[field];
    if (!v || !f || !f.id) return;
    if (f.choices && f.choices.length) {
      var match = null;
      for (var i = 0; i < f.choices.length; i++) {
        if (sameNameV1_(f.choices[i], v)) { match = f.choices[i]; break; }
      }
      if (!match) return;              // never prefill a choice the form does not offer
      v = match;
    }
    parts.push(f.id + '=' + encodeURIComponent(v));
  });

  if (!parts.length) return base;
  return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'usp=pp_url&' + parts.join('&');
}

/* ---------------- what a person is offered ---------------- */

/** Turns a registry entry into the card the page renders. */
function formCardV1_(entry, values, subtitle) {
  return {
    key: entry.key,
    title: entry.title,
    blurb: subtitle || entry.blurb,
    urgent: !!entry.urgent,
    live: formLinksLiveV1_(),
    url: formLinksLiveV1_() ? prefilledUrlV1_(entry, values || {}) : ''
  };
}

/** The forms a role may open that are not tied to one trainee. */
function generalFormsForV1_(role, values) {
  var out = [];
  PORTAL_FORMS.forEach(function (f) {
    if (f.retired) return;
    if (f.perTrainee) return;
    if (f.roles.indexOf(role) < 0) return;
    out.push(formCardV1_(f, values));
  });
  return out;
}

/** The forms an FTO opens against ONE named trainee, with the right skills
 *  log for that trainee's level already chosen. This is the whole point of
 *  the registry: the FTO never picks a form, and never picks a level. */
function traineeFormsForV1_(role, trainee, values) {
  var out = [];
  var levelKey = trainee && trainee.levelKey ? trainee.levelKey : '';
  PORTAL_FORMS.forEach(function (f) {
    if (f.retired) return;
    if (!f.perTrainee) return;
    if (f.roles.indexOf(role) < 0) return;
    if (f.level && f.level !== levelKey) return;
    out.push(formCardV1_(f, values));
  });
  return out;
}

/** Every form a role can reach, general and per-trainee, deduplicated by key.
 *  Used by the Training Division view, which is allowed to see the whole set. */
function allFormsForV1_(role, values) {
  var seen = {}, out = [];
  generalFormsForV1_(role, values).concat(traineeFormsForV1_(role, null, values))
    .forEach(function (c) { if (!seen[c.key]) { seen[c.key] = true; out.push(c); } });
  return out;
}

/** Registry entries that are retired, for the Division's system view. */
function retiredFormsV1_() {
  return PORTAL_FORMS.filter(function (f) { return f.retired; })
    .map(function (f) { return { key: f.key, title: f.title, why: f.retiredWhy || '' }; });
}

/**
 * Keep the existing forms' Trainee / FTO dropdowns in step with the master
 * and roster. Called after addTrainee / addFto / undo.
 *
 * Only touches LIST items whose titles match the names the tracker already
 * syncs. Never adds questions, never changes destinations, never submits.
 */
var LAST_FORM_SYNC_V1 = null;

/** Joint review PJ12 (tracker review RV3BTR3-DEC-1), matched to the tracker
 *  rule by PJ18. CLOSE TRAINEE leaves a clinical-disagreement item open on
 *  12 DECISION QUEUE for the Medical Director on record, whose filing on the
 *  Training Decision Record is the one way it closes; the tracker's own sync
 *  (refreshDropdownsV20_8_) therefore keeps the name on that form's Trainee
 *  list. This portal's sync rewrites the same list, so it keeps the same
 *  names, by the tracker's rule (decisionRecordKeptNamesV20_8_, round 4 TR23)
 *  step for step:
 *   - known names: 01 TRAINEE MASTER, then 17 TRAINEE ARCHIVE, of THIS book
 *     only (no other listed book), each read by its TRAINEE column alone and
 *     spelled as the tracker cleans it (trackerCleanNameV1_). The first row
 *     with a name wins, the master before the archive;
 *   - VOID: an archive row whose NOTES cell holds 'VOID' (that word, upper
 *     case, anywhere in the cell) names no one. No other cell is read for it,
 *     and an archive with no NOTES column voids nothing;
 *   - covered: the master rows the tracker counts as active
 *     (activeTraineesV20_1_): not closed, not starting 'EXAMPLE', and not
 *     starting 'ZZ TEST' outside TEST mode;
 *   - the queue: 12 DECISION QUEUE by position from row 5, whatever its
 *     header row says (openClinicalItemTraineesV20_8_): ITEM contains
 *     'Clinical', DECISION blank, STATUS not CLOSED, the name cleaned;
 *   - kept: a queue name that is not covered and is known, unless it or the
 *     known spelling starts 'EXAMPLE', or 'ZZ TEST' outside TEST mode (both
 *     prefixes case-sensitive). Compared by normalised name, once, in queue
 *     order, spelled as the master or archive row spells it.
 *  testOk: the tracker's own delivery mode is TEST. The tracker keeps that in
 *  its own script properties, which this portal cannot read, so the sync
 *  passes false (LIVE). READ-ONLY.
 *  coveredNorms (joint review PJ25), optional: the normalised names already
 *  offered beside the kept ones, used as the covered set in place of the
 *  master rows the tracker counts as active; the tracker's own rule takes
 *  its active list the same way (decisionRecordKeptNamesV20_8_(active)).
 *  Left out, the list is the tracker's. The sync passes its own active list:
 *  where this portal and the tracker read a master's status differently (a
 *  blank SET STATUS beside a Program status, a status header spelled with
 *  two spaces or a no-break space), a closed trainee with an open
 *  clinical-disagreement item would otherwise be on neither list.
 *  { names, note }: note says why nothing could be kept, when the queue
 *  is not there. */
var TRACKER_TEST_PREFIX_V1 = 'ZZ TEST';   // the tracker's TEST_PREFIX

/** The tracker's cleanNameV20_1_: drop the stray U+00C2 and the zero-width
 *  characters U+200B, U+200C, U+200D and U+FEFF, collapse whitespace, trim.
 *  Case is kept. normNameV1_ of the result is the tracker's normalised key
 *  (normalizeNameV20_1_). */
function trackerCleanNameV1_(s) {
  return String(s == null ? '' : s).split('\u00C2').join('')
    .replace(/[\u200B\u200C\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ').trim();
}

/** Joint review PJ26: a drill row's name, as the tracker's
 *  activeTraineesV20_1_ tells it in LIVE mode: the cleaned spelling starts
 *  with 'EXAMPLE' or with TRACKER_TEST_PREFIX_V1 (both case-sensitive). The
 *  tracker never offers EXAMPLE rows on its forms, and offers ZZ TEST rows
 *  only in its TEST mode, which this portal cannot read (as for the kept
 *  list, it is taken as LIVE). */
function trackerDrillNameV1_(name) {
  var n = trackerCleanNameV1_(name);
  return n.indexOf('EXAMPLE') === 0 || n.indexOf(TRACKER_TEST_PREFIX_V1) === 0;
}

/** A header lookup built from a header row as the tracker's readTableV20_1_
 *  builds it: each header upper-cased (of two equal headers, the later one
 *  wins), then a renamed header answering to its canonical name when no
 *  header already has that name. aliases: pretty name (upper case, spaces
 *  collapsed) to canonical name, or null. */
function trackerHeaderColsV1_(headers, aliases) {
  var col = Object.create(null);   // no prototype (P11)
  (headers || []).forEach(function (h, i) { if (h) col[String(h).toUpperCase()] = i; });
  (headers || []).forEach(function (h, i) {
    var k = String(h == null ? '' : h).trim().toUpperCase().replace(/\s+/g, ' ');
    var canon = k && aliases && Object.prototype.hasOwnProperty.call(aliases, k) ? aliases[k] : '';
    if (canon && col[canon] === undefined) col[canon] = i;
  });
  return col;
}

function decisionRecordKeptTraineesV1_(testOk, coveredNorms) {
  var out = { names: [], note: '' };
  var excluded = function (n) {
    return n.indexOf('EXAMPLE') === 0 || (n.indexOf(TRACKER_TEST_PREFIX_V1) === 0 && !testOk);
  };
  var covered = Object.create(null), known = Object.create(null);   // no prototype (P11)
  var given = !!coveredNorms;   // PJ25: the caller's covered set (copied; never changed)
  if (given) Object.keys(coveredNorms).forEach(function (k) { if (k && coveredNorms[k]) covered[k] = true; });
  var master = readTabV1_(PORTAL.TAB.MASTER);
  if (master.ok) {
    var mc = trackerHeaderColsV1_(master.headers, HEADER_ALIASES_BY_TAB_V1[PORTAL.TAB.MASTER]);
    master.rows.forEach(function (r) {
      var name = trackerCleanNameV1_(r[mc['TRAINEE']]);
      if (!name) return;
      var k = normNameV1_(name);
      if (!known[k]) known[k] = name;
      if (!given && !masterStatusClosedV1_(r[mc['SET STATUS']] || '') && !excluded(name)) covered[k] = true;
    });
  }
  var arch = readTabV1_(PORTAL_ARCHIVE_TAB_V1);
  if (arch.ok) {
    var ac = trackerHeaderColsV1_(arch.headers, null);
    if (ac['TRAINEE'] !== undefined) {
      arch.rows.forEach(function (r) {
        if (ac['NOTES'] !== undefined && String(r[ac['NOTES']] || '').indexOf('VOID') >= 0) return;
        var n = trackerCleanNameV1_(r[ac['TRAINEE']]), k = normNameV1_(n);
        if (k && !known[k]) known[k] = n;
      });
    }
  }
  var queue = readTabV1_(PORTAL.TAB.DECISION_QUEUE);
  if (!queue.ok) {
    out.note = 'Training decision record: ' + PORTAL.TAB.DECISION_QUEUE + ' is not in this spreadsheet, ' +
      'so no closed trainee name was kept for an open clinical-disagreement item.';
    return out;
  }
  queue.rows.forEach(function (r) {
    var q = trackerCleanNameV1_(r[DQ_POS_V1.trainee]);
    if (!q || String(r[DQ_POS_V1.item] == null ? '' : r[DQ_POS_V1.item]).indexOf('Clinical') < 0) return;
    if (!decisionQueueRowOpenV1_(r)) return;
    var k = normNameV1_(q);
    if (!k || covered[k] || !known[k]) return;
    if (excluded(q) || excluded(known[k])) return;
    covered[k] = true;
    out.names.push(known[k]);
  });
  return out;
}

function syncRegisteredFormChoicesV1_() {
  var out = { ok: false, forms: 0, notes: [], why: '', skipped: false, decisionRecordLeft: false };
  LAST_FORM_SYNC_V1 = out;
  // The registered forms are the PRODUCTION forms. Only LIVE, pointed at
  // something other than the practice sandbox, may rewrite their dropdowns:
  // a STAGING add or release used to open all eight and replace their
  // Trainee / FTO lists with the sandbox's invented names.
  if (!isLiveV1_() || targetIsStagingBookV1_()) {
    out.skipped = true;
    out.why = 'the registered forms are the production forms, and only LIVE mode on the ' +
      'real tracker refreshes them (this portal is ' + (targetIsStagingBookV1_()
        ? 'pointed at the practice sandbox' : 'in ' + modeV1_() + ' mode') + ')';
    return out;
  }
  var all, active;
  try {
    all = traineesV1_();
    // Joint review PJ26 (review of PJ18, F2): no drill row (EXAMPLE, or ZZ
    // TEST) on the production forms, from this book or another listed one,
    // as the tracker's own sync leaves them off in LIVE.
    active = all.filter(function (t) { return !t.closed && !trackerDrillNameV1_(t.name); });
  } catch (e) {
    out.why = String(e.message || e);
    return out;
  }
  // Joint review PJ12: the Training Decision Record keeps the closed trainees
  // with an open clinical-disagreement item (decisionRecordKeptTraineesV1_),
  // by the tracker's rule (PJ18). The tracker's delivery mode cannot be read
  // from here, so its LIVE rule is used: ZZ TEST names are not kept.
  // Joint review PJ20 (PJ12-QUEUE-UNREADABLE-STILL-REWRITES): when the kept
  // names cannot be worked out (the read threw, or answered unknown), that
  // form's Trainee lists are left as they were: rewritten from the active
  // trainees alone, they would drop a closed trainee the Medical Director
  // still has to file for. Its other lists are refreshed as before. A missing
  // 12 DECISION QUEUE is not unknown: with no queue there is no open clinical
  // item, so nothing is kept, as the tracker's own sync keeps nothing then
  // (openClinicalItemTraineesV20_8_ reads no row).
  // Joint review PJ25: covered means offered by this sync, so a name is kept
  // exactly when this sync does not already offer it (PJ18's rule beside the
  // tracker-active set, then a filter by this list, left a closed trainee with
  // an open item off both where the two read a master's status differently).
  // A name is still offered once.
  var activeNorm = Object.create(null);   // no prototype (P11)
  active.forEach(function (t) { activeNorm[normNameV1_(t.name)] = true; });
  var kept = { names: [], note: '', unknown: false };
  try { kept = decisionRecordKeptTraineesV1_(false, activeNorm); }
  catch (eKept) {
    kept = { names: [], unknown: true, note: 'Training decision record: the open clinical-disagreement items ' +
      'could not be read (' + String(eKept.message || eKept) + '), so its Trainee list was left as it was.' };
  }
  if (kept.note) out.notes.push(kept.note);
  // Joint review PJ27 (review of PJ18, F3): every name is offered in the
  // tracker's cleaned spelling (cleanNameV20_1_, as its activeTraineesV20_1_
  // offers it), as the kept names already are, so the two syncs no longer
  // swap a master cell's double space, zero-width character, stray U+00C2 or
  // no-break space back and forth. The cleaned name has the same
  // normNameV1_ key as the cell, so it still joins to the same master row.
  // Nothing is deduplicated that the tracker does not: two active rows of
  // one name are listed twice, as the tracker lists them.
  var offered = function (t) { return trackerCleanNameV1_(t.name); };
  var allNames = active.map(offered).sort();
  var byLevel = { emt: [], aemt: [], pmd: [] };
  active.forEach(function (t) {
    var k = t.levelKey || levelKeyV1_(t.level);
    if (byLevel[k]) byLevel[k].push(offered(t));
  });
  Object.keys(byLevel).forEach(function (k) { byLevel[k].sort(); });

  var ftos = [];
  try {
    rosterActivePeopleV1_().forEach(function (p) {
      if (p.name && ftos.indexOf(p.name) < 0) ftos.push(p.name);
    });
  } catch (e2) {}
  ftos.sort();

  if (typeof FormApp === 'undefined' || !FormApp.openById) {
    out.why = 'FormApp is not available in this runtime';
    return out;
  }

  var touched = 0;
  PORTAL_FORMS.forEach(function (entry) {
    if (entry.retired) return;
    var form;
    try { form = FormApp.openById(entry.id); }
    catch (eOpen) {
      out.notes.push((entry.title || entry.key) + ' unreadable');
      return;
    }
    var traineeList = entry.level
      ? (byLevel[entry.level] || []).slice()
      : allNames.slice();
    var keepsClosed = entry.key === 'DECISION_RECORD' && kept.names.length > 0;
    if (keepsClosed) traineeList = traineeList.concat(kept.names).sort();
    var leaveTrainee = entry.key === 'DECISION_RECORD' && !!kept.unknown;   // PJ20
    var left = false;
    var items;
    try {
      items = FormApp.ItemType && FormApp.ItemType.LIST
        ? form.getItems(FormApp.ItemType.LIST)
        : form.getItems().filter(function (it) {
            try { return it.getType && String(it.getType()) === 'LIST'; }
            catch (eT) { return false; }
          });
    } catch (eItems) {
      try { items = form.getItems(); } catch (e2) { items = []; }
    }
    var changed = false;
    (items || []).forEach(function (it) {
      var title = '';
      try { title = String(it.getTitle() || '').trim(); } catch (eTitle) { return; }
      var li;
      try { li = it.asListItem(); } catch (eLi) { return; }
      if (!li || !li.setChoiceValues) return;

      if (title === 'Trainee' || title === 'Trainee involved') {
        if (leaveTrainee) { left = true; return; }
        var list = traineeList.length ? traineeList
                 : (entry.level ? ['none at this level'] : ['none']);
        try { li.setChoiceValues(list); changed = true; } catch (eSet) {}
      } else if (title === 'Trainee you are covering') {
        try {
          li.setChoiceValues(allNames.length ? allNames : ['none']);
          changed = true;
        } catch (eSet2) {}
      } else if (title === 'FTO name') {
        try {
          li.setChoiceValues(ftos.length ? ftos : ['none in scope']);
          changed = true;
        } catch (eSet3) {}
      }
    });
    if (left) out.decisionRecordLeft = true;
    if (changed) {
      touched++;
      out.notes.push((entry.title || entry.key) + ' refreshed' + (keepsClosed
        ? ' (' + kept.names.length + ' closed trainee name(s) kept for an open clinical-disagreement item)' : '') +
        (left ? ' (its Trainee list left as it was)' : ''));
    } else if (left) {
      out.notes.push((entry.title || entry.key) + ': its Trainee list left as it was');
    }
  });

  out.ok = touched > 0 || allNames.length === 0;
  out.forms = touched;
  if (!touched && allNames.length) {
    out.why = 'no LIST items matched on the registered forms';
    out.ok = false;
  }
  return out;
}

/** One sentence for a screen about what happened to the form dropdowns on
 *  the last sync, so a person is never told someone is "on the forms" when
 *  the refresh was skipped or failed. */
function formSyncSentenceV1_(sync, who) {
  if (sync && sync.ok && sync.forms > 0) {
    return (who || 'They') + ' now appear on the existing forms (' + sync.forms +
      ' form dropdown' + (sync.forms === 1 ? '' : 's') + ' refreshed).' + formSyncDecisionRecordLeftV1_(sync);
  }
  var why = sync && sync.why ? sync.why : 'the refresh did not run';
  // Skipped on purpose (not LIVE): nothing to run - the tracker's own
  // refreshDropdowns would only put the production roster back.
  if (sync && sync.skipped) return 'Form dropdowns were not refreshed: ' + why + '.';
  return 'Form dropdowns were NOT refreshed: ' + why + '. Run refreshDropdowns in the ' +
    'tracker\'s script so the forms offer the change.';
}

/** Joint review PJ20: the words added wherever a person is told the forms
 *  were refreshed, when the sync left the Training Decision Record's Trainee
 *  list as it was (sync.decisionRecordLeft); otherwise ''.
 *  Joint review PJ29 (PJ20-SENTENCE-BLAMES-12-ON-ARCHIVE-READ): the list is
 *  left on any failure while the kept names are worked out, a failed read of
 *  17 TRAINEE ARCHIVE as well as of 12 DECISION QUEUE, so the words name no
 *  tab; the sync's own note carries the error itself. */
function formSyncDecisionRecordLeftV1_(sync) {
  return sync && sync.decisionRecordLeft
    ? ' The Training Decision Record\'s Trainee list was left as it was: the names to keep for open ' +
      'clinical-disagreement items could not be worked out just now.'
    : '';
}

/* ---------------- one-click operator functions ---------------- */

/** Turn the real form links on. Deliberate, because in staging this points
 *  sandbox users at production forms. */
function enableFormLinks() {
  requireOwnerRunV1_('enableFormLinks');
  PropertiesService.getScriptProperties().setProperty('PORTAL_FORM_LINKS', 'ON');
  return noteV1_('Form links are ON. In ' + safeModeV1_() + ' mode, cards now open the real forms.');
}

function disableFormLinks() {
  requireOwnerRunV1_('disableFormLinks');
  PropertiesService.getScriptProperties().setProperty('PORTAL_FORM_LINKS', 'OFF');
  return noteV1_('Form links are OFF. Cards render but do not open anything.');
}

/** Reads all nine forms once and caches their URLs and field ids, so the
 *  first person to open the portal does not pay for discovery. Read-only. */
function warmFormCache() {
  requireOwnerRunV1_('warmFormCache');
  var lines = [];
  PORTAL_FORMS.forEach(function (f) {
    var url = '', fields = {}, err = '';
    try { url = formUrlV1_(f, true); fields = formFieldsV1_(f, true); }   // round 8b: null fields are looked for again; PR6: so are remembered failures
    catch (e) { err = String(e.message || e); }
    lines.push(f.key + '\n  url    : ' + (url || '(could not read)') +
      '\n  prefill: ' + (Object.keys(fields).filter(function (k) { return fields[k]; }).join(', ') || 'none found') +
      (err ? '\n  error  : ' + err : '') + (f.retired ? '\n  RETIRED: ' + f.retiredWhy : ''));
  });
  return noteV1_('FORM REGISTRY\n\n' + lines.join('\n\n') +
    '\n\nNothing was written to any form.');
}

/** Forgets the cached URLs and field ids. Run after a form is edited. */
function clearFormCache() {
  requireOwnerRunV1_('clearFormCache');
  var props = PropertiesService.getScriptProperties();
  PORTAL_FORMS.forEach(function (f) {
    props.deleteProperty('PORTAL_FORM_URL_' + f.key);
    props.deleteProperty('PORTAL_FORM_FIELDS_' + f.key);
    forgetFormFailV1_('url', f);       // PR6: and the remembered failures
    forgetFormFailV1_('fields', f);
  });
  return noteV1_('Form cache cleared. It rebuilds on the next page load.');
}

/** Logs and, when there is a UI, shows a message. Returns it either way. */
function noteV1_(msg) {
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) {}
  return msg;
}


/* ======================================================================
 * 50_Production.gs
 * ====================================================================== */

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


/* ======================================================================
 * 60_History.gs
 * ====================================================================== */

/**
 * Everything that was ever submitted, arranged newest first.
 *
 * The raw tabs are the archive and they stay exactly as they are. Nothing in
 * this file deletes a row, moves a row, overwrites a row, or decides that an
 * old submission no longer matters. It reads, groups, and orders.
 *
 * What it produces for one person:
 *
 *   CURRENT   the most recent submission of each kind, in full
 *   EARLIER   every submission before it, also in full, in order
 *
 * A submission is never summarised or trimmed on the way through. Every named
 * column that had a value in it comes out the other side with its own label,
 * because the whole point is that nothing gathered so far is lost.
 *
 * Two rows of the same kind on the same day are flagged as a possible
 * duplicate. Flagged, not removed. Which one is right is a judgement about a
 * personnel record and this code does not make it.
 */

/** The raw tabs a person's record is assembled from.
 *
 *  Columns are found by header, with a positional fallback for the tabs whose
 *  headers a form rewrote. `who` and `when` are structural; everything else
 *  is carried through as-is, so a column added to a form tomorrow appears in
 *  the record without this file changing. */
var PORTAL_SOURCES = [
  // One evaluation per shift is the model, so two for one shift is worth
  // raising even when they differ - the second is usually a correction and
  // somebody has to say which stands.
  { key: 'EVAL', tab: PORTAL.TAB.EVAL, title: 'Shift evaluation', oncePerDay: true,
    who:  { re: /^trainee/i,                    at: 2 },
    when: { re: /shift date|^timestamp|^date/i, at: 0 },
    by:   { re: /^(fto|evaluator|training officer)/i, at: 1 } },

  { key: 'REFLECT', tab: PORTAL.TAB.REFLECT, title: 'Self-reflection', oncePerDay: true,
    who:  { re: /^trainee|^your name|^name/i,   at: 1 },
    when: { re: /^timestamp|^date/i,            at: 0 },
    by:   null },

  // The positional fallback for `who` used to be column 3. On the live tab
  // column 3 is Role, not the trainee - the header is at column 4. Falling
  // back to a fixed position on a form-response tab is how a record ends up
  // attributed to "FTO" instead of to a person, so this one resolves by
  // header or not at all. `Reporter` is the live header and matched none of
  // the old patterns; it does now.
  { key: 'URGENT', tab: PORTAL.TAB.URGENT, title: 'Urgent concern',
    who:  { re: /^trainee/i,                          at: -1 },
    when: { re: /^timestamp|^date$|^date /i,          at: 0 },
    by:   { re: /^reporter|^your name|reported by/i,  at: 2 },
    restricted: true },

  { key: 'EVIDENCE', tab: PORTAL.TAB.EVIDENCE, title: 'Skill logged',
    who:  { re: /^trainee/i,                    at: -1 },
    when: { re: /event date|^timestamp|^date/i, at: -1 },
    by:   { re: /^(fto|logged by)/i,            at: -1 },
    groupBy: { re: /^skill$|^skill name/i,      at: -1 } },

  { key: 'SIGNOFF', tab: PORTAL.TAB.SIGNOFF, title: 'Sign-off',
    who:  { re: /^trainee/i,                    at: -1 },
    when: { re: /^(sign-?off )?date|^timestamp/i, at: -1 },
    by:   { re: /signed off by|approved by|decided by/i, at: -1 },
    groupBy: { re: /^skill$|^skill name/i,      at: -1 } },

  { key: 'COACHING', tab: PORTAL.TAB.COACHING, title: 'Coaching note',
    who:  { re: /^trainee/i,                    at: 1 },
    when: { re: /^date|^timestamp/i,            at: 0 },
    by:   { re: /^from/i,                       at: 2 } }
];

/** Column index by header pattern, falling back to a fixed position.
 *  Returns -1 when neither finds one, and callers treat that as "no column"
 *  rather than guessing at column A. */
function colIndexV1_(t, spec) {
  if (!spec) return -1;
  for (var i = 0; i < t.headers.length; i++) {
    if (t.headers[i] && spec.re.test(t.headers[i])) return i;
  }
  return spec.at >= 0 ? spec.at : -1;
}

var PORTAL_ACRONYMS = ['FTO','EMT','AEMT','EMS','ALS','BLS','ID','PCR','IV','IO',
                       'CPR','ECG','EKG','QA','QI','MD','NREMT'];

/** 'WHAT WENT WELL' reads as shouting in a record someone has to sit and
 *  read for twenty minutes. Sentence case, and acronyms keep their case. */
function labelForV1_(header) {
  return String(header || '').split(/\s+/).map(function (w, i) {
    var bare = w.replace(/[^A-Za-z]/g, '');
    if (bare && PORTAL_ACRONYMS.indexOf(bare.toUpperCase()) >= 0) return w.toUpperCase();
    var lower = w.toLowerCase();
    return i === 0 ? lower.charAt(0).toUpperCase() + lower.slice(1) : lower;
  }).join(' ');
}

/** A cell as a person would read it. Dates become dates; nothing is cut. */
function displayValueV1_(v) {
  if (v instanceof Date && !isNaN(v.getTime())) return v.toDateString();
  if (typeof v === 'number') return String(v);
  return String(v).replace(/\s+$/, '');
}

function dayKeyV1_(d) {
  return (d instanceof Date && !isNaN(d.getTime()))
    ? d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate() : '';
}

/** Every submission in one tab belonging to one person, newest first.
 *  Undated rows sort last rather than being dropped. */
function submissionsFromV1_(source, norm) {
  if (!norm) return [];                      // no name is nobody's: not the rows with a blank Trainee
  var t = readTabAllV1_(source.tab);
  if (!t.ok) return [];

  var whoIdx  = colIndexV1_(t, source.who);
  if (whoIdx < 0) return [];
  var whenIdx = colIndexV1_(t, source.when);
  var byIdx   = colIndexV1_(t, source.by);
  var grpIdx  = colIndexV1_(t, source.groupBy);
  // Phase 3b I3: a 19 SKILL EVIDENCE LOG row belongs to the person the tracker
  // counts it for (computeSkillMatrixV20_8_): the 90 PERSON REGISTRY TRAINEE
  // whose PERSON ID it carries (TYPE exactly 'TRAINEE', with a name, active or
  // not), else the name in its TRAINEE cell.
  var pidIdx = -1, byPid = null;
  if (source.key === 'EVIDENCE') {
    t.headers.forEach(function (h, ci) { if (pidIdx < 0 && /^person\s+id$/i.test(String(h || '').trim())) pidIdx = ci; });
    if (pidIdx >= 0) byPid = evidenceTraineeByPersonIdV1_();
  }

  var out = [];
  t.rows.forEach(function (r, i) {
    var owner = normNameV1_(r[whoIdx]);
    if (byPid) {
      var pid = String(r[pidIdx] == null ? '' : r[pidIdx]).trim();
      if (pid && byPid[pid]) owner = byPid[pid];
    }
    if (owner !== norm) return;
    var fields = [];
    t.headers.forEach(function (h, ci) {
      if (!h) return;
      if (ci === whoIdx || ci === whenIdx || ci === byIdx) return;
      var v = r[ci];
      if (v === '' || v === null || v === undefined) return;
      fields.push({ label: labelForV1_(h), value: displayValueV1_(v) });
    });
    out.push({
      key: source.key,
      source: source.title,
      tab: source.tab,
      row: realRowV1_(t, i),
      book: rowSourceV1_(t, i),
      when: whenIdx >= 0 ? asDateV1_(r[whenIdx]) : null,
      by: byIdx >= 0 ? String(r[byIdx] || '').trim() : '',
      group: grpIdx >= 0 ? String(r[grpIdx] || '').trim() : '',
      fields: fields
    });
  });

  out.sort(function (a, b) {
    if (a.when && b.when) return b.when - a.when;
    if (a.when) return -1;
    if (b.when) return 1;
    return b.row - a.row;
  });
  return out;
}

/** What makes two rows the SAME submission rather than two of them.
 *
 *  This used to be "same person, same day", and it was wrong enough to matter:
 *  it called 119 things duplicates on a real tracker. An FTO logging three
 *  reps of a skill across one shift produces three rows on one day, and that
 *  is the system working. A number that large is not a warning, it is noise,
 *  and noise is how a real duplicate gets ignored.
 *
 *  So: if the rows carry the id of the form response they came from, they are
 *  the same submission only when that id matches. Two different submissions
 *  are two different events however alike they look.
 *
 *  Phase 3b I7: one response id is not one row. The tracker writes a combined
 *  skills log (40_skills.gs writeSkillEventsBatchV20_1_) as one 19 row per
 *  skill tapped, per grid, times the reps typed, in one batch: each row has
 *  its own EVENT ID and TIMESTAMP and the same SOURCE RESPONSE ID. So the key
 *  is the response id AND the skill, and markCurrentV1_ raises a group only
 *  when its rows came from more than one write (responseWritesV1_).
 *
 *  Only where there is no id to go on does it fall back to content: same
 *  author, same day, every field identical. */
function dupKeyV1_(s, oncePerDay, byName) {
  // Some things happen once. An evaluation covers a shift, so two of them for
  // one shift is a correction and worth raising whatever they say. Skill
  // evidence is the opposite: three reps across one shift is three events.
  if (oncePerDay) {
    var day = dayKeyV1_(s.when);
    // Undated once-a-day rows must not all collapse onto DAY:| and flag each other.
    if (!day) return 'DAY:UNDATED:' + String(s.row);
    return 'DAY:' + (s.group || '') + '|' + day;
  }
  var id = responseIdOfV1_(s);
  if (id) return 'ID:' + id + '|' + (byName ? responseSkillNameOfV1_(s) : responseItemOfV1_(s));

  var parts = (s.fields || []).map(function (f) {
    return String(f.label).toLowerCase() + '=' +
           String(f.value == null ? '' : f.value).trim().toLowerCase();
  });
  parts.sort();
  return 'C:' + String(s.by || '').toLowerCase() + '|' + dayKeyV1_(s.when) + '|' + parts.join('|');
}

/** The value of the first field whose label matches, trimmed ('' if none). */
function fieldValueOfV1_(s, re) {
  var out = '';
  (s.fields || []).forEach(function (f) {
    if (!out && re.test(String(f.label))) out = String(f.value == null ? '' : f.value).trim();
  });
  return out;
}
/** The id of the form response a row was written from ('' if it has none). */
function responseIdOfV1_(s) {
  return fieldValueOfV1_(s, /^(source\s+)?response\s+id$/i);
}
/** Which item of a response a row is: its SKILL ID, else its skill (the
 *  group), lower case. Two rows of one response with different items are two
 *  parts of it, not two copies (I7). */
function responseItemOfV1_(s) {
  var id = fieldValueOfV1_(s, /^skill\s+id$/i);
  return skillItemKeyV1_(id || s.group || '');
}
/** A SKILL ID (or skill) as the duplicate rule compares it: any run of
 *  whitespace, a no-break space included, as one space, trimmed, lower case.
 *  JI11 (review JI8-SKILLID-NORM): evidenceMergeIndexV1_ keys a SKILL ID with
 *  this too, so 'SK 1' and 'SK  1' are one item there as they are here. */
function skillItemKeyV1_(v) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toLowerCase();
}
/** The skill a row records, by name (normNameV1_), for a response whose rows
 *  of that skill do not all carry a SKILL ID (PR6, review RV3BI-L2): keyed by
 *  id on one side and by name on the other, one skill was two keys and a
 *  second write of it was never raised. */
function responseSkillNameOfV1_(s) {
  return normNameV1_(s.group || '');
}

/** Phase 3b I7: rows written in ONE batch are this close together. The
 *  tracker builds every row of a response in one pass with no I/O between
 *  rows; on the production export the largest gap between consecutive rows of
 *  one response is 13 ms (the largest whole-response spread 21 ms). */
var PORTAL_ONE_WRITE_GAP_MS_V1 = 1000;

/** How many separate writes a group of rows with one response id and one
 *  item came from. Reps of a skill on one response are one write: many rows,
 *  their own EVENT IDs, TIMESTAMPs milliseconds apart. A second write of the
 *  same response is seen as (a) a gap of more than a second between
 *  consecutive TIMESTAMPs, or (b) one EVENT ID on two rows (a row copied).
 *  Rows with no TIMESTAMP add no write of their own. */
function responseWritesV1_(rows) {
  // PR6 (review RV3BI-L2): time tells writes apart only when every row has a
  // TIMESTAMP. A group with an undated row cannot be told from reps of one
  // write, so it is raised, as it was before I7.
  var undated = rows.some(function (s) { return !(s.when instanceof Date && !isNaN(s.when.getTime())); });
  if (rows.length > 1 && undated) return 2;
  var seenId = Object.create(null), copied = false;
  rows.forEach(function (s) {
    var e = fieldValueOfV1_(s, /^event\s+id$/i);
    if (!e) return;
    if (seenId[e]) copied = true;
    seenId[e] = true;
  });
  var times = rows.map(function (s) {
    return (s.when instanceof Date && !isNaN(s.when.getTime())) ? s.when.getTime() : null;
  }).filter(function (t) { return t !== null; }).sort(function (a, b) { return a - b; });
  var writes = times.length ? 1 : 0;
  for (var i = 1; i < times.length; i++) {
    if (times[i] - times[i - 1] > PORTAL_ONE_WRITE_GAP_MS_V1) writes++;
  }
  if (!writes && rows.length) writes = 1;
  return copied ? Math.max(writes, 2) : writes;
}

/** Marks the newest of each group as current, everything else as earlier, and
 *  true duplicates as duplicates. Nothing is removed. */
function markCurrentV1_(list, grouped, oncePerDay) {
  var seen = Object.create(null), byKey = Object.create(null);
  // PR6 (review RV3BI-L2): the skills (by name) of each response that have a
  // row with no SKILL ID; every row of such a skill in that response is keyed
  // by the skill's name, so one skill is one key.
  var blankId = Object.create(null);   // no prototype (P11)
  if (!oncePerDay) {
    list.forEach(function (s) {
      var rid = responseIdOfV1_(s);
      if (rid && !fieldValueOfV1_(s, /^skill\s+id$/i)) blankId[rid + '|' + responseSkillNameOfV1_(s)] = true;
    });
  }
  list.forEach(function (s) {
    var g = grouped ? (s.group || '(unnamed)') : '*';
    s.current = !seen[g];
    seen[g] = true;
    var rid0 = oncePerDay ? '' : responseIdOfV1_(s);
    var byName = !!(rid0 && blankId[rid0 + '|' + responseSkillNameOfV1_(s)]);
    s.dupKey = dupKeyV1_(s, oncePerDay, byName);
    // A settlement filed under the key this row had before (by SKILL ID) still counts.
    s.altDupKey = byName ? dupKeyV1_(s, oncePerDay, false) : '';
    // A settlement filed before I7 is keyed by the response id alone; it still
    // speaks for every row of that response (recordForV1_, duplicateSubmissionsV1_).
    var rid = oncePerDay ? '' : responseIdOfV1_(s);
    s.legacyDupKey = rid ? 'ID:' + rid : '';
    (byKey[s.dupKey] = byKey[s.dupKey] || []).push(s);
  });
  Object.keys(byKey).forEach(function (k) {
    var rows = byKey[k];
    var dup = rows.length > 1 && (k.indexOf('ID:') !== 0 || responseWritesV1_(rows) > 1);
    rows.forEach(function (s) { s.possibleDuplicate = dup; });
  });
  return list;
}

/** Whether a flagged row's pair has been settled: under its key, or (I7)
 *  under the response-id-only key a settlement before I7 was filed with. */
function settledForV1_(settled, name, tab, s) {
  if (settled[settlementIdV1_(name, tab, s.dupKey)]) return true;
  if (s.altDupKey && s.altDupKey !== s.dupKey && settled[settlementIdV1_(name, tab, s.altDupKey)]) return true;
  return !!(s.legacyDupKey && settled[settlementIdV1_(name, tab, s.legacyDupKey)]);
}

/** PR6 (review RV3BI-N1): the Settle key of a whole response written twice. */
function responseGroupKeyV1_(rid) { return 'RESP:' + rid; }

/** Why Settle raises a key, in the words the Division reads. */
function dupWhyV1_(key) {
  var k = String(key);
  if (k.indexOf('ID:') === 0 || k.indexOf('RESP:') === 0) return 'the SAME form response, written twice';
  if (k.indexOf('DAY:') === 0) return 'two of these for one day, and there should be one';
  return 'identical in every field, same author, same day';
}

function whenTextV1_(d) {
  return (d instanceof Date && !isNaN(d.getTime())) ? d.toDateString() : 'no date recorded';
}

/** One person's whole record: what is current, and everything before it.
 *  `only` restricts which sources are read, which is how the Medical Director
 *  gets urgent concerns and nothing else. */
function recordForV1_(name, only) {
  var norm = normNameV1_(name);
  var sections = [], timeline = [], total = 0, duplicates = 0;
  var settled = settledDuplicateKeysV1_();

  PORTAL_SOURCES.forEach(function (src) {
    if (only && only.indexOf(src.key) < 0) return;
    var list = markCurrentV1_(submissionsFromV1_(src, norm), !!src.groupBy, !!src.oncePerDay);
    if (!list.length) return;
    total += list.length;

    list.forEach(function (s) {
      if (!s.possibleDuplicate) return;
      if (settledForV1_(settled, name, src.tab, s)) {
        s.possibleDuplicate = false;
        s.settledDuplicate = true;
      }
    });

    var current = list.filter(function (s) { return s.current; });
    var earlier = list.filter(function (s) { return !s.current; });
    duplicates += list.filter(function (s) { return s.possibleDuplicate; }).length;

    sections.push({
      key: src.key,
      title: src.title,
      grouped: !!src.groupBy,
      count: list.length,
      newest: list[0].when ? whenTextV1_(list[0].when) : '',
      newestAgo: daysAgoTextV1_(list[0].when),
      current: current.map(shapeV1_),
      earlier: earlier.map(shapeV1_)
    });

    list.forEach(function (s) { timeline.push(shapeV1_(s)); });
  });

  timeline.sort(function (a, b) {
    if (a.at && b.at) return b.at - a.at;
    if (a.at) return -1;
    if (b.at) return 1;
    return 0;
  });
  timeline.forEach(function (s) { delete s.at; });

  return {
    name: String(name || ''),
    sections: sections,
    timeline: timeline,
    total: total,
    duplicates: duplicates
  };
}

function shapeV1_(s) {
  return {
    key: s.key, source: s.source, tab: s.tab, row: s.row, book: s.book || '',
    when: whenTextV1_(s.when), ago: daysAgoTextV1_(s.when),
    at: s.when instanceof Date && !isNaN(s.when.getTime()) ? s.when.getTime() : 0,
    by: s.by, group: s.group,
    current: !!s.current, possibleDuplicate: !!s.possibleDuplicate,
    settledDuplicate: !!s.settledDuplicate,
    fields: s.fields
  };
}

/** How fresh is each kind of submission for one person. This is the
 *  at-a-glance form of the same question: what is the current state. */
function freshnessForV1_(name) {
  var norm = normNameV1_(name);
  return PORTAL_SOURCES.filter(function (s) { return !s.restricted; })
    .map(function (src) {
      var list = submissionsFromV1_(src, norm);
      return { key: src.key, title: src.title, count: list.length,
               ago: list.length ? daysAgoTextV1_(list[0].when) : 'never',
               when: list.length ? whenTextV1_(list[0].when) : '' };
    });
}

/** Which sources a role may read of another person's record. Returning a
 *  list rather than a yes or no is what lets the Medical Director open a
 *  record at all without seeing routine training detail. */
function recordScopeV1_(viewer, name) {
  var norm = normNameV1_(name);
  var all = PORTAL_SOURCES.map(function (s) { return s.key; });
  if (!norm) return null;                    // no name: no record to open

  if (viewer.role === PORTAL.ROLE.DIVISION) return all;

  if (viewer.role === PORTAL.ROLE.TRAINEE) {
    return normNameV1_(viewer.traineeName) === norm ? all : null;
  }
  if (viewer.role === PORTAL.ROLE.FTO) {
    // Phase 3b I2: only through the row rule K1 picks. With one active row of
    // the name, a cleared or closed row naming this officer grants nothing;
    // with none, any row of the name (as before); with more than one, any
    // active row (and the record is then the K1 notice only, recordV1).
    var k = traineeK1V1_(name);
    var through = k.ambiguous ? k.active : (k.rec ? [k.rec] : k.rows);
    var mine = through.filter(function (t) { return sameNameV1_(t.fto, viewer.name); });
    return mine.length ? all : null;
  }
  if (viewer.role === PORTAL.ROLE.MEDICAL) {
    // Urgent concerns always. The shift evaluations too, but only for a
    // trainee with an item open on 12 DECISION QUEUE that is routed to the
    // Medical Director, who has to see the evaluation that raised it to
    // decide it, and nothing more of routine training detail than that.
    var scope = ['URGENT'];
    if (medicalOpenItemTraineesV1_()[norm]) scope.push('EVAL');
    return scope;
  }

  // A supervisor gets situational awareness on their shift, not a training
  // record. That was the rule before this file existed and it does not change
  // because a new screen made it convenient.
  return null;
}

/* ---------------- where two submissions compete ---------------- */

/** Every place two submissions of the same kind landed on the same day, for
 *  everyone still active. This is the list of decisions to make, not a list
 *  of rows to delete: both halves of every pair stay exactly where they are.
 *
 *  Read only in every mode. */
function duplicateSubmissionsV1_() {
  var settled = settledDuplicateKeysV1_();
  var out = [];
  // One name, one look: a name on two active rows (K1) is read once, not once
  // per row - its records cannot be told apart, so listing them twice adds nothing.
  var done = Object.create(null);
  traineesV1_().filter(function (t) { return !t.closed; }).forEach(function (t) {
    if (done[t.norm]) return;
    done[t.norm] = true;
    // PR6 (review RV3BI-N2): for a name on two active rows, the item carries
    // the K1 caution; the page shows it and offers no settle buttons.
    var caution = k1CautionV1_(traineeK1V1_(t.name));
    PORTAL_SOURCES.forEach(function (src) {
      var list = markCurrentV1_(submissionsFromV1_(src, t.norm), !!src.groupBy, !!src.oncePerDay);
      var byKey = Object.create(null);
      list.forEach(function (s) {
        if (!s.possibleDuplicate) return;
        if (settledForV1_(settled, t.name, src.tab, s)) return;
        var k = s.dupKey;
        (byKey[k] = byKey[k] || []).push(s);
      });
      // PR6 (review RV3BI-N1): a response written twice is ONE item listing
      // the skills it doubled ('RESP:<response id>'), settled once. The keys
      // stay one per skill: the settlement writes one PORTAL SETTLEMENTS row
      // per key, together under the lock, and the record's flags read them
      // as before. A response with one doubled skill keeps its own key.
      var groups = Object.create(null), order = [];   // no prototype (P11)
      Object.keys(byKey).forEach(function (k) {
        var rid = k.indexOf('ID:') === 0 ? responseIdOfV1_(byKey[k][0]) : '';
        var g = rid ? 'R|' + rid : 'K|' + k;
        if (!groups[g]) { groups[g] = { rid: rid, keys: [] }; order.push(g); }
        groups[g].keys.push(k);
      });
      order.forEach(function (g) {
        var keys = groups[g].keys, item;
        if (keys.length === 1) {
          var pair = byKey[keys[0]];
          item = {
            trainee: t.name, source: src.title, tab: src.tab, dupKey: keys[0],
            group: pair[0].group || '', when: whenTextV1_(pair[0].when),
            why: dupWhyV1_(keys[0]),
            count: pair.length, rows: pair.map(function (s) { return s.row; })
          };
        } else {
          var rows = [], skills = [];
          keys.forEach(function (k) {
            skills.push(byKey[k][0].group || '');
            byKey[k].forEach(function (s) { rows.push(s); });
          });
          var key = responseGroupKeyV1_(groups[g].rid);
          item = {
            trainee: t.name, source: src.title, tab: src.tab, dupKey: key,
            group: skills.join(', '), when: whenTextV1_(rows[0].when),
            why: dupWhyV1_(key),
            count: rows.length, rows: rows.map(function (s) { return s.row; }),
            keys: keys, skills: skills
          };
        }
        if (caution) { item.ambiguous = true; item.caution = caution; }
        out.push(item);
      });
    });
  });
  return out;
}

/** The same thing as a report you can read in the script editor, for when the
 *  question is "where do I need to make a call" rather than "show me Jamie". */
function duplicateSubmissionsReport() {
  requireOwnerRunV1_('duplicateSubmissionsReport');
  var dupes = duplicateSubmissionsV1_();
  if (!dupes.length) {
    return noteV1_('No two submissions of the same kind landed on the same day ' +
      'for anyone currently active. Nothing to decide.');
  }
  var lines = ['POSSIBLE DUPLICATE SUBMISSIONS  (read only, nothing was changed)', ''];
  dupes.forEach(function (d) {
    lines.push(d.trainee + '  —  ' + d.source + (d.group ? ' (' + d.group + ')' : ''));
    lines.push('  ' + d.when + '   ' + d.count + ' rows   ' +
      d.why);
    lines.push('  ' + d.tab + ' rows ' + d.rows.join(', '));
    lines.push('');
  });
  lines.push('An evaluation covers a shift, so two for one shift is raised whatever');
  lines.push('they say. Skill evidence is the opposite: three reps across one shift');
  lines.push('are three events, and only a response written twice is a duplicate.');
  lines.push('');
  lines.push('Both halves of every pair are still on file and both are shown in');
  lines.push('the portal. Which one stands is a decision about a personnel');
  lines.push('record, so nothing here makes it for you.');
  return noteV1_(lines.join('\n'));
}


/* ======================================================================
 * 70_Backfill.gs
 * ====================================================================== */

/**
 * The responses that never made it into a tab.
 *
 * A Google Form keeps every response whether or not anything is listening.
 * When a form has no submit trigger bound to it, the answers are still there
 * — they are simply sitting in the form instead of in the tracker. The
 * combined skills log is in exactly that state and has sixteen of them.
 *
 * This file finds them, shows you what they say, and can put them where they
 * were always meant to go. Three rules govern it:
 *
 *   1. A preview writes nothing, in any mode. You see the whole plan first.
 *   2. Writing refuses outside STAGING, so the sandbox proves it before the
 *      live tracker is ever considered.
 *   3. Nothing is dropped to make the shape fit. An answer this code cannot
 *      map to a column is written into the notes column with its question
 *      attached, and if there is nowhere to put it the response is refused
 *      rather than written incomplete.
 *
 * Re-running is safe. Every row carries the form response id it came from and
 * a response already present is skipped, so a second run adds nothing.
 */

/** Question titles that mean the same thing as a column but do not read the
 *  same. Left side is what a form asks, right side is the column it belongs
 *  in. Matching is done on letters and digits only, so case, punctuation and
 *  spacing never matter. */
var PORTAL_ANSWER_ALIASES = {
  'FTONAME':            'FTO',
  'YOURNAME':           'FTO',
  'EVALUATORNAME':      'FTO',
  'TRAININGOFFICER':    'FTO',
  'TRAINEENAME':        'TRAINEE',
  'WHICHTRAINEE':       'TRAINEE',
  'DATEOFEVENT':        'EVENT DATE',
  'SHIFTDATE':          'EVENT DATE',
  'DATE':               'EVENT DATE',
  'SKILLPERFORMED':     'SKILL',
  'WHICHSKILL':         'SKILL',
  'LEVELOFASSISTANCE':  'STAGE',
  'PROMPTINGLEVEL':     'STAGE',
  'RESULT':             'OUTCOME',
  'WASITSUCCESSFUL':    'OUTCOME',
  'COMMENTS':           'NOTE',
  'NOTES':              'NOTE',
  'ADDITIONALCOMMENTS': 'NOTE'
};

function bareV1_(s) { return String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, ''); }

/** The column a question belongs in, or '' when nothing matches. */
function columnForAnswerV1_(question, headers) {
  var q = bareV1_(question);
  if (!q) return '';
  for (var i = 0; i < headers.length; i++) {
    if (headers[i] && bareV1_(headers[i]) === q) return headers[i];
  }
  var alias = PORTAL_ANSWER_ALIASES[q];
  if (!alias) return '';
  for (var j = 0; j < headers.length; j++) {
    if (headers[j] && bareV1_(headers[j]) === bareV1_(alias)) return headers[j];
  }
  return '';
}

/** Every response on one form, oldest first, as plain data. Read only. */
function formResponsesV1_(entry) {
  var form = FormApp.openById(entry.id);
  return form.getResponses().map(function (r) {
    var answers = [];
    r.getItemResponses().forEach(function (ir) {
      var v = ir.getResponse();
      if (v === null || v === undefined || v === '') return;
      answers.push({
        question: String(ir.getItem().getTitle() || ''),
        value: (v instanceof Array) ? v.join(', ') : String(v)
      });
    });
    var who = '';
    try { who = String(r.getRespondentEmail() || ''); } catch (e) { who = ''; }
    return { id: String(r.getId()), at: r.getTimestamp(), email: who, answers: answers };
  });
}

/** Which column on the destination tab holds the id of the response a row
 *  came from. Without one there is no way to tell a re-run from a duplicate,
 *  so the plan stops rather than risk writing the same evidence twice. */
function responseIdColumnV1_(t) {
  for (var i = 0; i < t.headers.length; i++) {
    if (t.headers[i] && /SOURCE RESPONSE ID|RESPONSE ID/i.test(t.headers[i])) return t.headers[i];
  }
  return '';
}

function notesColumnV1_(t) {
  for (var i = 0; i < t.headers.length; i++) {
    if (t.headers[i] && /^(NOTE|NOTES|COMMENT|COMMENTS|DETAIL|WHAT HAPPENED)/i.test(t.headers[i])) {
      return t.headers[i];
    }
  }
  return '';
}

/** What backfilling one form would do. Builds every row in full and returns
 *  it. Writes nothing, in any mode. */
function backfillPlanV1_(entry) {
  var plan = { key: entry.key, title: entry.title, dest: entry.landsIn || '',
               total: 0, present: 0, missing: [], blocked: [], problem: '' };

  if (!entry.landsIn) { plan.problem = 'This form has no destination tab, so there is nowhere to put its responses.'; return plan; }

  var t = readTabV1_(entry.landsIn);
  if (!t.ok) { plan.problem = 'The tab ' + entry.landsIn + ' is not in this spreadsheet.'; return plan; }

  var idCol = responseIdColumnV1_(t);
  if (!idCol) {
    plan.problem = entry.landsIn + ' has no response id column, so a second run ' +
      'could not tell an already-imported response from a new one. Nothing will be written.';
    return plan;
  }
  var noteCol = notesColumnV1_(t);

  var seen = {};
  t.rows.forEach(function (r) {
    var v = String(r[t.col[idCol.toUpperCase()]] || '').trim();
    if (v) seen[v] = true;
  });

  var responses;
  try { responses = formResponsesV1_(entry); }
  catch (e) { plan.problem = 'Could not read the form: ' + (e.message || e); return plan; }

  plan.total = responses.length;

  responses.forEach(function (resp) {
    if (seen[resp.id]) { plan.present++; return; }

    var mapped = {}, spare = [];
    resp.answers.forEach(function (a) {
      var col = columnForAnswerV1_(a.question, t.headers);
      if (!col) { spare.push(a); return; }
      // A question that belongs in the notes column goes in as it was
      // written. Only an answer with no column of its own carries its
      // question with it, because there the question is the label.
      mapped[col] = (col === noteCol && mapped[col])
        ? (mapped[col] + '\n' + a.value) : a.value;
    });

    // Everything that did not land in a column of its own goes into the notes
    // column with its question attached. Losing an answer to make the shape
    // fit is the one thing this must not do.
    var extra = spare.map(function (a) { return a.question + ': ' + a.value; }).join('\n');
    if (extra && !noteCol) {
      plan.blocked.push({ id: resp.id, at: resp.at, why:
        entry.landsIn + ' has no notes column, and ' + spare.length +
        ' answer(s) have nowhere to go. Add a NOTE column or these stay in the form.',
        answers: resp.answers });
      return;
    }
    if (extra) {
      mapped[noteCol] = mapped[noteCol] ? (mapped[noteCol] + '\n' + extra) : extra;
    }
    mapped[idCol] = resp.id;

    plan.missing.push({
      id: resp.id,
      at: resp.at,
      email: resp.email,
      mapped: mapped,
      unmappedCount: spare.length,
      row: t.headers.map(function (h) {
        if (!h) return '';
        var v = mapped[h];
        return v === undefined ? '' : clean_(v);
      })
    });
  });

  return plan;
}

/** Every form's plan. Read only. */
function backfillPlanAllV1_() {
  return PORTAL_FORMS.filter(function (f) { return f.landsIn; })
    .map(function (f) { return backfillPlanV1_(f); });
}

/** What would be imported, and what would not. Writes nothing, in any mode,
 *  so this is safe to run against the live tracker. */
function backfillPreview() {
  requireOwnerRunV1_('backfillPreview');
  var plans = backfillPlanAllV1_();
  var lines = ['BACKFILL PREVIEW  (read only, nothing was written)', '',
               'Target : ' + safeTargetNameV1_(),
               'Mode   : ' + safeModeV1_() +
                 (mayWriteV1_() ? '  writes allowed' : '  READ ONLY, nothing can be written'), ''];
  var totalMissing = 0, totalBlocked = 0;

  plans.forEach(function (p) {
    lines.push(p.title + '  (' + p.key + ')');
    if (p.problem) { lines.push('  cannot import: ' + p.problem); lines.push(''); return; }
    lines.push('  responses on the form : ' + p.total);
    lines.push('  already in ' + p.dest + ' : ' + p.present);
    lines.push('  would be added        : ' + p.missing.length);
    if (p.blocked.length) lines.push('  would be REFUSED      : ' + p.blocked.length);
    totalMissing += p.missing.length;
    totalBlocked += p.blocked.length;

    p.missing.slice(0, 5).forEach(function (m) {
      lines.push('    ' + (m.at ? m.at.toDateString() : 'no date') + '  ' +
        (m.mapped['TRAINEE'] || m.mapped['Trainee'] || '(no trainee named)') +
        (m.unmappedCount ? '   ' + m.unmappedCount + ' answer(s) into notes' : ''));
    });
    if (p.missing.length > 5) lines.push('    ... and ' + (p.missing.length - 5) + ' more');
    p.blocked.forEach(function (b) { lines.push('    REFUSED  ' + b.why); });
    lines.push('');
  });

  lines.push('---');
  lines.push(totalMissing + ' response(s) would be added, ' + totalBlocked + ' refused.');
  lines.push('');
  if (!mayWriteV1_()) {
    lines.push('This portal is in ' + safeModeV1_() + ' mode and will not write. To try the');
    lines.push('import for real, run pointAtStaging() and then backfillIntoStaging().');
  } else {
    lines.push('Run backfillIntoStaging() to write these into the sandbox.');
  }
  return noteV1_(lines.join('\n'));
}

function safeTargetNameV1_() {
  try { return targetBookV1_().getName(); } catch (e) { return '(not pointed anywhere)'; }
}

/** Writes the missing responses in. Refuses outside STAGING.
 *
 *  Idempotent: a response already carrying its id in the destination tab is
 *  skipped, so running this twice adds nothing the second time. */
function backfillIntoStaging() {
  requireOwnerRunV1_('backfillIntoStaging');
  requireStagingV1_('import historical form responses');

  var plans = backfillPlanAllV1_();
  var lines = ['BACKFILL', '', 'Target : ' + safeTargetNameV1_(), ''];
  var written = 0, refused = 0;

  plans.forEach(function (p) {
    if (p.problem) { lines.push(p.title + ' : skipped — ' + p.problem); return; }
    if (!p.missing.length && !p.blocked.length) {
      lines.push(p.title + ' : nothing to add (' + p.present + ' already in ' + p.dest + ')');
      return;
    }
    var sh = targetBookV1_().getSheetByName(p.dest);
    if (!sh) { lines.push(p.title + ' : skipped — ' + p.dest + ' disappeared'); return; }

    p.missing.forEach(function (m) { sh.appendRow(m.row); written++; });
    refused += p.blocked.length;
    lines.push(p.title + ' : ' + p.missing.length + ' added to ' + p.dest +
      (p.blocked.length ? ', ' + p.blocked.length + ' refused' : ''));
    p.blocked.forEach(function (b) { lines.push('    REFUSED  ' + b.why); });
  });

  forgetTabsV1_();
  auditV1_('BACKFILL', whoIsAskingV1_(), written + ' rows written, ' + refused + ' refused');

  lines.push('');
  lines.push(written + ' row(s) written, ' + refused + ' refused.');
  lines.push('Every row carries the form response id it came from, so running');
  lines.push('this again adds nothing.');
  return noteV1_(lines.join('\n'));
}


/* ======================================================================
 * 80_Import.gs
 * ====================================================================== */

/**
 * A production write, and the way back out of it.
 *
 * Almost everything else here refuses to touch the live tracker. This does
 * not, and that is the whole reason it lives in its own file with its own
 * gate. 96_Roster.gs is the only other one, and it uses this same gate.
 *
 * WHAT IT DOES
 *   Appends form responses that never reached a tab. Additive only. It never
 *   edits a cell that already has a value, never deletes a row, never touches
 *   the trainee master, the validation queue, or any decision column.
 *
 * WHAT STOPS IT
 *   A script property whose value must be the id of the spreadsheet it is
 *   about to write to. Not "YES", not "true" - the id itself, typed by hand.
 *   A confirmation left over from the sandbox therefore cannot fire against
 *   production, because it names the wrong book.
 *
 * HOW IT COMES BACK OUT
 *   Every run writes a manifest to PORTAL BACKFILL LOG: which response went
 *   into which row, and what the sheet's row count was before and after.
 *   undoLastBackfill() re-reads each of those rows, checks it still carries
 *   the response id the manifest says it should, and removes only those. If
 *   one row does not match, nothing is deleted at all.
 */

var PORTAL_BACKFILL_CONFIRM = 'PORTAL_BACKFILL_CONFIRM';
var PORTAL_BACKFILL_LOG = 'PORTAL BACKFILL LOG';

/** The before picture. Writes nothing, in any mode, against any book.
 *  This is the thing to run first and to keep. */
function backfillBeforeAndAfter() {
  requireOwnerRunV1_('backfillBeforeAndAfter');
  var plans = backfillPlanAllV1_().filter(function (p) {
    return p.missing.length || p.blocked.length || p.problem; });

  var lines = ['BEFORE AND AFTER  (nothing has been written)', '',
    'Target : ' + safeTargetNameV1_(),
    'Id     : ' + safeTargetIdV1_(),
    'Mode   : ' + safeModeV1_(),
    'Run by : ' + (whoIsAskingV1_() || 'Google is not naming this account'),
    ''];

  if (!plans.length) {
    lines.push('Every response on every registered form is already in the tracker.');
    lines.push('There is nothing to import.');
    return noteV1_(lines.join('\n'));
  }

  plans.forEach(function (p) {
    lines.push('=======================================================');
    lines.push(p.title + '  (' + p.key + ')');
    lines.push('=======================================================');
    if (p.problem) { lines.push('CANNOT IMPORT: ' + p.problem); lines.push(''); return; }

    var t = readTabV1_(p.dest);
    lines.push('');
    lines.push('BEFORE');
    lines.push('  ' + p.dest + ' holds ' + t.rows.length + ' rows');
    lines.push('  ' + p.present + ' of the form\'s ' + p.total + ' responses are already among them');
    lines.push('');
    lines.push('WOULD BE ADDED  (' + p.missing.length + ' rows, appended at the bottom)');
    p.missing.forEach(function (m, i) {
      lines.push('  ' + (i + 1) + '.  ' + (m.at ? m.at.toDateString() : 'no date') +
                 '   response ' + m.id);
      t.headers.forEach(function (h, ci) {
        if (!h) return;
        var v = m.row[ci];
        if (v === '' || v === undefined) return;
        lines.push('        ' + labelForV1_(h) + ': ' + String(v).replace(/\n/g, ' / '));
      });
    });

    if (p.blocked.length) {
      lines.push('');
      lines.push('WOULD BE REFUSED  (' + p.blocked.length + ')');
      p.blocked.forEach(function (b) {
        lines.push('  ' + b.id + '  ' + b.why);
        b.answers.forEach(function (a) { lines.push('        ' + a.question + ': ' + a.value); });
      });
    }

    lines.push('');
    lines.push('AFTER');
    lines.push('  ' + p.dest + ' would hold ' + (t.rows.length + p.missing.length) + ' rows');
    lines.push('  nothing already in it would be changed or removed');
    lines.push('');
  });

  lines.push('=======================================================');
  lines.push('To do it, set the script property');
  lines.push('');
  lines.push('  ' + PORTAL_BACKFILL_CONFIRM + ' = ' +
             confirmCodeForV1_(safeTargetIdV1_(), plans));
  lines.push('');
  lines.push('and run runBackfillForReal().');
  lines.push('');
  lines.push('That code authorises exactly the changes above and nothing else.');
  lines.push('If anything about them changes, so does the code.');
  return noteV1_(lines.join('\n'));
}

function safeTargetIdV1_() { try { return targetIdV1_(); } catch (e) { return '(not set)'; } }

/** Letters and digits with nothing ambiguous in them: no O against 0, no I
 *  against 1. A code someone reads off one screen and types into another. */
var PORTAL_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function shortCodeV1_(text) {
  var s = String(text), h = 0x811c9dc5;
  for (var i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  var out = '', n = h;
  for (var j = 0; j < 6; j++) {
    out += PORTAL_CODE_ALPHABET.charAt(n % PORTAL_CODE_ALPHABET.length);
    n = Math.floor(n / PORTAL_CODE_ALPHABET.length);
    if (!n) n = h >>> (j + 1);
  }
  return out.slice(0, 4) + '-' + out.slice(4);
}

/** The code that authorises ONE set of changes to ONE spreadsheet.
 *
 *  It is derived from the target and from what is about to be written, so it
 *  cannot be confused with a spreadsheet address, cannot be left over from
 *  another book, and cannot approve a different set of changes than the one
 *  you were shown. Change the plan and the code changes with it. */
function confirmCodeForV1_(id, plans) {
  var parts = [id];
  (plans || []).forEach(function (p) {
    parts.push(String(p.tab || p.dest || ''));
    parts.push(String(p.source || p.key || ''));
    parts.push(String((p.missing || []).length));
    (p.missing || []).forEach(function (m) { parts.push(String(m.id || m.key || '')); });
  });
  return shortCodeV1_(parts.join('|'));
}

/** The gate.
 *
 *  Accepts the code from the preview, which is what the preview tells you to
 *  use. Also still accepts the id of the spreadsheet being written to, so a
 *  confirmation set before codes existed keeps working. Nothing else. */
function requireImportAuthorityV1_(expectedCode) {
  var id = targetIdV1_();
  var raw = String(PropertiesService.getScriptProperties()
    .getProperty(PORTAL_BACKFILL_CONFIRM) || '').trim();
  var asCode = raw.toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (expectedCode && asCode === expectedCode) return id;

  var confirm = spreadsheetIdFromV1_(raw);

  if (!raw) {
    throw new Error('Refusing to write.\n\n' +
      'Set the script property ' + PORTAL_BACKFILL_CONFIRM + ' to\n  ' +
      (expectedCode || id) + '\n\n' +
      (expectedCode
        ? 'That is the code for exactly the changes you were just shown. Run\n' +
          'the preview again if you have lost it.'
        : 'Run the preview first to see what this would do.'));
  }
  if (confirm !== id) {
    var others = [];
    try { others = otherBookIdsV1_(); } catch (e) { others = []; }
    var isASource = others.indexOf(confirm) >= 0;
    var looksLikeAnId = confirm && confirm.length > 12;

    throw new Error('Refusing to write.\n\n' +
      PORTAL_BACKFILL_CONFIRM + ' holds\n  ' + raw + '\n\n' +
      (isASource
        ? 'That is one of the spreadsheets in ' + PORTAL_OTHER_IDS_PROPERTY + ', which\n' +
          'is READ FROM. This confirmation is for what gets WRITTEN TO.\n\n'
        : looksLikeAnId
          ? 'That is not the spreadsheet this portal writes to, which is\n  ' + id +
            '\n  ' + safeTargetNameV1_() + '\n\n'
          : 'That is not a code this portal issued.\n\n') +
      'Set ' + PORTAL_BACKFILL_CONFIRM + ' to\n  ' + (expectedCode || id) + '\n\n' +
      (expectedCode
        ? 'That is the code for exactly the changes you were just shown, and it\n' +
          'authorises those and nothing else. Run the preview again if you have\n' +
          'lost it.'
        : 'Run the preview first to see what this would do.'));
  }
  return id;
}

/** Imports the responses that never reached a tab, for real.
 *
 *  Refuses unless the confirmation names this exact spreadsheet. Refuses if
 *  any response cannot be placed in full, because a half-imported record is
 *  worse than one still sitting in the form. */
function runBackfillForReal() {
  requireOwnerRunV1_('runBackfillForReal');
  // What would happen is worked out FIRST. It writes nothing, and it means
  // "there is nothing to do" never arrives dressed up as a problem with the
  // confirmation.
  var plans = backfillPlanAllV1_();
  var due = plans.reduce(function (n, p) { return n + p.missing.length; }, 0);
  if (!due && !plans.some(function (p) { return p.blocked.length; })) {
    return noteV1_('Nothing to import. Every response is already in the tracker.');
  }

  var code = confirmCodeForV1_(safeTargetIdV1_(), plans);
  var id = requireImportAuthorityV1_(code);

  var blocked = plans.reduce(function (n, p) { return n + p.blocked.length; }, 0);
  if (blocked) {
    throw new Error('Refusing to write. ' + blocked + ' response(s) have answers ' +
      'with nowhere to go, and importing the rest would leave the record ' +
      'half done. Run backfillBeforeAndAfter() to see which, add the column ' +
      'they need, then run this again.');
  }
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  var manifest = [], report = ['BACKFILL COMPLETE', '',
    'Target : ' + safeTargetNameV1_(), 'Id     : ' + id,
    'When   : ' + stamp,
    'Run by : ' + (whoIsAskingV1_() || 'unidentified'), ''];

  plans.forEach(function (p) {
    if (p.problem || !p.missing.length) return;
    var sh = targetBookV1_().getSheetByName(p.dest);
    if (!sh) { report.push(p.title + ' : SKIPPED, ' + p.dest + ' is not there'); return; }

    var beforeRows = sh.getLastRow();
    p.missing.forEach(function (m) {
      sh.appendRow(m.row);
      manifest.push([stamp, p.dest, sh.getLastRow(), m.id, p.key,
                     whoIsAskingV1_() || 'unidentified', PORTAL.VERSION, code]);
    });
    var afterRows = sh.getLastRow();

    report.push(p.title);
    report.push('  tab            : ' + p.dest);
    report.push('  rows before    : ' + beforeRows);
    report.push('  rows added     : ' + p.missing.length);
    report.push('  rows after     : ' + afterRows);
    report.push('  added at rows  : ' + (beforeRows + 1) + ' to ' + afterRows);
    report.push('  response ids   : ' + p.missing.map(function (m) { return m.id; }).join(', '));
    report.push('');
  });

  writeManifestV1_(manifest);
  forgetTabsV1_();

  report.push('Nothing already in the tracker was changed or removed. Every row');
  report.push('added carries the form response id it came from, so running this');
  report.push('again adds nothing.');
  report.push('');
  report.push('To reverse it: undoLastBackfill(). It checks every row still');
  report.push('carries the id the manifest says before removing anything.');
  return noteV1_(report.join('\n'));
}

/** The rollback manifest. Its own tab, created if missing, appended to only. */
function writeManifestV1_(rows) {
  if (!rows.length) return;
  var book = targetBookV1_();
  var sh = book.getSheetByName(PORTAL_BACKFILL_LOG);
  if (!sh) {
    sh = book.insertSheet(PORTAL_BACKFILL_LOG);
    sh.getRange(1, 1).setValue(
      'Rollback manifest for imported form responses. Do not edit or sort this tab.')
      .setFontWeight('bold');
    sh.getRange(PORTAL.HEADER_ROW, 1, 1, 8)
      .setValues([['RUN', 'TAB', 'ROW', 'RESPONSE ID', 'FORM', 'BY', 'VERSION', 'CODE']])
      .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
    sh.setFrozenRows(PORTAL.HEADER_ROW);
  }
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 8).setValues(rows);
}

/** Removes exactly the rows the last run added, and only if every one of them
 *  still carries the response id the manifest recorded. One mismatch and
 *  nothing is deleted, because a shifted row means the manifest no longer
 *  describes the sheet and guessing is how records get destroyed. */
function undoLastBackfill() {
  requireOwnerRunV1_('undoLastBackfill');
  var t = readTabV1_(PORTAL_BACKFILL_LOG);
  if (!t.ok || !t.rows.length) return noteV1_('No import has been run against this spreadsheet.');

  var runs = t.rows.map(function (r) { return String(r[t.col['RUN']] || ''); })
    .filter(String).sort();
  var last = runs[runs.length - 1];

  // The code that authorised the run authorises undoing it.
  var wroteWith = '';
  t.rows.forEach(function (r) {
    if (String(r[t.col['RUN']] || '') === last && t.col['CODE'] !== undefined) {
      wroteWith = String(r[t.col['CODE']] || '') || wroteWith;
    }
  });
  requireImportAuthorityV1_(wroteWith);

  var entries = t.rows.filter(function (r) {
    return String(r[t.col['RUN']] || '') === last; })
    .map(function (r) {
      return { tab: String(r[t.col['TAB']] || ''), row: Number(r[t.col['ROW']]),
               id: String(r[t.col['RESPONSE ID']] || '') };
    });
  if (!entries.length) return noteV1_('The manifest names no rows for the last run.');

  // verify every single one before touching any of them
  var book = targetBookV1_(), problems = [];
  entries.forEach(function (e) {
    var dest = readTabV1_(e.tab);
    if (!dest.ok) { problems.push(e.tab + ' is not in this spreadsheet'); return; }
    var idCol = responseIdColumnV1_(dest);
    if (!idCol) { problems.push(e.tab + ' has no response id column any more'); return; }
    var sh = book.getSheetByName(e.tab);
    var actual = String(sh.getRange(e.row, dest.col[idCol.toUpperCase()] + 1).getValue() || '').trim();
    if (actual !== e.id) {
      problems.push(e.tab + ' row ' + e.row + ' holds "' + actual + '", the manifest says "' + e.id + '"');
    }
  });

  if (problems.length) {
    return noteV1_('NOTHING WAS DELETED\n\n' +
      'The sheet no longer matches the manifest, so the rows this would remove ' +
      'are not certainly the rows it added:\n\n  ' + problems.join('\n  ') +
      '\n\nRemove them by hand using the response ids in ' + PORTAL_BACKFILL_LOG + '.');
  }

  // bottom up, so deleting one does not move the next
  entries.sort(function (a, b) { return b.row - a.row; });
  entries.forEach(function (e) { book.getSheetByName(e.tab).deleteRow(e.row); });
  forgetTabsV1_();

  return noteV1_('REVERSED\n\n' + entries.length + ' row(s) removed, the exact rows ' +
    'the run of ' + last + ' added. Every one was checked against its response id ' +
    'first.\n\nThe responses are back to being only in the form, which is where they ' +
    'were before.');
}

/** Clears the confirmation, so the gate closes behind you. */
function lockBackfill() {
  requireOwnerRunV1_('lockBackfill');
  PropertiesService.getScriptProperties().deleteProperty(PORTAL_BACKFILL_CONFIRM);
  return noteV1_('Import is locked again. ' + PORTAL_BACKFILL_CONFIRM +
    ' has been cleared and nothing can be written until it is set once more.');
}


/* ======================================================================
 * 85_Merge.gs
 * ====================================================================== */

/**
 * The other spreadsheets.
 *
 * A form pointed at the wrong book, a copy made during a rebuild, a sheet
 * someone started and abandoned - and now some of the record is over there
 * instead of here. This finds it, shows it to you, and can bring it across.
 *
 * The same three rules the form import runs under:
 *
 *   1. Looking writes nothing, in any mode, to either book. Ever.
 *   2. Bringing it across refuses unless the confirmation names the book it
 *      is about to write to, and it only ever APPENDS to the target. The
 *      other spreadsheet is opened read only and is never touched at all.
 *   3. Nothing is dropped to make the shape fit. A column the target does
 *      not have goes into the notes with its name attached, and where there
 *      is nowhere to put it the whole row is refused rather than written
 *      short.
 *
 * Every row brought across is stamped so a second run finds it and skips it,
 * and so undoLastBackfill can take it back out again by name.
 *
 * Set PORTAL_OTHER_SPREADSHEET_IDS in Project Settings. One address per line,
 * or separated by commas. Paste whole addresses; the ids are picked out.
 */

var PORTAL_OTHER_IDS_PROPERTY = 'PORTAL_OTHER_SPREADSHEET_IDS';
var PORTAL_MERGE_PREFIX = 'MERGED';

/** The other books, as ids. Anything that is not an id is ignored rather
 *  than guessed at, and the current target is never one of them. */
function otherBookIdsV1_() {
  var raw = String(PropertiesService.getScriptProperties()
    .getProperty(PORTAL_OTHER_IDS_PROPERTY) || '');
  var here = '';
  try { here = targetIdV1_(); } catch (e) { here = ''; }

  // Split on line breaks and commas only, never on spaces. A space-separated
  // split turns "the other one in my drive" into six candidates, and each
  // single word is a valid-looking bare id.
  var seen = {}, out = [];
  function take(id) {
    if (!id || id === here || seen[id]) return;
    seen[id] = true;
    out.push(id);
  }
  raw.split(/[\n\r,;]+/).forEach(function (piece) {
    var id = spreadsheetIdFromV1_(piece);
    if (id) { take(id); return; }
    // Nothing came out of it whole. The property editor is a single line and
    // turns a pasted block into space-separated text, so try the words.
    if (/\s/.test(piece)) {
      piece.split(/\s+/).forEach(function (w) {
        var wid = spreadsheetIdFromV1_(w);
        if (wid && (w.indexOf('/d/') >= 0 || wid.length >= 20)) take(wid);
      });
    }
  });
  return out;
}

/** A deterministic fingerprint of a row's values, for rows that carry no
 *  response id of their own. Same row, same key, every run - which is what
 *  makes a second pass add nothing. */
function rowFingerprintV1_(headers, row) {
  var parts = [];
  headers.forEach(function (h, i) {
    if (!h) return;
    var v = row[i];
    if (v instanceof Date && !isNaN(v.getTime())) v = v.toISOString().slice(0, 10);
    parts.push(String(h).toUpperCase().replace(/\s+/g, '') + '=' +
               String(v == null ? '' : v).trim().toLowerCase().replace(/\s+/g, ' '));
  });
  var s = parts.join('|'), h1 = 0x811c9dc5;
  for (var i = 0; i < s.length; i++) {
    h1 ^= s.charCodeAt(i);
    h1 = (h1 + ((h1 << 1) + (h1 << 4) + (h1 << 7) + (h1 << 8) + (h1 << 24))) >>> 0;
  }
  return ('0000000' + h1.toString(16)).slice(-8);
}

/* ---------------- the other books, checked like the target (D11) ---------------- */
/* A listed book was opened with no trash check and any failure was swallowed:
   a trashed copy was merged into every screen as if it were current, and one
   that could not be opened silently dropped its rows. Each is now checked
   once per execution the way the target is (targetBookV1_): in the Drive
   trash, or cannot be opened -> left out, and every screen says so in words
   (otherBookWarningsV1_, added by refreshV1). Drive not answering about the
   trash -> its rows are shown, with that said beside them. The file id is
   never put in those words; the owner finds the book by its place in
   PORTAL_OTHER_SPREADSHEET_IDS. */
var OTHER_BOOKS_MEMO_KEY_V1 = '\u0000other-books';

function otherBooksMemoV1_() {
  if (typeof TAB_CACHE_V1 !== 'object' || !TAB_CACHE_V1) return {};
  return TAB_CACHE_V1[OTHER_BOOKS_MEMO_KEY_V1] || (TAB_CACHE_V1[OTHER_BOOKS_MEMO_KEY_V1] = {});
}

/** How a screen names one listed book: by its place in the property. */
function otherBookLabelV1_(id) {
  var ids = [];
  try { ids = otherBookIdsV1_(); } catch (e) { ids = []; }
  var at = ids.indexOf(id);
  if (at < 0) return 'A spreadsheet the portal was asked to read';
  return ids.length > 1
    ? 'Spreadsheet ' + (at + 1) + ' of the ' + ids.length + ' listed in ' + PORTAL_OTHER_IDS_PROPERTY
    : 'The other spreadsheet listed in ' + PORTAL_OTHER_IDS_PROPERTY;
}

function withoutIdV1_(text, id) {
  return id ? String(text == null ? '' : text).split(id).join('(that spreadsheet)') : String(text == null ? '' : text);
}

/** One listed book, opened once per execution: { id, ok, book, name, label,
 *  problem, caution, readProblems }. ok:false means it is left out; problem
 *  says why. */
function otherBookStateV1_(id) {
  var memo = otherBooksMemoV1_();
  if (memo[id]) return memo[id];
  var label = otherBookLabelV1_(id);
  var out = { id: id, ok: false, book: null, name: '', label: label, problem: '', caution: '', readProblems: [] };
  var tr = bookTrashStateV1_(id);
  if (tr.trashed) {
    out.problem = label + (tr.name ? ' ("' + tr.name + '")' : '') + ' is in the Google Drive trash, so nothing ' +
      'in it is current and its rows are left out of every screen here. The owner of this portal restores it ' +
      '(Drive > Trash > Restore) or takes it out of ' + PORTAL_OTHER_IDS_PROPERTY + '.';
  } else {
    try { out.book = SpreadsheetApp.openById(id); out.ok = !!out.book; }
    catch (e) { out.book = null; out.ok = false; out.problem = withoutIdV1_((e && e.message) || e, id); }
    if (!out.ok) {
      out.problem = label + ' cannot be opened (' + (out.problem || 'no answer').slice(0, 200) + '), so its rows ' +
        'are left out of every screen here. It may have been deleted, or its sharing changed. Tell the owner of ' +
        'this portal.';
    }
  }
  if (out.ok) {
    try { out.name = String(out.book.getName() || ''); } catch (eN) { out.name = ''; }
    if (tr.unknown) {
      out.caution = 'The portal could not confirm that ' + label.charAt(0).toLowerCase() + label.slice(1) +
        (out.name ? ' ("' + out.name + '")' : '') + ' is not in the Drive trash (Drive did not answer: ' +
        withoutIdV1_(tr.why || 'no answer', id).slice(0, 160) + '). Its rows are shown; if it has been trashed ' +
        'they are a frozen copy and not current.';
    }
  }
  memo[id] = out;
  return out;
}

/** A tab of a listed book that opened but could not be read: said, not swallowed. */
function otherBookReadFailedV1_(id, tabName, e) {
  var st = otherBookStateV1_(id);
  var line = st.label + ' opened, but its tab ' + tabName + ' could not be read (' +
    withoutIdV1_((e && e.message) || e, id).slice(0, 160) + '), so rows from that tab are left out.';
  if (st.readProblems.indexOf(line) < 0) st.readProblems.push(line);
}

/** JI10, JI12: a listed book's 01 TRAINEE MASTER whose status this book cannot
 *  read (gap from otherMasterStatusGapV1_; statusH is this book's status
 *  column as it labels it, '' when it has none). Every row of it would read
 *  as active, so its rows are left out (readTabAllV1_), and that is said like
 *  a tab that could not be read.
 *  JI14: the line ends with what the owner does about it (no file id, no
 *  personnel value): rename that book's own status column to this book's
 *  label - not add one, which is what JI12 closes - or stop listing it.
 *  JI19 (review JI14-REMEDY-WORDING-EDGE): when that book has no status
 *  column at all (gap.statusLike false) there is nothing to rename: the
 *  owner adds one, filled in for every row. When the stray status column is
 *  empty (gap.strayEmpty, the R5 case), the owner removes or renames that
 *  column, so the book has one status column.
 *  JI20 (review JI17-FALSE-LEFT-OUT): a stray that only JI17's rule calls a
 *  status (gap.strayKnown false) and that holds values sits beside a status
 *  column that lines up, so the owner is never told to give it this book's
 *  status label: rename it to a label that is not a status if it is not that
 *  book's programme status, or stop listing the book.
 *  JI23 (review JI10-REMEDY-STEERS-STALE-OR-EMPTY-COLUMN): when nothing lines
 *  up, "renames ... (do not add a new column)" only when that book's first
 *  status-like column (gap.like) is a known status label that holds values
 *  (JI28: gap.like is the first known one that holds values, if any).
 *  An empty one, or one only JI17's rule calls a status ('Status' holding
 *  employment values, 'STATUS (old)'), may not be the programme status, so
 *  the line names it and gives both cases. The label is a header, not a
 *  cell value.
 *  JI27 (review DUP-LINED-STATUS-LAST-WINS): two columns of that book that
 *  both line up with one status column here and both hold values (gap.dup,
 *  their labels; gap.dupTarget, the label here): which one is the status
 *  cannot be told, so the line names both and the owner keeps one. */
function otherBookMasterStatusUnreadV1_(id, tabName, statusH, gap) {
  var st = otherBookStateV1_(id);
  var stray = (gap && gap.stray && statusH) ? gap.stray : '';
  var dup = (gap && gap.dup && statusH) ? gap.dup : null;
  var out = ', or takes the book out of ' + PORTAL_OTHER_IDS_PROPERTY + '.';
  var remedy = !statusH
    ? 'The owner restores this spreadsheet\'s status column in row 4 of ' + tabName + ', or takes the book out ' +
      'of ' + PORTAL_OTHER_IDS_PROPERTY + '.'
    : dup
      ? 'The owner keeps the one that is that book\'s programme status and removes the other from row 4, or renames ' +
        'it to a label that is not a status, so the book has one status column' + out
    : (stray && gap.strayEmpty)
      ? 'The owner removes that book\'s empty column "' + stray + '" from row 4, or renames it to a label that is ' +
        'not a status, so the book has one status column' + out
      : (stray && gap.strayKnown === false)
      ? 'If "' + stray + '" is not that book\'s programme status, the owner renames it in row 4 to a label that is ' +
        'not a status; if it is, the owner takes the book out of ' + PORTAL_OTHER_IDS_PROPERTY + '.'
      : (!stray && gap && gap.statusLike === false)
        ? 'The owner adds a status column headed "' + statusH + '" to row 4 of that book\'s ' + tabName +
          ', filled in for every row' + out
      : (!stray && gap && gap.like && !(gap.likeKnown && !gap.likeEmpty))
        ? 'If "' + gap.like + '" is that book\'s programme status, filled in for every row, the owner renames it to "' +
          statusH + '"; otherwise the owner adds a status column headed "' + statusH + '", filled in for every row' + out
        : 'The owner renames that book\'s existing status column in row 4 to "' + statusH + '" (do not add a new ' +
          'column), or takes the book out of ' + PORTAL_OTHER_IDS_PROPERTY + '.';
  var line = dup
    ? st.label + ' opened, but its tab ' + tabName + ' has two columns, "' + dup[0] + '" and "' + dup[1] + '", that ' +
      'both line up with this spreadsheet\'s "' + gap.dupTarget + '" column and both hold values, so which one says ' +
      'whether its trainees are still in training cannot be told, and rows from that tab are left out. ' + remedy
    : stray
    ? st.label + ' opened, but its tab ' + tabName + ' has a status column "' + stray + '" that lines up with ' +
      'no status column here (this spreadsheet\'s is "' + statusH + '"), so whether its trainees are still in ' +
      'training cannot be told, and rows from that tab are left out. ' + remedy
    : st.label + ' opened, but its tab ' + tabName + ' has no column that lines up with ' +
      (statusH ? 'this spreadsheet\'s "' + statusH + '" column' : 'a status column here (this spreadsheet\'s ' +
        tabName + ' has none)') + ', so whether its trainees are still in training cannot be told, and rows ' +
      'from that tab are left out. ' + remedy;
  if (st.readProblems.indexOf(line) < 0) st.readProblems.push(line);
}

/** JI12: is this row-4 label one this portal knows as the master's status
 *  column - SET STATUS, or a label HEADER_ALIASES_BY_TAB_V1 maps onto it
 *  ('Program status') - compared on letters and digits as matchHeaderV1_
 *  compares, so 'Set-Status' and 'Program\u00A0status' are too. */
function masterStatusLabelV1_(h) {
  var b = bareV1_(h);
  if (!b) return false;
  if (b === bareV1_('SET STATUS')) return true;
  var plan = HEADER_ALIASES_BY_TAB_V1[PORTAL.TAB.MASTER] || {};
  return Object.keys(plan).some(function (k) { return plan[k] === 'SET STATUS' && bareV1_(k) === b; });
}

/** JI17 (review JI12-UNKNOWN-STATUS-LABEL-STILL-KEPT): a row-4 label that
 *  reads as a status column although the portal does not know it - its
 *  letters and digits, after NFKC (so a fullwidth 'Ｐrogram status' folds),
 *  are STATUS, or hold PROGRAMSTATUS or SETSTATUS ('Status', 'Program Status
 *  (current)'). otherMasterStatusGapV1_ asks this only of a label that lines
 *  up with no column here, so a status kept under it would be dropped.
 *  JI20: exactly STATUS, PROGRAMSTATUS or SETSTATUS once trailing
 *  punctuation and one trailing bracketed qualifier are dropped; holding
 *  them is not enough. */
function masterStatusLikeLabelV1_(h) {
  var s = String(h == null ? '' : h);
  try { if (typeof s.normalize === 'function') s = s.normalize('NFKC'); } catch (e) {}
  // JI20 (review JI17-FALSE-LEFT-OUT): a status and nothing more. Trailing
  // punctuation and one trailing bracketed qualifier are dropped ('Status:',
  // 'Program Status (current)'); the rest must be exactly a status, so
  // 'Program status date', 'Set Status By' and 'Reset status' are not.
  // JI22 (review JI20-BRACKET-WHOLE-LABEL): the qualifier is dropped only when
  // something comes before it, so '(Status)' and '[Status]' stay a status.
  // JI24 (review JI20-REGEX-QUADRATIC-LONG-LABEL): both steps are scans from
  // the end, so a label of any length is read in one pass. They do what
  // s.replace(/[^A-Za-z0-9)\]]+$/, '') and then
  // .replace(/([^\s(\[])\s*[(\[][^()\[\]]*[)\]]$/, '$1') did.
  // JI26 (review JI22-LEADING-MARK-BEFORE-WHOLE-BRACKET): and only when what
  // comes before it holds a letter or a digit, so a quote, '*', '-', '#', a
  // bullet or an invisible character before the bracket ('"(Status)"',
  // U+200B then '(Status)') leaves it a status. Nothing that was a status
  // stops being one.
  var end = s.length;
  while (end > 0 && !/[A-Za-z0-9)\]]/.test(s.charAt(end - 1))) end--;
  s = s.slice(0, end);
  if (/[)\]]/.test(s.charAt(s.length - 1))) {
    var k = s.length - 2;
    while (k >= 0 && '()[]'.indexOf(s.charAt(k)) < 0) k--;
    if (k >= 0 && (s.charAt(k) === '(' || s.charAt(k) === '[')) {
      var j = k - 1;
      while (j >= 0 && /\s/.test(s.charAt(j))) j--;
      if (j >= 0 && s.charAt(j) !== '(' && s.charAt(j) !== '[' && /[A-Za-z0-9]/.test(s.slice(0, j + 1))) s = s.slice(0, j + 1);
    }
  }
  var b = s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return b === 'STATUS' || b === 'PROGRAMSTATUS' || b === 'SETSTATUS';
}

/** JI10, JI12: can this book read the status of another book's 01 TRAINEE
 *  MASTER? statusCols are this book's columns traineeRowsV1_ reads status
 *  from, as labelled here. null when it can. { stray: '' } when none of that
 *  book's columns lines up with one of them (JI10). { stray: label } when one
 *  does, but another of its status columns (masterStatusLabelV1_) lines up
 *  with none: its values would be dropped while the one that lines up, which
 *  may be empty, is read (JI12). Labels only, not cells: a stray status
 *  column that is empty leaves the master out too. JI17: so does a label that
 *  lines up with nothing here and reads as a status (masterStatusLikeLabelV1_).
 *  JI19, for the owner's remedy only (never to keep a master): statusLike
 *  says whether any of that book's labels reads as a status; with srcRows,
 *  strayEmpty says whether the stray column holds nothing in any row.
 *  JI20: strayKnown says whether the stray's label is one the portal knows
 *  (masterStatusLabelV1_), not only JI17's rule.
 *  JI23: when nothing lines up, like is that book's first status-like label,
 *  likeKnown whether the portal knows it, and likeEmpty (with srcRows)
 *  whether its column holds nothing in any row. JI28 (review
 *  JI23-FIRST-LABEL-HIDES-KNOWN-COLUMN): like is the first known status
 *  label that holds values, wherever it stands; the first status-like label
 *  only when there is none, so the column order does not change the advice.
 *  JI27 (review DUP-LINED-STATUS-LAST-WINS): when no stray is found, two of
 *  that book's columns that line up with the same status column here and
 *  both hold values give { stray: '', dup: [label, label], dupTarget }:
 *  readTabAllV1_ would take, row by row, the later one that holds a value,
 *  and say nothing. This book's own master is read as before. JI27b: a
 *  column holds values there when readTabAllV1_ would take one of its cells
 *  (anything but '', null or undefined): a cell of spaces or of a character
 *  that cannot be seen replaces the real status too. */
function otherMasterStatusGapV1_(srcHeaders, hereHeaders, statusCols, srcRows) {
  var lined = false, stray = '', strayAt = -1, statusLike = false, strayKnown = false;
  var like = '', likeAt = -1, likeKnown = false;
  var linedAt = Object.create(null);   // JI27: a status label here -> that book's columns lined up with it
  // JI29 (review JI23-EMPTY-IGNORES-INVISIBLE): for the owner's advice, a
  // cell holding only U+200B, U+200C, U+200D, U+FEFF, U+00C2 or NBSP is
  // blank, as rule U's Normalise (urgentCellV1_) reads it.
  function emptyAt(ci) {
    return !!srcRows && (srcRows || []).every(function (r) {
      return urgentCellV1_(r ? r[ci] : '') === '';
    });
  }
  function takenAt(ci) {   // JI27b: readTabAllV1_ takes every cell but '', null and undefined
    return !srcRows || srcRows.some(function (r) { var v = r ? r[ci] : ''; return v !== '' && v !== null && v !== undefined; });
  }
  (srcHeaders || []).forEach(function (h, ci) {
    if (!h) return;
    var target = '';
    try { target = matchHeaderV1_(h, hereHeaders); } catch (e) { target = ''; }
    if (masterStatusLabelV1_(h) || masterStatusLikeLabelV1_(h)) {
      statusLike = true;
      if (!like) { like = String(h).trim(); likeAt = ci; likeKnown = masterStatusLabelV1_(h); }
    }
    if (target && (statusCols || []).indexOf(target) >= 0) { lined = true; (linedAt[target] = linedAt[target] || []).push(ci); }
    else if (!stray && (masterStatusLabelV1_(h) || (!target && masterStatusLikeLabelV1_(h)))) {
      stray = String(h).trim(); strayAt = ci; strayKnown = masterStatusLabelV1_(h);
    }
  });
  if (!lined) {
    (srcHeaders || []).some(function (h, ci) {
      if (!h || !masterStatusLabelV1_(h) || emptyAt(ci)) return false;
      like = String(h).trim(); likeAt = ci; likeKnown = true;
      return true;
    });
    return { stray: '', statusLike: statusLike, like: like, likeKnown: likeKnown, likeEmpty: likeAt >= 0 && emptyAt(likeAt) };
  }
  if (!stray) {
    var dup = null;
    (statusCols || []).some(function (t) {
      var held = (linedAt[t] || []).filter(takenAt);
      if (held.length > 1) dup = { stray: '', dup: [String(srcHeaders[held[0]]).trim(), String(srcHeaders[held[1]]).trim()], dupTarget: t };
      return !!dup;
    });
    return dup;
  }
  var strayEmpty = emptyAt(strayAt);
  return { stray: stray, strayEmpty: strayEmpty, strayKnown: strayKnown };
}

/** Every problem and caution about the listed books, for every role's screen. */
function otherBookWarningsV1_() {
  var ids = [];
  try { ids = otherBookIdsV1_(); } catch (e) { return []; }
  var out = [];
  ids.forEach(function (id) {
    var st = otherBookStateV1_(id);
    if (st.problem) out.push(st.problem);
    if (st.caution) out.push(st.caution);
    st.readProblems.forEach(function (p) { out.push(p); });
  });
  return out;
}

/** The same lines, split for the printable report (cleanup P7b): leftOut
 *  holds what is really missing from it (a book in the trash or that cannot
 *  be opened, a tab that could not be read); notes holds the cautions about
 *  a book that DID open and whose rows ARE in it (Drive would not confirm it
 *  is not in the trash). */
function otherBookReportLinesV1_() {
  var out = { leftOut: [], notes: [] };
  var ids = [];
  try { ids = otherBookIdsV1_(); } catch (e) { return out; }
  ids.forEach(function (id) {
    var st = otherBookStateV1_(id);
    if (st.problem) out.leftOut.push(st.problem);
    if (st.caution) out.notes.push(st.caution);
    st.readProblems.forEach(function (p) { out.leftOut.push(p); });
  });
  return out;
}

/** What is in a spreadsheet. Read only, and safe against a book this portal
 *  knows nothing about. */
function surveyBookV1_(id) {
  var out = { id: id, name: '', ok: false, why: '', tabs: [] };
  var book;
  var tr = bookTrashStateV1_(id);
  if (tr.trashed) {
    out.name = tr.name || '';
    out.why = 'It is in the Google Drive trash, so nothing in it is current. It is not read.';
    return out;
  }
  try { book = SpreadsheetApp.openById(id); out.name = book.getName(); }
  catch (e) { out.why = String(e.message || e); return out; }
  out.ok = true;
  if (tr.unknown) out.why = 'Drive did not say whether it is in the trash (' + (tr.why || 'no answer') + ').';

  book.getSheets().forEach(function (sh) {
    var lastRow = sh.getLastRow(), lastCol = Math.max(sh.getLastColumn(), 1);
    var headers = lastRow >= PORTAL.HEADER_ROW
      ? sh.getRange(PORTAL.HEADER_ROW, 1, 1, lastCol).getValues()[0]
          .map(function (h) { return String(h == null ? '' : h).trim(); })
      : [];
    out.tabs.push({
      name: sh.getName(),
      rows: Math.max(lastRow - PORTAL.HEADER_ROW, 0),
      headers: headers.filter(String),
      known: knownTabV1_(sh.getName())
    });
  });
  return out;
}

/** Is this a tab the portal understands, by name? */
function knownTabV1_(name) {
  var keys = Object.keys(PORTAL.TAB);
  for (var i = 0; i < keys.length; i++) {
    if (PORTAL.TAB[keys[i]] === name) return true;
  }
  return false;
}

/** A header-mapped read of one tab in ANY book. readTabV1_ only ever opens
 *  the target, which is deliberate; this is the one place that does not. */
function readTabInV1_(bookId, tabName) {
  // The same trash / cannot-open checks as the target (D11). A book that fails
  // them comes back with the reason, never as "that tab is not there".
  var st = otherBookStateV1_(bookId);
  if (!st.ok) {
    return { ok: false, bookProblem: true, problem: st.problem, headers: [], col: {}, rows: [], firstDataRow: 0 };
  }
  var sh;
  try { sh = st.book.getSheetByName(tabName); }
  catch (e) {
    otherBookReadFailedV1_(bookId, tabName, e);
    return { ok: false, problem: st.readProblems[st.readProblems.length - 1], headers: [], col: {}, rows: [], firstDataRow: 0 };
  }
  if (!sh) return { ok: false, headers: [], col: {}, rows: [], firstDataRow: 0 };
  var hr = PORTAL.HEADER_ROW;
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var headers = sh.getRange(hr, 1, 1, lastCol).getValues()[0]
    .map(function (h) { return String(h == null ? '' : h).trim(); });
  var col = {};
  headers.forEach(function (h, i) { if (h) col[h.toUpperCase()] = i; });
  var lastRow = sh.getLastRow();
  var rows = lastRow > hr ? sh.getRange(hr + 1, 1, lastRow - hr, lastCol).getValues() : [];
  return { ok: true, headers: headers, col: col, rows: rows, firstDataRow: hr + 1 };
}

/** What one tab of one other book would contribute. Builds every row in
 *  full and returns it. Writes nothing. */
function mergePlanV1_(sourceId, tabName) {
  var plan = { source: sourceId, tab: tabName, total: 0, present: 0,
               missing: [], blocked: [], problem: '' };

  // A source book in the trash, or that cannot be opened, is the problem to
  // name first (D11), not anything about the tab.
  var srcBook = otherBookStateV1_(sourceId);
  if (!srcBook.ok) { plan.problem = srcBook.problem; return plan; }

  var dest = readTabV1_(tabName);
  if (!dest.ok) { plan.problem = tabName + ' is not in this spreadsheet.'; return plan; }

  var idCol = responseIdColumnV1_(dest);
  if (!idCol) {
    plan.problem = tabName + ' has no response id column, so a second run could ' +
      'not tell a row it already brought across from a new one. Nothing will be written.';
    return plan;
  }
  var noteCol = notesColumnV1_(dest);

  var src = readTabInV1_(sourceId, tabName);
  if (!src.ok) { plan.problem = src.problem || (tabName + ' is not in the other spreadsheet.'); return plan; }

  // A row can already be here without carrying the same id - it may have
  // arrived by another path entirely. So the target is fingerprinted too, over
  // the columns both books share, and a match on EITHER the id or the content
  // counts as already here. Getting this wrong duplicates the record.
  var seen = Object.create(null);   // no prototype (P11): a response id such as 'toString' is an ordinary key
  // JI2 (review RV3BI2-S2): on 19 SKILL EVIDENCE LOG a response is many rows,
  // so a row is already here by response id AND item (evidenceMergeIndexV1_),
  // as the record reads it (readTabAllV1_). By response id alone, one skill of
  // a response here hid the other book's other skills from the merge while
  // the record showed them. JI8 (review JI2-SKILLID): when either side's
  // SKILL ID is blank, by the skill's name, as the record keys it.
  var perRow = tabName === PORTAL.TAB.EVIDENCE;
  var evIndex = evidenceMergeIndexV1_();
  var cellOf = function (col, r, H) { return col[H] === undefined ? '' : r[col[H]]; };
  dest.rows.forEach(function (r) {
    var v = String(r[dest.col[idCol.toUpperCase()]] || '').trim();
    if (v && perRow) evIndex.add(v, cellOf(dest.col, r, 'SKILL ID'), cellOf(dest.col, r, 'SKILL'));
    else if (v) seen[v] = true;
    var byHeader = {};
    dest.headers.forEach(function (h, ci) { if (h) byHeader[h] = r[ci]; });
    seen[sharedFingerprintV1_(dest.headers, idCol, noteCol, byHeader)] = true;
  });

  var srcIdCol = responseIdColumnV1_(src);

  src.rows.forEach(function (r, i) {
    var empty = r.every(function (v) { return v === '' || v === null || v === undefined; });
    if (empty) return;
    plan.total++;

    var mapped = {}, spare = [];
    src.headers.forEach(function (h, ci) {
      if (!h) return;
      var v = r[ci];
      if (v === '' || v === null || v === undefined) return;
      if (h.toUpperCase() === String(srcIdCol || '').toUpperCase()) return;
      var target = matchHeaderV1_(h, dest.headers);
      if (!target || target === idCol) { spare.push({ label: h, value: v }); return; }
      // A value that belongs in the notes column goes in as it was written.
      // Only a column with no home here carries its own name in with it.
      if (target === noteCol) {
        mapped[noteCol] = mapped[noteCol] ? (mapped[noteCol] + '\n' + v) : v;
        return;
      }
      mapped[target] = v;
    });

    // Its own response id if it has one, otherwise a fingerprint of the row as
    // it will sit HERE. Either way the same row yields the same key every run.
    var own = srcIdCol ? String(r[src.col[srcIdCol.toUpperCase()]] || '').trim() : '';
    var shared = sharedFingerprintV1_(dest.headers, idCol, noteCol, mapped);
    var key = own || (PORTAL_MERGE_PREFIX + ':' + sourceId.slice(0, 8) + ':' + shared);
    var mappedOf = function (H) { return dest.col[H] === undefined ? '' : mapped[dest.headers[dest.col[H]]]; };
    var here = (own && perRow) ? evIndex.has(own, mappedOf('SKILL ID'), mappedOf('SKILL')) : seen[key];
    if (here || seen[shared]) { plan.present++; return; }

    var extra = spare.map(function (a) {
      var v = a.value instanceof Date ? a.value.toDateString() : a.value;
      return a.label + ': ' + v;
    }).join('\n');

    if (extra && !noteCol) {
      plan.blocked.push({ key: key, sourceRow: src.firstDataRow + i, why:
        tabName + ' here has no notes column, and ' + spare.length + ' column(s) ' +
        'from the other spreadsheet have nowhere to go. Add a NOTE column or ' +
        'these rows stay where they are.', spare: spare });
      return;
    }
    if (extra) mapped[noteCol] = mapped[noteCol] ? (mapped[noteCol] + '\n' + extra) : extra;
    mapped[idCol] = key;

    plan.missing.push({
      key: key,
      sourceRow: src.firstDataRow + i,
      carried: spare.length,
      row: dest.headers.map(function (h) {
        if (!h) return '';
        var v = mapped[h];
        if (v === undefined) return '';
        return (v instanceof Date) ? v : clean_(v);
      })
    });
  });

  return plan;
}

/** A fingerprint over the columns two books actually share, so the same event
 *  fingerprints the same on both sides. The id column is excluded because it
 *  is what differs; the notes column because a merged row's note carries the
 *  columns the other book had and this one does not. */
function sharedFingerprintV1_(destHeaders, idCol, noteCol, byHeader) {
  var hs = [], vs = [];
  destHeaders.forEach(function (h) {
    if (!h || h === idCol || h === noteCol) return;
    hs.push(h);
    vs.push(byHeader[h]);
  });
  return rowFingerprintV1_(hs, vs);
}

/** The target column a source column belongs in. Exact on letters and digits
 *  only, so case, spacing and punctuation never matter; then the alias table
 *  the form import already uses. */
function matchHeaderV1_(sourceHeader, destHeaders) {
  var q = bareV1_(sourceHeader);
  if (!q) return '';
  for (var i = 0; i < destHeaders.length; i++) {
    if (destHeaders[i] && bareV1_(destHeaders[i]) === q) return destHeaders[i];
  }
  var alias = PORTAL_ANSWER_ALIASES[q];
  if (!alias) return '';
  for (var j = 0; j < destHeaders.length; j++) {
    if (destHeaders[j] && bareV1_(destHeaders[j]) === bareV1_(alias)) return destHeaders[j];
  }
  return '';
}

/** Every other book, every tab this portal understands. Read only. */
function mergePlanAllV1_() {
  var out = [];
  otherBookIdsV1_().forEach(function (id) {
    // A book in the trash or that cannot be opened is one problem, said once.
    var st = otherBookStateV1_(id);
    if (!st.ok) {
      out.push({ source: id, tab: '(the whole spreadsheet)', total: 0, present: 0,
                 missing: [], blocked: [], problem: st.problem });
      return;
    }
    Object.keys(PORTAL.TAB).forEach(function (k) {
      var name = PORTAL.TAB[k];
      if (name === PORTAL.TAB.AUDIT) return;
      if (portalTabIsTolerantV1_(name)) return;   // read only to this portal
      var plan = mergePlanV1_(id, name);
      if (plan.total || plan.missing.length || plan.blocked.length) out.push(plan);
    });
  });
  return out;
}

/* ---------------- the things you run ---------------- */

/** What is in the other spreadsheets. Opens them read only, writes nothing,
 *  in any mode. This is the one to run first. */
function whatElseIsOutThere() {
  requireOwnerRunV1_('whatElseIsOutThere');
  var ids = otherBookIdsV1_();
  if (!ids.length) {
    return noteV1_('No other spreadsheets are listed.\n\n' +
      'Project Settings > Script Properties > Add script property:\n' +
      '  ' + PORTAL_OTHER_IDS_PROPERTY + '\n' +
      'One address per line, or separated by commas. Paste whole addresses if\n' +
      'that is easier; the ids are picked out of them.');
  }

  var lines = ['WHAT IS IN THE OTHER SPREADSHEETS  (read only, nothing was written)', '',
    'This book : ' + safeTargetNameV1_(), ''];

  ids.forEach(function (id) {
    var s = surveyBookV1_(id);
    lines.push('=======================================================');
    lines.push(s.ok ? s.name : '(cannot open)');
    lines.push('  ' + id);
    lines.push('=======================================================');
    if (!s.ok) { lines.push('  ' + s.why); lines.push(''); return; }
    if (!s.tabs.length) { lines.push('  It has no tabs.'); lines.push(''); return; }

    s.tabs.forEach(function (t) {
      lines.push('  ' + (t.known ? '[known] ' : '        ') + t.name +
                 '   ' + t.rows + ' row' + (t.rows === 1 ? '' : 's'));
      if (t.known && t.rows) {
        var plan = mergePlanV1_(id, t.name);
        if (plan.problem) lines.push('            ' + plan.problem);
        else {
          lines.push('            ' + plan.present + ' already here, ' +
                     plan.missing.length + ' not' +
                     (plan.blocked.length ? ', ' + plan.blocked.length + ' would be refused' : ''));
        }
      }
    });
    lines.push('');
  });

  lines.push('=======================================================');
  lines.push('[known] means a tab this portal understands and could bring across.');
  lines.push('Run mergeBeforeAndAfter() to see exactly what that would add.');
  return noteV1_(lines.join('\n'));
}

/** Every row that would come across, in full. Writes nothing, in any mode. */
function mergeBeforeAndAfter() {
  requireOwnerRunV1_('mergeBeforeAndAfter');
  var plans = mergePlanAllV1_();
  var lines = ['BEFORE AND AFTER  (nothing has been written)', '',
    'Into   : ' + safeTargetNameV1_(),
    'Id     : ' + safeTargetIdV1_(),
    'Mode   : ' + safeModeV1_(),
    'Run by : ' + (whoIsAskingV1_() || 'Google is not naming this account'), ''];

  if (!plans.length) {
    lines.push('Nothing in the other spreadsheets belongs in a tab this portal');
    lines.push('understands, or there is nothing there that is not already here.');
    return noteV1_(lines.join('\n'));
  }

  var totalMissing = 0, totalBlocked = 0;
  plans.forEach(function (p) {
    lines.push('=======================================================');
    lines.push(p.tab + '   from ' + p.source);
    lines.push('=======================================================');
    if (p.problem) { lines.push('CANNOT BRING ACROSS: ' + p.problem); lines.push(''); return; }

    var dest = readTabV1_(p.tab);
    lines.push('');
    lines.push('BEFORE');
    lines.push('  ' + p.tab + ' here holds ' + dest.rows.length + ' rows');
    lines.push('  the other spreadsheet has ' + p.total + ', of which ' + p.present + ' are already here');
    lines.push('');
    lines.push('WOULD BE ADDED  (' + p.missing.length + ' rows, appended at the bottom)');
    p.missing.forEach(function (m, i) {
      lines.push('  ' + (i + 1) + '.  from row ' + m.sourceRow + '   key ' + m.key);
      dest.headers.forEach(function (h, ci) {
        if (!h) return;
        var v = m.row[ci];
        if (v === '' || v === undefined) return;
        if (v instanceof Date) v = v.toDateString();
        lines.push('        ' + labelForV1_(h) + ': ' + String(v).replace(/\n/g, ' / '));
      });
    });
    if (p.blocked.length) {
      lines.push('');
      lines.push('WOULD BE REFUSED  (' + p.blocked.length + ')');
      p.blocked.forEach(function (b) {
        lines.push('  row ' + b.sourceRow + '  ' + b.why);
        b.spare.forEach(function (a) { lines.push('        ' + a.label + ': ' + a.value); });
      });
    }
    lines.push('');
    lines.push('AFTER');
    lines.push('  ' + p.tab + ' would hold ' + (dest.rows.length + p.missing.length) + ' rows');
    lines.push('  nothing already in it would be changed or removed');
    lines.push('  the other spreadsheet is not touched at all');
    lines.push('');
    totalMissing += p.missing.length;
    totalBlocked += p.blocked.length;
  });

  lines.push('=======================================================');
  lines.push(totalMissing + ' row(s) would be added, ' + totalBlocked + ' refused.');
  lines.push('');
  lines.push('You do not have to do this. The portal reads the other spreadsheets');
  lines.push('already, so everything above is visible on screen without moving it.');
  lines.push('Bring it across only if you want it to live in one book.');
  lines.push('');
  lines.push('To do that, set the script property');
  lines.push('');
  lines.push('  ' + PORTAL_BACKFILL_CONFIRM + ' = ' +
             confirmCodeForV1_(safeTargetIdV1_(), plans));
  lines.push('');
  lines.push('and run runMergeForReal().');
  lines.push('');
  lines.push('That code authorises exactly the rows above and nothing else.');
  return noteV1_(lines.join('\n'));
}

/** Brings them across, for real. Same gate as the form import, same manifest,
 *  and undoLastBackfill reverses it the same way. */
function runMergeForReal() {
  requireOwnerRunV1_('runMergeForReal');
  // Worked out first, so "nothing to do" and "no spreadsheets listed" never
  // arrive dressed up as a problem with the confirmation.
  if (!otherBookIdsV1_().length) {
    return noteV1_('No other spreadsheets are listed, so there is nothing to ' +
      'bring across.\n\nProject Settings > Script Properties:\n  ' +
      PORTAL_OTHER_IDS_PROPERTY + '\nOne address per line, or separated by commas.');
  }
  var plans = mergePlanAllV1_();
  var due = plans.reduce(function (n, p) { return n + p.missing.length; }, 0);
  // A book in the trash or that cannot be opened (or a tab that could not be
  // read) is said, as mergeBeforeAndAfter says it - never "already here".
  var cannot = [];
  plans.forEach(function (p) {
    if (p.problem) cannot.push(p.tab + '   from ' + p.source, 'CANNOT BRING ACROSS: ' + p.problem, '');
  });
  if (!due && !plans.some(function (p) { return p.blocked.length; })) {
    if (cannot.length) {
      return noteV1_(['Nothing was brought across.', ''].concat(cannot).concat([
        'Everything else in the other spreadsheets that could be read is already here.']).join('\n'));
    }
    return noteV1_('Nothing to bring across. Everything in the other ' +
      'spreadsheets is already here.');
  }

  var code = confirmCodeForV1_(safeTargetIdV1_(), plans);
  var id = requireImportAuthorityV1_(code);

  var blocked = plans.reduce(function (n, p) { return n + p.blocked.length; }, 0);
  if (blocked) {
    throw new Error('Refusing to write. ' + blocked + ' row(s) have columns with ' +
      'nowhere to go, and bringing the rest across would leave the record half ' +
      'done. Run mergeBeforeAndAfter() to see which, add the column they need, ' +
      'then run this again.');
  }
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  var manifest = [], report = ['MERGE COMPLETE', '',
    'Into   : ' + safeTargetNameV1_(), 'Id     : ' + id,
    'When   : ' + stamp,
    'Run by : ' + (whoIsAskingV1_() || 'unidentified'), ''];

  plans.forEach(function (p) {
    if (!p.problem && !p.missing.length) return;
    if (p.problem) { report.push(p.tab + '   from ' + p.source, 'CANNOT BRING ACROSS: ' + p.problem, ''); return; }
    var sh = targetBookV1_().getSheetByName(p.tab);
    if (!sh) { report.push(p.tab + ' : SKIPPED, it is not there'); return; }

    var beforeRows = sh.getLastRow();
    p.missing.forEach(function (m) {
      sh.appendRow(m.row);
      manifest.push([stamp, p.tab, sh.getLastRow(), m.key,
                     PORTAL_MERGE_PREFIX + ' ' + p.source,
                     whoIsAskingV1_() || 'unidentified', PORTAL.VERSION, code]);
    });
    var afterRows = sh.getLastRow();

    report.push(p.tab + '   from ' + p.source);
    report.push('  rows before   : ' + beforeRows);
    report.push('  rows added    : ' + p.missing.length);
    report.push('  rows after    : ' + afterRows);
    report.push('  added at rows : ' + (beforeRows + 1) + ' to ' + afterRows);
    report.push('');
  });

  writeManifestV1_(manifest);
  forgetTabsV1_();

  report.push('The other spreadsheet was opened read only and was not changed.');
  report.push('Nothing already here was changed or removed. Every row added carries');
  report.push('a key of its own, so running this again adds nothing.');
  report.push('');
  report.push('To reverse it: undoLastBackfill().');
  return noteV1_(report.join('\n'));
}


/* ======================================================================
 * 87_Settle.gs
 * ====================================================================== */

/**
 * Settle same-day submission pairs from Field Training — without the tracker.
 *
 * Doctrine: both raw rows stay on file forever. A settlement is a named
 * judgment (both stand / this one stands / not a conflict) so Settle stops
 * nagging and the personnel record has who decided, when, and why.
 */

var PORTAL_SETTLEMENTS_TAB = 'PORTAL SETTLEMENTS';

var PORTAL_SETTLEMENT_HEADERS_V1 = [
  'WHEN', 'TRAINEE', 'TRAINEE NORM', 'TAB', 'DUP KEY', 'DECISION', 'KEEP ROW',
  'SOURCE', 'BY', 'REASON', 'VERSION'
];

function ensureSettlementsLogV1_() {
  try {
    var book = targetBookV1_();
    var sh = book.getSheetByName(PORTAL_SETTLEMENTS_TAB);
    if (!sh) {
      sh = book.insertSheet(PORTAL_SETTLEMENTS_TAB);
      sh.getRange(1, 1).setValue(
        'Duplicate-submission judgments from Field Training. Raw submissions stay on file.')
        .setFontWeight('bold');
      sh.getRange(PORTAL.HEADER_ROW, 1, 1, PORTAL_SETTLEMENT_HEADERS_V1.length)
        .setValues([PORTAL_SETTLEMENT_HEADERS_V1.slice()])
        .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
      sh.setFrozenRows(PORTAL.HEADER_ROW);
      forgetTabsV1_();
      return true;
    }
    // Existing sheet with a blank or wrong header row cannot hold a judgment.
    forgetTabsV1_();
    var t = readTabV1_(PORTAL_SETTLEMENTS_TAB);
    if (!t.ok || t.col['DUP KEY'] === undefined || t.col['TRAINEE'] === undefined) {
      sh.getRange(PORTAL.HEADER_ROW, 1, 1, PORTAL_SETTLEMENT_HEADERS_V1.length)
        .setValues([PORTAL_SETTLEMENT_HEADERS_V1.slice()])
        .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
      forgetTabsV1_();
    }
    return true;
  } catch (e) { return false; }
}

function settlementIdV1_(trainee, tab, dupKey) {
  return normNameV1_(trainee) + '|' + String(tab || '') + '|' + String(dupKey || '');
}

/** Settled keys for filtering Settle and quieting the personnel record. */
function settledDuplicateKeysV1_() {
  var out = {};
  var t = readTabV1_(PORTAL_SETTLEMENTS_TAB);
  if (!t.ok) return out;
  t.rows.forEach(function (r) {
    var trainee = String(r[t.col['TRAINEE']] || '').trim();
    var tab = String(r[t.col['TAB']] || '').trim();
    var key = String(r[t.col['DUP KEY']] || '').trim();
    if (!key) return;
    var norm = t.col['TRAINEE NORM'] !== undefined
      ? String(r[t.col['TRAINEE NORM']] || '').trim() : '';
    if (!norm) norm = trainee;
    if (!norm) return;
    out[settlementIdV1_(norm, tab, key)] = true;
  });
  return out;
}

/**
 * Division settles a flagged pair. Does not delete or edit source rows.
 * @param {string} decision BOTH_STAND | KEEP_ROW | NOT_A_CONFLICT
 * @param {number=} keepRow required when KEEP_ROW
 * @param {Array<string>=} shownKeys for a whole response (RESP:), the skill keys the page showed (JI3)
 */
function settleDuplicateV1(traineeName, tabName, dupKey, decision, reason, keepRow, sourceTitle, shownKeys) {
  // Phase 3b I4: under the portal lock, like every other write, so the
  // "already settled?" check and the append are one step: a second Division
  // tab cannot pass the check while the first is still writing.
  return withPortalWriteLockV1_(function () {
    return settleDuplicateUnlockedV1_(traineeName, tabName, dupKey, decision, reason, keepRow, sourceTitle, shownKeys);
  });
}

function settleDuplicateUnlockedV1_(traineeName, tabName, dupKey, decision, reason, keepRow, sourceTitle, shownKeys) {
  requireWritableV1_('settle a duplicate submission');
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may settle duplicate submissions.');
  }
  var trainee = String(traineeName || '').trim();
  var tab = String(tabName || '').trim();
  var key = String(dupKey || '').trim();
  var dec = String(decision || '').trim().toUpperCase();
  var why = String(reason || '').trim();
  if (!trainee || !tab || !key) throw new Error('Missing settlement identity. Reload and try again.');
  if (['BOTH_STAND', 'KEEP_ROW', 'NOT_A_CONFLICT'].indexOf(dec) < 0) {
    throw new Error('Pick how this pair stands: both, one row, or not a conflict.');
  }
  if (why.length < 8) {
    throw new Error('Type why. It goes on the permanent record in your name.');
  }

  // Rule K1: a name on two active master rows cannot be settled until the
  // Training Division corrects 01 TRAINEE MASTER.
  refuseIfTraineeAmbiguousV1_(trainee);

  // PR6 (review RV3BI-N1): a whole response written twice, settled once.
  if (key.indexOf('RESP:') === 0) {
    return settleResponseGroupUnlockedV1_(viewer, trainee, tab, key, dec, why, keepRow, sourceTitle, shownKeys);
  }

  var id = settlementIdV1_(trainee, tab, key);
  if (settledDuplicateKeysV1_()[id]) {
    return { ok: true, message: 'Already settled. Reload if it still shows on Settle.' };
  }

  // Re-verify the live pair so a stale or invented key cannot hide future collisions.
  var pair = duplicatePairDetailV1_(trainee, tab, key);
  trainee = pair.trainee;

  var keep = '';
  if (dec === 'KEEP_ROW') {
    keep = String(keepRow == null ? '' : keepRow).trim();
    var local = {};
    (pair.sides || []).forEach(function (s) {
      if (Number(s.row) > 0) local[String(s.row)] = true;
    });
    if (!keep || !local[keep]) {
      throw new Error('Pick which row on this book stands.');
    }
  }

  if (!ensureSettlementsLogV1_()) {
    throw new Error('Could not open or create ' + PORTAL_SETTLEMENTS_TAB + '. Nothing was written.');
  }
  var t = readTabV1_(PORTAL_SETTLEMENTS_TAB);
  if (!t.ok) throw new Error('No settlements log.');
  if (t.col['DUP KEY'] === undefined || t.col['TRAINEE'] === undefined) {
    throw new Error(PORTAL_SETTLEMENTS_TAB + ' is missing its header row. Nothing was written.');
  }

  var row = t.headers.map(function (h) {
    var H = String(h || '').trim().toUpperCase();
    if (H === 'WHEN') return new Date();
    if (H === 'TRAINEE') return trainee;
    if (H === 'TRAINEE NORM') return normNameV1_(trainee);
    if (H === 'TAB') return tab;
    if (H === 'DUP KEY') return key;
    if (H === 'DECISION') return dec;
    if (H === 'KEEP ROW') return keep;
    if (H === 'SOURCE') return String(sourceTitle || pair.source || '').trim();
    if (H === 'BY') return viewer.email;
    if (H === 'REASON') return clean_(why);
    if (H === 'VERSION') return PORTAL.VERSION;
    return '';
  });
  t.sheet.appendRow(row);
  forgetTabsV1_();
  auditRequiredV1_('DUPLICATE SETTLED', viewer.email,
    dec + ' | ' + trainee + ' | ' + tab + ' | ' + why.slice(0, 100),
    'The settlement for ' + trainee + ' was recorded.');

  var msg = 'Settled. Both submissions stay on file.';
  if (dec === 'BOTH_STAND') msg = 'Both stand. Recorded — Settle will stop raising this pair.';
  else if (dec === 'KEEP_ROW') msg = 'Row ' + keep + ' stands. Both rows stay on file.';
  else if (dec === 'NOT_A_CONFLICT') msg = 'Marked not a conflict. Settle will stop raising this pair.';
  return { ok: true, message: msg };
}

/** PR6 (review RV3BI-N1). The flagged rows of one response written twice,
 *  for one person on one source: every doubled skill of it ('ID:<rid>|<item>'
 *  keys), the ones not yet settled (open, openKeys), and the source. */
function responseGroupRowsV1_(trainee, tab, key) {
  var rid = String(key).slice('RESP:'.length);
  var person = null;
  traineesV1_().forEach(function (t) {
    if (!person && normNameV1_(t.name) === normNameV1_(trainee)) person = t;
  });
  if (!person) throw new Error('No trainee named "' + trainee + '".');
  var src = null;
  PORTAL_SOURCES.forEach(function (x) { if (!src && x.tab === tab) src = x; });
  if (!src) throw new Error('Unknown source tab ' + tab);
  var list = markCurrentV1_(submissionsFromV1_(src, person.norm), !!src.groupBy, !!src.oncePerDay);
  var settled = settledDuplicateKeysV1_();
  var flagged = list.filter(function (s) {
    return rid && s.possibleDuplicate && String(s.dupKey).indexOf('ID:') === 0 && responseIdOfV1_(s) === rid;
  });
  var open = flagged.filter(function (s) { return !settledForV1_(settled, person.name, tab, s); });
  var openKeys = [];
  open.forEach(function (s) { if (openKeys.indexOf(s.dupKey) < 0) openKeys.push(s.dupKey); });
  return { person: person, src: src, rid: rid, flagged: flagged, open: open, openKeys: openKeys };
}

/** Which write each row came from: rows sorted by TIMESTAMP, a new write after
 *  a gap of more than PORTAL_ONE_WRITE_GAP_MS_V1 (as responseWritesV1_ counts
 *  them). null when a row has no TIMESTAMP: the writes cannot be told apart. */
function responseWriteIndexV1_(rows) {
  var timed = rows.map(function (s) {
    return { s: s, t: (s.when instanceof Date && !isNaN(s.when.getTime())) ? s.when.getTime() : null };
  });
  if (timed.some(function (x) { return x.t === null; })) return null;
  timed.sort(function (a, b) { return a.t - b.t; });
  var w = 0, out = [];
  timed.forEach(function (x, i) {
    if (i && x.t - timed[i - 1].t > PORTAL_ONE_WRITE_GAP_MS_V1) w++;
    out.push({ s: x.s, write: w });
  });
  return out;
}

/** Settles every doubled skill of one response with one judgment: one
 *  PORTAL SETTLEMENTS row per skill key (the record format as before), all
 *  written in one step under the lock. "This one stands" (KEEP_ROW) keeps
 *  the write the marked row belongs to: each skill's row is its first row in
 *  that write; refused when the writes cannot be told apart - a repeated or
 *  blank EVENT ID in the marked write (JI1), or a skill whose rows in it
 *  count as more than one write by responseWritesV1_ (JI7). */
function settleResponseGroupUnlockedV1_(viewer, trainee, tab, key, dec, why, keepRow, sourceTitle, shownKeys) {
  // JI3 (review RV3BI2-S3): the judgment covers the skills the page showed.
  // A page that sends none predates this and cannot say what it showed.
  if (!Array.isArray(shownKeys)) throw new Error('Reload the page and try again.');
  var shown = Object.create(null);   // no prototype (P11)
  shownKeys.forEach(function (k) { shown[String(k == null ? '' : k).trim()] = true; });
  var g = responseGroupRowsV1_(trainee, tab, key);
  if (g.flagged.length && !g.openKeys.length) {
    return { ok: true, message: 'Already settled. Reload if it still shows on Settle.' };
  }
  // A skill of this response doubled since the page was opened is one nobody
  // looked at: refuse. A shown skill settled in the meantime is skipped.
  if (g.openKeys.some(function (k) { return !shown[k]; })) {
    throw new Error('This item has changed since you opened it. Nothing was written.');
  }
  if (g.open.length < 2) throw new Error('That pair is no longer flagged. Reload Settle.');
  trainee = g.person.name;

  var keepFor = {};
  if (dec === 'KEEP_ROW') {
    var keep = String(keepRow == null ? '' : keepRow).trim();
    var marked = null;
    g.open.forEach(function (s) { if (!marked && Number(s.row) > 0 && String(s.row) === keep) marked = s; });
    if (!keep || !marked) throw new Error('Pick which row on this book stands.');
    var idx = responseWriteIndexV1_(g.open);
    if (!idx) {
      throw new Error('A row of this response has no TIMESTAMP, so which write each row came from cannot be told. ' +
        'Pick Both stand or Not a conflict. Nothing was written.');
    }
    var w = -1;
    idx.forEach(function (x) { if (x.s === marked) w = x.write; });
    // JI1 (review RV3BI2-S1): a write pasted by hand keeps its EVENT IDs and
    // TIMESTAMPs, so it falls in the marked row's time cluster with the write
    // it was copied from. One EVENT ID twice in that cluster - or a skill with
    // more than one row there and no EVENT ID to tell them apart - means the
    // marked write cannot be separated from the other: refuse rather than
    // record the other write's rows.
    var seenEv = Object.create(null), perKey = Object.create(null), mixed = false;   // no prototype (P11)
    idx.forEach(function (x) {
      if (x.write !== w) return;
      var e = fieldValueOfV1_(x.s, /^event\s+id$/i);
      var k = x.s.dupKey;
      perKey[k] = perKey[k] || { n: 0, blank: false };
      perKey[k].n++;
      if (!e) { perKey[k].blank = true; return; }
      if (seenEv[e]) mixed = true;
      seenEv[e] = true;
    });
    Object.keys(perKey).forEach(function (k) { if (perKey[k].n > 1 && perKey[k].blank) mixed = true; });
    // JI7 (review JI1-TIME): the cluster chains rows whenever consecutive rows
    // of the response are no more than a second apart, so two writes a little
    // over a second apart, each spread over a few milliseconds, fall in one
    // cluster. responseWritesV1_, which raised the item, counts each skill's
    // rows on their own. A skill whose rows in the marked cluster count as
    // more than one write there means the cluster holds rows of another write.
    g.openKeys.forEach(function (k) {
      var inW = idx.filter(function (x) { return x.write === w && x.s.dupKey === k; })
        .map(function (x) { return x.s; });
      if (inW.length > 1 && responseWritesV1_(inW) > 1) mixed = true;
    });
    if (mixed) throw new Error('These writes cannot be told apart. Pick Both stand or Not a conflict. Nothing was written.');
    var missing = [];
    g.openKeys.forEach(function (k) {
      var rowsOf = idx.filter(function (x) { return x.write === w && x.s.dupKey === k && Number(x.s.row) > 0; })
        .map(function (x) { return Number(x.s.row); }).sort(function (a, b) { return a - b; });
      // The marked row's own skill records the marked row; every other skill
      // its first row on this book in the same write.
      if (k === marked.dupKey) keepFor[k] = String(marked.row);
      else if (rowsOf.length) keepFor[k] = String(rowsOf[0]);
      else missing.push(k);
    });
    if (missing.length) {
      throw new Error('The write that row belongs to has no row on this book for ' + missing.length +
        ' of the skills written twice, so it cannot stand for all of them. Pick Both stand or Not a conflict. ' +
        'Nothing was written.');
    }
  }

  if (!ensureSettlementsLogV1_()) {
    throw new Error('Could not open or create ' + PORTAL_SETTLEMENTS_TAB + '. Nothing was written.');
  }
  var t = readTabV1_(PORTAL_SETTLEMENTS_TAB);
  if (!t.ok) throw new Error('No settlements log.');
  if (t.col['DUP KEY'] === undefined || t.col['TRAINEE'] === undefined) {
    throw new Error(PORTAL_SETTLEMENTS_TAB + ' is missing its header row. Nothing was written.');
  }
  var when = new Date();
  var lines = g.openKeys.map(function (k) {
    return t.headers.map(function (h) {
      var H = String(h || '').trim().toUpperCase();
      if (H === 'WHEN') return when;
      if (H === 'TRAINEE') return trainee;
      if (H === 'TRAINEE NORM') return normNameV1_(trainee);
      if (H === 'TAB') return tab;
      if (H === 'DUP KEY') return k;
      if (H === 'DECISION') return dec;
      if (H === 'KEEP ROW') return keepFor[k] || '';
      if (H === 'SOURCE') return String(sourceTitle || g.src.title || '').trim();
      if (H === 'BY') return viewer.email;
      if (H === 'REASON') return clean_(why);
      if (H === 'VERSION') return PORTAL.VERSION;
      return '';
    });
  });
  // One write for every key, so the response is settled whole or not at all.
  t.sheet.getRange(t.sheet.getLastRow() + 1, 1, lines.length, lines[0].length).setValues(lines);
  forgetTabsV1_();
  auditRequiredV1_('DUPLICATE SETTLED', viewer.email,
    dec + ' | ' + trainee + ' | ' + tab + ' | one response, ' + lines.length + ' skills | ' + why.slice(0, 100),
    'The settlement for ' + trainee + ' was recorded.');

  var n = lines.length + (lines.length === 1 ? ' skill' : ' skills') + ' of this response';
  var msg = 'Settled for ' + n + '. Both submissions stay on file.';
  if (dec === 'BOTH_STAND') msg = 'Both stand, for ' + n + '. Recorded — Settle will stop raising it.';
  else if (dec === 'KEEP_ROW') msg = 'The write with row ' + String(keepRow).trim() + ' stands, for ' + n + '. Every row stays on file.';
  else if (dec === 'NOT_A_CONFLICT') msg = 'Marked not a conflict, for ' + n + '. Settle will stop raising it.';
  return { ok: true, message: msg };
}

/** One pair with both sides shaped for the settle screen (server → UI). */
function duplicatePairDetailV1(traineeName, tabName, dupKey) {
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may open a Settle pair.');
  }
  return duplicatePairDetailV1_(traineeName, tabName, dupKey);
}

/** One pair with both sides shaped for the settle screen. */
function duplicatePairDetailV1_(traineeName, tabName, dupKey) {
  var trainee = String(traineeName || '').trim();
  var tab = String(tabName || '').trim();
  var key = String(dupKey || '').trim();
  var person = null;
  traineesV1_().forEach(function (t) {
    if (!person && normNameV1_(t.name) === normNameV1_(trainee)) person = t;
  });
  if (!person) throw new Error('No trainee named "' + trainee + '".');

  var src = null;
  PORTAL_SOURCES.forEach(function (s) {
    if (!src && s.tab === tab) src = s;
  });
  if (!src) throw new Error('Unknown source tab ' + tab);

  var list, sides, group = null;
  if (key.indexOf('RESP:') === 0) {
    // PR6 (review RV3BI-N1): a whole response written twice - every doubled
    // skill of it not yet settled.
    group = responseGroupRowsV1_(person.name, tab, key);
    sides = group.open;
  } else {
    list = markCurrentV1_(submissionsFromV1_(src, person.norm), !!src.groupBy, !!src.oncePerDay);
    // Only a group still raised is a pair: the rows of one combined response
    // share a response id and are not one (I7).
    sides = list.filter(function (s) { return s.dupKey === key && s.possibleDuplicate; });
  }
  if (sides.length < 2) {
    throw new Error('That pair is no longer flagged. Reload Settle.');
  }

  var out = {
    trainee: person.name,
    tab: tab,
    source: src.title,
    dupKey: key,
    why: dupWhyV1_(key),
    sides: sides.map(function (s) {
      return {
        row: s.row,
        when: whenTextV1_(s.when),
        by: s.by || '',
        group: s.group || '',
        book: s.book || '',
        fields: (s.fields || []).slice(0, 12)
      };
    })
  };
  // PR6 (review RV3BI-N2): a name on two active rows - the two sides may be
  // two people's. The caution goes with the pair; settling it is refused (K1).
  var caution = k1CautionV1_(traineeK1V1_(person.name));
  if (caution) { out.ambiguous = true; out.caution = caution; }
  if (group) {
    out.keys = group.openKeys.slice();
    out.skills = group.openKeys.map(function (k) {
      var one = null;
      group.open.forEach(function (s) { if (!one && s.dupKey === k) one = s; });
      return (one && one.group) || '';
    });
  }
  return out;
}


/* ======================================================================
 * 88_Report.gs
 * ====================================================================== */

/**
 * Printable / PDF trainee reports from Field Training.
 *
 * Division can pull a full training report for anyone on the master —
 * including Cleared / Independent — and print or save as PDF from the browser.
 * No tracker menu. Raw rows are not altered.
 */

/**
 * Build a print-ready HTML report for one trainee (active or released).
 * Division only.
 */
function traineeReportHtmlV1(traineeName) {
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may pull a training report.');
  }
  var name = String(traineeName || '').trim();
  if (!normNameV1_(name)) throw new Error('Pick a trainee.');

  // Rule K1 (Phase 3b I1): the one active row of the name; with none, the
  // first row as before; with more than one, the report says so (caution).
  var k1 = traineeK1V1_(name);
  var person = k1.rec || (k1.ambiguous ? k1.active[0] : k1.rows[0]) || null;
  // JI14: a name that is only on another book's master that was left out
  // (JI10, JI12) is not "on the master" here, and the refusal says which book
  // was not searched and what the owner does about it - the left-out lines the
  // report itself would show (no file id). With none, the refusal is as before.
  if (!person) {
    var notSearched = otherBookReportLinesV1_().leftOut;
    throw new Error('No trainee named "' + name + '" on the master.' +
      (notSearched.length ? ' Not searched: ' + notSearched.join(' ') : ''));
  }

  var rec = recordForV1_(person.name);
  // A listed other spreadsheet left out of this report is said on it (no file
  // id). A caution about a book whose rows ARE in the report is a note, not
  // 'Not in this report' (cleanup P7b).
  var otherLines = otherBookReportLinesV1_();
  var leftOut = otherLines.leftOut;
  var skills = [];
  var matrixUnread = '';
  try { skills = skillsForV1_(person.norm); } catch (e) { skills = []; matrixUnread = 'could not be read'; }
  // U1-a (P11+ round 2): no rows from 05 SKILLS PROGRESS is not an empty
  // matrix when the tab, or its TRAINEE column, was never read. The header
  // then says 'Not read' and a 'Not in this report:' line says why. The read
  // is the one skillsForV1_ just made (cached).
  if (!matrixUnread) {
    var matrixTab = readTabAllV1_(PORTAL.TAB.SKILLS);
    if (!matrixTab.ok) matrixUnread = 'could not be read';
    else if (matrixTab.col['TRAINEE'] === undefined) matrixUnread = 'has no TRAINEE column, so no row on it could be matched to this trainee';
  }
  if (matrixUnread) {
    leftOut = leftOut.concat(['Skills: ' + PORTAL.TAB.SKILLS + ' ' + matrixUnread +
      '. No skill is counted or listed here; this is not a finding that none are signed off.']);
  }
  // U2 (v5): Drive would not say whether the TRACKER itself is in the trash.
  // The book opened and its rows are in this report, so it is a note, in the
  // words the desk shows (trashUnconfirmedWarningV1_), above the other books'.
  var trackerNote = trashUnconfirmedWarningV1_();
  var notes = (trackerNote ? [trackerNote] : []).concat(otherLines.notes);

  var esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };
  var dash = function (v) {
    var s = String(v == null ? '' : v).trim();
    return s ? esc(s) : '—';
  };
  var fmtDate = function (d) {
    if (!(d instanceof Date) || isNaN(d.getTime())) return '—';
    return esc(Utilities.formatDate(d, Session.getScriptTimeZone(), 'd MMM yyyy'));
  };
  var pulled = Utilities.formatDate(new Date(), Session.getScriptTimeZone(),
    "EEEE d MMMM yyyy 'at' h:mm a");
  var statusLabel = person.status || (person.closed ? 'Closed' : 'Active');
  // U1 (v5, P3-O4): the header counts the rows the Skills matrix table below
  // shows - this trainee's rows on the matrix, which the tracker builds for
  // the trainee's level - signed off / all, in every phase and status. It
  // came from clearanceAssessmentV1_, which counts nothing before Phase 4 or
  // for a closed trainee, so it read 0 / 0 above a table of signed skills.
  var total = skills.length;
  var signed = skills.filter(function (s) { return !!s.signed; }).length;
  var skillPct = total > 0 ? Math.round((signed / total) * 100) : 0;

  var bits = [];
  bits.push('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">');
  bits.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  bits.push('<title>Field Training report — ' + esc(person.name) + '</title>');
  bits.push('<link rel="preconnect" href="https://fonts.googleapis.com">');
  bits.push('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>');
  bits.push('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=swap">');
  bits.push('<style>');
  bits.push(':root{--navy:#0f1c14;--navy-2:#1a2e22;--gold:#c4a035;--ink:#142018;' +
    '--muted:#46566d;--line:#d4cfc4;--paper:#fffcf7;--ok:#2f7d4f;--stop:#a8342b}');
  bits.push('*{box-sizing:border-box}');
  bits.push('html,body{margin:0;padding:0;background:#e8ebe8;color:var(--ink);' +
    'font:11pt/1.45 "IBM Plex Sans",system-ui,sans-serif;' +
    '-webkit-font-smoothing:antialiased}');
  bits.push('.sheet{max-width:8.5in;margin:18px auto;background:var(--paper);' +
    'box-shadow:0 0 0 1px rgba(15,28,20,.12),0 18px 40px -28px rgba(0,0,0,.55);' +
    'padding:0 0 28px}');
  bits.push('.noprint{padding:14px 22px;background:#fff;border-bottom:1px solid var(--line);' +
    'display:flex;gap:12px;align-items:center;flex-wrap:wrap}');
  bits.push('.noprint button{appearance:none;border:0;background:var(--navy);color:#fff;' +
    'font:700 .85rem/1 "Oswald",sans-serif;letter-spacing:.12em;text-transform:uppercase;' +
    'padding:12px 18px;min-height:44px;cursor:pointer}');   // U3-a: a 44 px target whatever font loads
  bits.push('.noprint button:hover{background:var(--navy-2)}');
  bits.push('.noprint .hint{color:var(--muted);font-size:.9rem}');
  bits.push('.mast{background:var(--navy);color:#fff;padding:18px 28px 16px;' +
    'border-bottom:3px solid var(--gold)}');
  bits.push('.mast .county{font:700 .72rem/1 "Oswald",sans-serif;letter-spacing:.22em;' +
    'text-transform:uppercase;color:var(--gold);margin:0 0 6px}');
  bits.push('.mast .program{font:600 .7rem/1.2 "IBM Plex Sans",sans-serif;letter-spacing:.16em;' +
    'text-transform:uppercase;color:rgba(255,255,255,.72);margin:0}');
  bits.push('.title-block{padding:22px 28px 8px}');
  bits.push('h1{font:700 1.85rem/1.1 "Oswald",sans-serif;letter-spacing:.02em;' +
    'text-transform:uppercase;margin:0 0 6px;color:var(--navy)}');
  bits.push('.doc-type{font:600 .68rem/1 "Oswald",sans-serif;letter-spacing:.18em;' +
    'text-transform:uppercase;color:var(--gold);margin:0 0 10px}');
  bits.push('.pulled{margin:0;color:var(--muted);font-size:.86rem}');
  bits.push('.status-strip{display:grid;grid-template-columns:repeat(4,1fr);gap:0;' +
    'margin:16px 28px 8px;border:1px solid var(--line)}');
  bits.push('.status-strip .cell{padding:10px 12px;border-right:1px solid var(--line);' +
    'background:#f7f5f0}');
  bits.push('.status-strip .cell:last-child{border-right:0}');
  bits.push('.status-strip .k{display:block;font:600 .62rem/1 "Oswald",sans-serif;' +
    'letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin-bottom:4px}');
  bits.push('.status-strip .v{display:block;font-weight:600;font-size:.95rem;color:var(--navy)}');
  bits.push('.facts{display:grid;grid-template-columns:1fr 1fr;gap:0 28px;' +
    'margin:8px 28px 0;padding:12px 0;border-top:1px solid var(--line)}');
  bits.push('.facts .kv{display:flex;gap:10px;padding:3px 0;font-size:.92rem}');
  bits.push('.facts .k{min-width:8.5em;color:var(--muted);font-weight:500}');
  bits.push('.facts .v{color:var(--ink);font-weight:500}');
  bits.push('h2{font:700 .72rem/1 "Oswald",sans-serif;letter-spacing:.16em;' +
    'text-transform:uppercase;color:var(--navy);margin:22px 28px 10px;' +
    'padding-bottom:6px;border-bottom:2px solid var(--navy)}');
  bits.push('h2 .n{float:right;color:var(--muted);font-weight:600;letter-spacing:.08em}');
  bits.push('.table-wrap{margin:0 28px}');
  bits.push('table{border-collapse:collapse;width:100%;font-size:.86rem}');
  bits.push('th,td{border-bottom:1px solid var(--line);padding:7px 8px;text-align:left;' +
    'vertical-align:top}');
  bits.push('th{font:600 .62rem/1 "Oswald",sans-serif;letter-spacing:.12em;' +
    'text-transform:uppercase;color:var(--muted);background:#f3f1eb;border-bottom:1px solid #cfc9bc}');
  bits.push('tr.signed td{background:#eaf4ee}');
  bits.push('td.skill{font-weight:500}');
  bits.push('.mark{display:inline-block;font:700 .58rem/1 "Oswald",sans-serif;' +
    'letter-spacing:.1em;text-transform:uppercase;color:var(--ok);' +
    'border:1px solid #9fc9ae;padding:2px 5px}');
  bits.push('.sec{margin:0 28px 12px;padding:10px 12px;border-left:3px solid var(--gold);' +
    'background:#faf8f3}');
  bits.push('.sec .when{font:600 .68rem/1.3 "Oswald",sans-serif;letter-spacing:.1em;' +
    'text-transform:uppercase;color:var(--muted);margin:0 0 6px}');
  bits.push('.sec .fld{display:flex;gap:10px;padding:2px 0;font-size:.9rem}');
  bits.push('.sec .l{min-width:10em;color:var(--muted);flex:none}');
  bits.push('.foot{margin:28px 28px 0;padding-top:12px;border-top:1px solid var(--line);' +
    'color:var(--muted);font-size:.78rem}');
  bits.push('.foot .brand{font:600 .62rem/1 "Oswald",sans-serif;letter-spacing:.14em;' +
    'text-transform:uppercase;color:var(--navy);margin:0 0 4px}');
  bits.push('@media print{');
  bits.push('  html,body{background:#fff}');
  bits.push('  .sheet{margin:0;box-shadow:none;max-width:none}');
  bits.push('  .noprint{display:none!important}');
  bits.push('  .mast,.status-strip .cell,th,tr.signed td,.sec{');
  bits.push('    -webkit-print-color-adjust:exact;print-color-adjust:exact}');
  bits.push('  h2,.sec{break-inside:avoid}');
  bits.push('  @page{margin:.55in .6in;size:letter}');
  bits.push('}');
  bits.push('@media(max-width:700px){');
  bits.push('  .status-strip{grid-template-columns:1fr 1fr}');
  bits.push('  .status-strip .cell:nth-child(2){border-right:0}');
  bits.push('  .facts{grid-template-columns:1fr}');
  bits.push('  .title-block,.mast,.table-wrap,.sec,h2,.foot,.facts{padding-left:16px;padding-right:16px;margin-left:16px;margin-right:16px}');
  bits.push('  .mast,.title-block{margin-left:0;margin-right:0;padding-left:16px;padding-right:16px}');
  bits.push('  h2,.facts,.table-wrap,.sec,.foot{margin-left:16px;margin-right:16px}');
  bits.push('}');
  // Joint review UI-PRE-2: on a phone the skills table (425 px in 390) scrolled
  // the whole page sideways. On screen it scrolls inside its own box; print is
  // as before (this rule is screen only).
  bits.push('@media screen{.table-wrap{overflow-x:auto}}');
  bits.push('</style></head><body><div class="sheet">');

  bits.push('<div class="noprint"><button type="button" onclick="window.print()">Print / Save as PDF</button>');
  bits.push('<span class="hint">Browser print dialog → Save as PDF. Letter size recommended.</span></div>');

  bits.push('<header class="mast">');
  bits.push('<p class="county">' + esc(PORTAL.COUNTY) + '</p>');
  bits.push('<p class="program">' + esc(PORTAL.PRODUCT) + ' · Official trainee report</p>');
  bits.push('</header>');

  bits.push('<div class="title-block">');
  bits.push('<p class="doc-type">Training record summary</p>');
  bits.push('<h1>' + esc(person.name) + '</h1>');
  bits.push('<p class="pulled">Pulled ' + esc(pulled) + ' by ' + esc(viewer.email) + '</p>');
  leftOut.forEach(function (w) {
    bits.push('<p class="pulled" style="color:var(--stop);margin-top:6px"><b>Not in this report:</b> ' + esc(w) + '</p>');
  });
  notes.forEach(function (w) {
    bits.push('<p class="pulled" style="margin-top:6px"><b>Note:</b> ' + esc(w) + '</p>');
  });
  if (k1.ambiguous) {
    bits.push('<p class="pulled" data-k1="caution" style="color:var(--stop);margin-top:8px;font-weight:600">' +
      esc(k1CautionV1_(k1)) + ' ' + esc(k1RowNoteV1_(k1, person)) + '</p>');
  }
  bits.push('</div>');

  bits.push('<div class="status-strip">');
  bits.push('<div class="cell"><span class="k">Status</span><span class="v">' + dash(statusLabel) + '</span></div>');
  bits.push('<div class="cell"><span class="k">Level</span><span class="v">' + dash(person.level) + '</span></div>');
  bits.push('<div class="cell"><span class="k">Phase</span><span class="v">' + dash(person.phase) + '</span></div>');
  bits.push('<div class="cell"><span class="k">Skills signed</span><span class="v">' +
    (matrixUnread ? 'Not read' : total
      ? esc(String(signed)) + ' / ' + esc(String(total)) +
        ' <span style="color:var(--muted);font-weight:500">(' + esc(String(skillPct)) + '%)</span>'
      : 'None on the matrix') +
    '</span></div>');
  bits.push('</div>');

  bits.push('<div class="facts">');
  bits.push('<div><div class="kv"><span class="k">Training officer</span><span class="v">' +
    dash(person.fto) + '</span></div>');
  bits.push('<div class="kv"><span class="k">Shift</span><span class="v">' +
    dash(person.shift) + '</span></div></div>');
  bits.push('<div><div class="kv"><span class="k">Started</span><span class="v">' +
    fmtDate(person.started) + '</span></div>');
  if (person.closed) {
    bits.push('<div class="kv"><span class="k">Outcome</span><span class="v">' +
      'Released / cleared — prior record retained</span></div>');
  } else {
    bits.push('<div class="kv"><span class="k">Program</span><span class="v">In training</span></div>');
  }
  bits.push('</div></div>');

  if (skills.length) {
    bits.push('<h2>Skills matrix <span class="n">' + esc(String(skills.length)) + '</span></h2>');
    bits.push('<div class="table-wrap" tabindex="0" role="region" aria-label="Skills matrix"><table><thead><tr>');
    bits.push('<th>Skill</th><th>Readiness</th><th>Successful</th><th>Independent</th>');
    bits.push('<th>Dates</th><th>FTOs</th></tr></thead><tbody>');
    skills.forEach(function (s) {
      var signedOff = !!s.signed;
      bits.push('<tr' + (signedOff ? ' class="signed"' : '') + '><td class="skill">' +
        esc(s.skill) + '</td><td>' +
        (signedOff ? '<span class="mark">Signed off</span>' : dash(s.readiness)) +
        '</td><td>' + esc(String(s.successful)) + '</td><td>' +
        esc(String(s.independent)) + '</td><td>' +
        esc(String(s.distinctDates)) + '</td><td>' +
        esc(String(s.distinctFtos)) + '</td></tr>');
    });
    bits.push('</tbody></table></div>');
  }

  (rec.sections || []).forEach(function (part) {
    var rows = (part.current || []).concat(part.earlier || []);
    bits.push('<h2>' + esc(part.title) + ' <span class="n">' +
      esc(String(part.count != null ? part.count : rows.length)) + '</span></h2>');
    if (!rows.length) {
      bits.push('<p class="pulled" style="margin:0 28px 12px">None on file.</p>');
      return;
    }
    rows.forEach(function (s) {
      bits.push('<div class="sec"><div class="when">' + esc(s.when || 'Undated') +
        (s.by ? ' · ' + esc(s.by) : '') +
        (s.current ? ' · current' : '') +
        (s.group ? ' · ' + esc(s.group) : '') + '</div>');
      (s.fields || []).forEach(function (f) {
        bits.push('<div class="fld"><span class="l">' + esc(f.label) + '</span><span>' +
          esc(f.value) + '</span></div>');
      });
      bits.push('</div>');
    });
  });

  bits.push('<footer class="foot">');
  bits.push('<p class="brand">' + esc(PORTAL.COUNTY) + ' · ' + esc(PORTAL.PRODUCT) + '</p>');
  bits.push('<p>Read-only snapshot of the vault as of the pull date. Nothing in this report was edited. ' +
    esc(PORTAL.VERSION) + '</p>');
  bits.push('</footer>');
  bits.push('</div></body></html>');

  auditV1_('REPORT PULLED', viewer.email, person.name + (person.closed ? ' | closed' : ''));
  return bits.join('');
}


/* ======================================================================
 * 90_Staging.gs
 * ====================================================================== */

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


/* ======================================================================
 * 91_Record.gs
 * ====================================================================== */

/**
 * Permanent writers that used to stop at "stage it for the tracker."
 *
 * Sign-off: append 21 SKILL SIGN-OFF LOG, close the queue row, touch the matrix.
 * Coaching: FTO / Division file a note on PORTAL COACHING.
 * Assign: Division sets ASSIGNED FTO from Field Training.
 * Matrix seed: after enroll, put catalog rows on 05 SKILLS PROGRESS when possible.
 */

var PORTAL_OVERRIDE_MARKER = '[THRESHOLD OVERRIDE]';
var PORTAL_CATALOG_TAB = '15 SKILL CATALOG';

/* Every write here and in 30_WebApp.gs runs under the portal lock, and the
 * sheet changes it made are flushed BEFORE the lock is released: the next
 * execution re-reads the tabs under the lock (rule W's content checks, rule
 * V's live row) and must see this one's rows, not a pending batch. Flushed on
 * a refusal or a failure too, since a write can fail after an earlier append. */
function withPortalWriteLockV1_(fn) {
  return withPortalLockV1_(function () {
    var out;
    try {
      out = fn();
    } catch (e) {
      try { flushPortalWritesV1_(); } catch (eF) {}   // the write's own error is the one reported
      throw e;
    }
    flushPortalWritesV1_();
    return out;
  });
}
function flushPortalWritesV1_() {
  if (typeof SpreadsheetApp !== 'undefined' && SpreadsheetApp && typeof SpreadsheetApp.flush === 'function') {
    SpreadsheetApp.flush();
  }
}

/** Approve — permanent. expect: the desk row the page showed (Interface D,
 *  shared rule V): { trainee, skill, skillId, requestId, requested }. */
function approveSignoffV1(row, reason, requestId, expect) {
  return withPortalWriteLockV1_(function () {
    return recordSignoffDecisionV1_(row, reason, requestId, 'Approve sign-off', expect);   // rule K1 inside
  });
}

/** Return — permanent (RETURNED on the queue, row on the sign-off log). */
function returnSignoffV1(row, reason, requestId, expect) {
  return withPortalWriteLockV1_(function () {
    return recordSignoffDecisionV1_(row, reason, requestId, 'Return for more evidence', expect);   // rule K1 inside
  });
}

/** Rule K1 for a write keyed by a trainee name, for the Training Division. */
function refuseIfDivisionTraineeAmbiguousV1_(name) {
  if (resolveViewerV1_(whoIsVisitingV1_()).role !== PORTAL.ROLE.DIVISION) return;
  refuseIfTraineeAmbiguousV1_(name);
}

/* The typed reason (R8; SPEC section 3: no canned rationale, a reason in the
 * decider's own words). The minimum is counted on the person's own words
 * only (review F2): every bracketed override marker (as recognised below) is
 * taken out, the rest is put in Unicode NFC (so a decomposed 'e' + U+0301 is
 * the one letter it shows), the invisible characters (U+200B-U+200D, U+2060,
 * U+FEFF, U+00C2, the soft hyphen U+00AD) and all whitespace are removed,
 * and then only letters (\p{L}) and decimal digits (\p{Nd}) are counted, in
 * any script (the V8 runtime this project declares in appsscript.json reads
 * \p{...} with the u flag). Combining marks, punctuation, symbols, emoji and
 * other numerals (circled digits, superscripts, Roman numerals) do not count,
 * and a combining mark does not stop the letter it sits on from counting.
 * The minimum itself is unchanged (8). The page checks the same way, but
 * this is the check that decides. */
var PORTAL_REASON_MIN_V1 = 8;
var PORTAL_REASON_INVISIBLE_V1 = /[\u200B-\u200D\u2060\uFEFF\u00C2\u00AD]/g;
var PORTAL_REASON_LETTERS_V1 = /[\p{L}\p{Nd}]/gu;
/* The override marker (review F1): '[', THRESHOLD, OVERRIDE, ']'. The
 * brackets are required: the words alone are the person's own words, never
 * the marker. Matched character by character on the Unicode NFKC form,
 * lower-cased, with the invisible characters above read as nothing, so any
 * case, any whitespace or none (space, NBSP, U+3000), full-width brackets
 * (U+FF3B, U+FF3D) and full-width letters all read as the marker. Each match
 * is a span of the reason as typed, so only the marker itself is ever taken
 * out of the person's text. */
var PORTAL_OVERRIDE_FOLDED_V1 = '\\[\\s*threshold\\s*override\\s*\\]';
var PORTAL_REASON_INVISIBLE_ONE_V1 = /^[\u200B-\u200D\u2060\uFEFF\u00C2\u00AD]$/;
/** [start, end) of each override marker typed in s, in s's own positions. */
function overrideMarkerSpansV1_(s) {
  s = String(s == null ? '' : s);
  var folded = '', from = [], to = [];
  for (var i = 0; i < s.length;) {
    var c = s.charCodeAt(i);
    var n = c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length &&
      s.charCodeAt(i + 1) >= 0xDC00 && s.charCodeAt(i + 1) <= 0xDFFF ? 2 : 1;
    var ch = s.substr(i, n);
    var f = PORTAL_REASON_INVISIBLE_ONE_V1.test(ch) ? '' : ch.normalize('NFKC').toLowerCase();
    for (var k = 0; k < f.length; k++) { folded += f.charAt(k); from.push(i); to.push(i + n); }
    i += n;
  }
  var re = new RegExp(PORTAL_OVERRIDE_FOLDED_V1, 'g'), m, spans = [];
  while ((m = re.exec(folded))) spans.push([from[m.index], to[m.index + m[0].length - 1]]);
  return spans;
}
/** Does this reason carry the override marker (bracketed, in any form)? */
function overrideMarkedV1_(why) {
  return overrideMarkerSpansV1_(why).length > 0;
}
/* Joint review S3-LOOKALIKE-MARKER, for the I6 refusal only: letters that
 * show as a blank (Hangul fillers U+3164, U+115F, U+1160, U+FFA0; Braille
 * blank U+2800) are read as nothing, and the Cyrillic and Greek capitals that
 * look like Latin letters are read as those letters. The stored reason is
 * never folded: it stays exactly as typed. */
var PORTAL_REASON_BLANK_LETTERS_V1 = /[\u3164\u115F\u1160\uFFA0\u2800]/g;
var PORTAL_REASON_LOOKALIKE_V1 = {
  '\u0410': 'A', '\u0412': 'B', '\u0415': 'E', '\u041A': 'K', '\u041C': 'M', '\u041D': 'H',
  '\u041E': 'O', '\u0420': 'P', '\u0421': 'C', '\u0422': 'T', '\u0425': 'X',                  // Cyrillic
  '\u0391': 'A', '\u0392': 'B', '\u0395': 'E', '\u0397': 'H', '\u0399': 'I', '\u039A': 'K', '\u039C': 'M',
  '\u039D': 'N', '\u039F': 'O', '\u03A1': 'P', '\u03A4': 'T', '\u03A7': 'X', '\u03A5': 'Y', '\u0396': 'Z'   // Greek
};
var PORTAL_REASON_LOOKALIKE_RE_V1 = new RegExp('[' +
  '\\u0410\\u0412\\u0415\\u041A\\u041C\\u041D\\u041E\\u0420\\u0421\\u0422\\u0425' +
  '\\u0391\\u0392\\u0395\\u0397\\u0399\\u039A\\u039C\\u039D\\u039F\\u03A1\\u03A4\\u03A7\\u03A5\\u0396]', 'g');
/** For the I6 refusal only (review S3): does a plain approval's reason carry
 *  the bracketed marker, read as typed OR with every format character
 *  (\p{Cf}), every non-spacing mark (\p{Mn}) and the reason normaliser's set
 *  removed? A marker with U+2063, U+200E, U+034F or U+180E inside it shows
 *  on the log as the marker, but the override recogniser above does not see
 *  it, so a plain approval would store it as typed. The recogniser and the
 *  stored canonical text (overrideCanonicalV1_) are unchanged. Also read
 *  with blank-looking letters out and look-alike capitals folded (above). */
function plainReasonMarkedV1_(why) {
  var s = String(why == null ? '' : why);
  var bare = s.replace(/[\p{Cf}\p{Mn}]/gu, '').replace(PORTAL_REASON_INVISIBLE_V1, '');
  var folded = bare.replace(PORTAL_REASON_BLANK_LETTERS_V1, '')
    .replace(PORTAL_REASON_LOOKALIKE_RE_V1, function (c) { return PORTAL_REASON_LOOKALIKE_V1[c]; });
  return overrideMarkedV1_(s) || overrideMarkedV1_(bare) || overrideMarkedV1_(folded);
}
/** The reason with every override marker taken out, with the spaces or tabs
 *  that directly follow each one; nothing else is touched. Repeated until no
 *  marker is left (a marker typed around another one is a marker too). */
function overrideStrippedV1_(why) {
  var s = String(why == null ? '' : why);
  for (;;) {
    var spans = overrideMarkerSpansV1_(s);
    if (!spans.length) return s;
    var out = '', at = 0;
    for (var j = 0; j < spans.length; j++) {
      out += s.slice(at, spans[j][0]);
      at = spans[j][1];
      while (at < s.length && (s.charAt(at) === ' ' || s.charAt(at) === '\t' || s.charAt(at) === '\u00A0')) at++;
    }
    s = out + s.slice(at);
  }
}
/** An override reason as it is stored: exactly one canonical
 *  '[THRESHOLD OVERRIDE] ' at the front, as the tracker's own writer leads
 *  an override with the marker (recordDecisionForRowV20_1_), then the
 *  person's text as typed with only the markers they typed taken out
 *  (review F1: their words, invisible characters and line breaks stay). */
function overrideCanonicalV1_(why) {
  return PORTAL_OVERRIDE_MARKER + ' ' + overrideStrippedV1_(why).trim();
}
/** The reason as it is counted: markers out, NFC, then every invisible
 *  character and all whitespace removed. */
function reasonOwnWordsV1_(why) {
  return overrideStrippedV1_(why).normalize('NFC').replace(PORTAL_REASON_INVISIBLE_V1, '').replace(/\s+/g, '');
}
/** How many letters and decimal digits (any script) the person's own words hold. */
function reasonLetterCountV1_(why) {
  return (reasonOwnWordsV1_(why).match(PORTAL_REASON_LETTERS_V1) || []).length;
}
/** '' when the reason is the decider's own words, at least the minimum long;
 *  otherwise the refusal. typeWhy is the action's own 'Type why ...' line. */
function signoffReasonProblemV1_(why, typeWhy) {
  var raw = String(why == null ? '' : why);
  var visible = raw.replace(PORTAL_REASON_INVISIBLE_V1, '');
  var own = reasonOwnWordsV1_(raw);
  var letters = reasonLetterCountV1_(raw);
  if (!own && overrideMarkedV1_(raw)) {
    return 'Your reason is only the ' + PORTAL_OVERRIDE_MARKER + ' marker. Type why, in your own ' +
      'words, next to it. It goes on the permanent record in your name. Nothing was written.';
  }
  if (!own) {
    if (visible === raw) return typeWhy;                // blank, or spaces only
    return 'Your reason has no words in it, only spaces or invisible characters. Type why, in your ' +
      'own words. It goes on the permanent record in your name. Nothing was written.';
  }
  if (!letters) {
    return 'Your reason has no words in it, only punctuation, symbols or invisible characters. Type ' +
      'why, in your own words. It goes on the permanent record in your name. Nothing was written.';
  }
  if (letters < PORTAL_REASON_MIN_V1) {
    return typeWhy + ' At least ' + PORTAL_REASON_MIN_V1 + ' letters or digits of your own words: the ' +
      PORTAL_OVERRIDE_MARKER + ' marker, punctuation, symbols, spaces and invisible characters do not ' +
      'count. Nothing was written.';
  }
  return '';
}

/* Shared rule V (Interface D, Phase 3 D2). A row number is only where a
 * request WAS when the page read the desk: the tracker appends READY rows
 * without a REQUEST ID and re-sorts the queue (refreshSkillValidationQueueV19_,
 * sortQueueByTraineeV20_), so the same number can name another trainee's
 * skill by the time Approve is pressed. Every approve / return therefore says
 * which request it means, and the live row is re-read under the lock and must
 * be that request before anything is written. The two refusals below are
 * matched by the page (STALE_REFUSALS_ in Index.html), which reloads the desk. */
var PORTAL_SIGNOFF_CHANGED_V1 = 'This request has changed since you opened it. Nothing was written.';
var PORTAL_SIGNOFF_RELOAD_V1 = 'Reload the page and try again. Nothing was written.';
/* Verifier v4 I6: a plain approval (expect.gate 'ready', the gate open) whose
 * reason carries the bracketed marker would be stored as typed and read on
 * the log like an override that never happened. It is refused instead (and
 * the marker is also looked for with format characters and non-spacing marks
 * removed: review S3, plainReasonMarkedV1_). The page sends the reason and
 * shows this answer, or the rule V refusal if the skill is no longer READY
 * (review I6R1-a). Bare words stay ordinary text. */
var PORTAL_PLAIN_MARKED_V1 = 'This skill is ready for validation, so this is not an override. Remove ' +
  PORTAL_OVERRIDE_MARKER + ' from the reason and try again. Nothing was written.';

/* Review F1 (explicit intent). The page says which kind of approval it is
 * sending, in expect.gate: 'ready' for a plain Approve / Accept, which it
 * offers only where the gate opened with no override, and 'override' for
 * Approve as override, whose reason the page sends with the canonical marker
 * in front (the person does not type it). With 'ready', the approval is never
 * an override, whatever the reason holds: if the gate no longer opens, the
 * request has changed since the page read it (the rule V refusal, so the page
 * reads the desk again). With 'override', it is an override and the marker is
 * stored in canonical form. A call without expect.gate (an older page) is an
 * override exactly when its reason carries the bracketed marker.
 * Re-review R3: the gate is exactly the string 'ready' or 'override', or
 * absent (undefined or null). Another case, padding, '', an array, an object,
 * a number or a boolean is no approval this page sends: the unknown-gate
 * refusal, whatever the reason says. */
function signoffGateIntentV1_(expect) {
  if (!expect || typeof expect !== 'object' || expect.gate === undefined || expect.gate === null) return '';
  if (expect.gate === 'ready' || expect.gate === 'override') return expect.gate;
  throw new Error('This screen sent an approval of a kind the portal does not know. ' + PORTAL_SIGNOFF_RELOAD_V1);
}
/** Re-review R1: for a plain approval (expect.gate 'ready'), the rule V
 *  refusal when the gate no longer opens for the request the page showed,
 *  read BEFORE the reason is checked, so it is the answer whatever the reason
 *  says. The same for a row that now holds another request (review S4: the
 *  full path's own words) or was decided since (the R1 follow-up). '' while
 *  the gate opens, and '' where the queue or the row cannot be read here: the
 *  full path refuses those in its own words. */
function signoffReadyGateStaleV1_(row, requestId, expect) {
  var t = readTabV1_(PORTAL.TAB.QUEUE);
  if (!t.ok || t.col['TRAINEE'] === undefined || t.col['SKILL'] === undefined) return '';
  var r;
  try { r = requireLocalRowV1_(t, row, 'decide that sign-off'); } catch (e) { return ''; }
  var live = t.rows[r - t.firstDataRow] || [];
  var want = String(expect.requestId == null || expect.requestId === '' ?
    (requestId == null ? '' : requestId) : expect.requestId).trim();
  // Review S4: the row now holds another request. The full rule V refusal,
  // in the full path's own words, ahead of the reason (as R1 is).
  var changed = signoffExpectMismatchV1_(t, live, expect, want);
  if (changed) {
    return PORTAL_SIGNOFF_CHANGED_V1 + ' Row ' + r + ' on ' + PORTAL.TAB.QUEUE + ' now holds ' + changed + '.';
  }
  // R1 follow-up: a row decided since the page read it (a second tab) is
  // refused in the full path's own words, which say exactly that, ahead of
  // the gate, whose reading of the matrix would only imply it.
  var decided = signoffRowDecidedV1_(t, live);
  if (decided) return decided;
  var trainee = String(live[t.col['TRAINEE']] || '').trim();
  if (!normNameV1_(trainee)) return '';
  var skill = String(live[t.col['SKILL']] || '').trim();
  var skillId = t.col['SKILL ID'] !== undefined ? String(live[t.col['SKILL ID']] || '').trim() : '';
  return portalEvidenceGateV1_('Approve sign-off', trainee, skill, skillId, '', 'ready');
}
/** The refusal for a queue row decided since the page read it (another tab,
 *  or the tracker): its RECORD STATUS is not OPEN, or a DECISION is already
 *  on it. '' when neither, or when the column is not there to read (the full
 *  path refuses a missing header in its own words). */
function signoffRowDecidedV1_(t, live) {
  if (t.col['RECORD STATUS'] !== undefined) {
    var status = String(live[t.col['RECORD STATUS']] || '').trim();
    if (status !== 'OPEN') return 'That row is ' + (status || 'blank') + ', not OPEN. Nothing was written.';
  }
  if (t.col['DECISION'] !== undefined) {
    var already = String(live[t.col['DECISION']] || '').trim();
    if (already) {
      return 'A decision is already on that row (' + already +
        '). Nothing was written. Reload — if it is still open in the tracker, finish or clear it there.';
    }
  }
  return '';
}
/** Whether an approval with this intent ('ready', 'override' or '') and
 *  reason is an override. */
function signoffIsOverrideV1_(intent, why) {
  if (intent === 'override') return true;
  if (intent === 'ready') return false;
  return overrideMarkedV1_(why);
}

/** Trim, NBSP to space, the invisible characters a paste or a mis-decoded
 *  export leaves (U+200B-U+200D, U+FEFF, U+00C2) removed, runs of space
 *  collapsed, lower case: the comparison rule V calls normalised. */
function signoffMatchNormV1_(s) {
  return String(s == null ? '' : s).replace(/[\u200B-\u200D\uFEFF\u00C2]/g, '')
    .replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Whether a call said which request it means: an object naming a trainee. */
function signoffExpectGivenV1_(expect) {
  return !!expect && typeof expect === 'object' && !!signoffMatchNormV1_(expect.trainee);
}

/** '' when the live queue row is the request the page showed, else why not.
 *  Trainee AND skill must match, normalised. A skill matches by name, or by
 *  SKILL ID when both sides carry one; two different SKILL IDs never match.
 *  The REQUEST IDs must match when both sides have one, and a request the
 *  page showed WITH an id is not a row that has none: ids are never removed,
 *  so that row is another request, and its decision must not carry this id. */
function signoffExpectMismatchV1_(t, live, expect, pageRequestId) {
  var cell = function (h) {
    return t.col[h] === undefined ? '' : String(live[t.col[h]] == null ? '' : live[t.col[h]]).trim();
  };
  if (signoffMatchNormV1_(expect.trainee) !== signoffMatchNormV1_(cell('TRAINEE'))) {
    return 'a different trainee';
  }
  var wantId = String(expect.skillId == null ? '' : expect.skillId).trim();
  var haveId = cell('SKILL ID');
  if (wantId && haveId && wantId !== haveId) return 'a different skill';
  var sameName = signoffMatchNormV1_(expect.skill) === signoffMatchNormV1_(cell('SKILL'));
  if (!sameName && !(wantId && haveId && wantId === haveId)) return 'a different skill';
  var want = String(pageRequestId == null ? '' : pageRequestId).trim();
  var have = cell('REQUEST ID');
  if (want && have && want !== have) return 'a different request';
  if (want && !have) return 'a request without the id this screen showed';
  return '';
}

/**
 * One writer for Division sign-off decisions from Field Training.
 * Mirrors the tracker's recordDecisionForRow gates that matter here:
 * OPEN only, typed reason, no prior DECISION, request-id match, evidence gate
 * on Approve, then append the permanent log and close the queue row.
 */
function recordSignoffDecisionV1_(row, reason, requestId, decision, expect) {
  // Read-check-write: only ever under the portal lock (B-07).
  if (PORTAL_LOCK_DEPTH_V1 < 1) {
    return withPortalWriteLockV1_(function () {
      return recordSignoffDecisionV1_(row, reason, requestId, decision, expect);
    });
  }
  requireWritableV1_('record a sign-off decision');
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may decide a sign-off.');
  }
  var why = String(reason || '').trim();
  // Review F1: what kind of approval the page sent (expect.gate), and so
  // whether this is an override. Read before the reason (re-review R1, R3):
  // a gate of no known kind is refused, and a plain approval whose gate no
  // longer opens is the rule V refusal, whatever the reason says.
  var intent = decision === 'Approve sign-off' && signoffExpectGivenV1_(expect) ?
    signoffGateIntentV1_(expect) : '';
  if (intent === 'ready') {
    var stale = signoffReadyGateStaleV1_(row, requestId, expect);
    if (stale) throw new Error(stale);
  }
  var reasonProblem = signoffReasonProblemV1_(why,
    'Type why you are deciding this. It goes on the permanent record in your name.');
  if (reasonProblem) throw new Error(reasonProblem);
  // Rule V: a call that does not say which request it means (an older page)
  // is refused before anything is read.
  if (!signoffExpectGivenV1_(expect)) {
    throw new Error('This screen did not say which request it was showing. ' + PORTAL_SIGNOFF_RELOAD_V1);
  }
  // An override is stored with one canonical marker in front (P6a); a plain
  // approval is stored as typed.
  if (decision === 'Approve sign-off' && signoffIsOverrideV1_(intent, why)) why = overrideCanonicalV1_(why);

  var t = readTabV1_(PORTAL.TAB.QUEUE);
  if (!t.ok) throw new Error('No queue.');
  var r = requireLocalRowV1_(t, row, 'decide that sign-off');

  var need = ['DECISION', 'DECIDED BY', 'DECISION DATE', 'RATIONALE', 'RECORD STATUS'];
  var missing = [];
  need.forEach(function (h) { if (t.col[h] === undefined) missing.push(h); });
  if (missing.length) {
    throw new Error('The queue is missing ' + missing.join(', ') +
      '. Nothing was written. Fix the header row in the tracker first.');
  }

  var live = t.rows[r - t.firstDataRow] || [];
  var want = String(expect.requestId == null || expect.requestId === '' ?
    (requestId == null ? '' : requestId) : expect.requestId).trim();
  var have = t.col['REQUEST ID'] === undefined ? ''
           : String(live[t.col['REQUEST ID']] || '').trim();
  // Rule V: the live row, read under the lock, must be the request the page
  // showed - same trainee, same skill, same REQUEST ID where both have one.
  var changed = signoffExpectMismatchV1_(t, live, expect, want);
  if (changed) {
    throw new Error(PORTAL_SIGNOFF_CHANGED_V1 + ' Row ' + r + ' on ' + PORTAL.TAB.QUEUE +
      ' now holds ' + changed + '.');
  }
  // Rule K1 (Phase 3b I1; review ID-1): the trainee on the row this call
  // writes, read here under the lock once rule V has matched it to the page.
  // It used to be the trainee of the request the requestId argument named,
  // so a call naming another open request wrote this row unchecked.
  refuseIfTraineeAmbiguousV1_(t.col['TRAINEE'] === undefined ? '' : live[t.col['TRAINEE']]);

  var decided = signoffRowDecidedV1_(t, live);
  if (decided) throw new Error(decided);

  // One request, one permanent sign-off from the portal. Any row already on
  // the log for this REQUEST ID, whatever its decision, refuses the write.
  // This is STRICTER than the tracker's own writer (recordDecisionForRow,
  // byRequestId), which refuses only the SAME decision again and records a
  // contradicting one (e.g. a Return after an Approve on a reopened row) with
  // SUPERSEDES naming the earlier decision. A correction of that kind is
  // therefore made in the tracker, not here. Whether the portal should also
  // write superseding decisions is an open policy question.
  // The verified row's own REQUEST ID, and no other (rule V): an id the page
  // showed is never stamped on a row that does not carry it.
  var rid = have;
  if (rid) {
    // Joint review PJ33 (RVPJ31-3): a REQUEST ID on more than one row of this
    // read (a hand copy) is refused here, before anything is written, as the
    // tracker refuses it (round 6 TR36). signoffQueueRowAgainV1_'s check after
    // the 21 append stays as a last guard.
    var dup = signoffRequestDuplicateV1_(t, rid);
    if (dup) throw new Error(dup);
    var already = signoffForRequestV1_(rid);
    if (already) {
      throw new Error('Request ' + rid + ' already has a permanent sign-off on ' + PORTAL.TAB.SIGNOFF +
        (already.decisionId ? ' (' + already.decisionId + ')' : '') + (already.decision ? ': ' +
        already.decision : '') + '. Nothing was written. Reload to see the queue as it is now.');
    }
  }

  var trainee = String(live[t.col['TRAINEE']] || '').trim();
  var skill = String(live[t.col['SKILL']] || '').trim();
  var skillId = t.col['SKILL ID'] !== undefined
    ? String(live[t.col['SKILL ID']] || '').trim() : '';
  if (!normNameV1_(trainee)) throw new Error('That queue row has no trainee. Nothing was written.');

  var gate = portalEvidenceGateV1_(decision, trainee, skill, skillId, why, intent);
  if (gate) throw new Error(gate);
  if (intent === 'ready' && plainReasonMarkedV1_(why)) throw new Error(PORTAL_PLAIN_MARKED_V1);   // I6, S3

  if (!ensureSignoffLogV1_()) {
    throw new Error('Could not open or create ' + PORTAL.TAB.SIGNOFF +
      ', so nothing was written. A decision with nowhere permanent to live is worse than none.');
  }

  var today = new Date();
  today.setHours(0, 0, 0, 0);
  var decisionId = 'SD-P-' + String(new Date().getTime());
  var recordStatus = decision === 'Return for more evidence' ? 'RETURNED' : 'RECORDED';

  // 1. The permanent record. If this fails nothing else has been written.
  try {
    appendSignoffLogV1_({
      decisionId: decisionId,
      when: new Date(),
      trainee: trainee,
      skill: skill,
      skillId: skillId,
      decision: decision,
      decidedBy: viewer.email,
      decidedByPersonId: registryPersonIdForEmailV1_(viewer.email),
      decisionDate: today,
      rationale: why,
      sourceRow: r,
      requestId: rid
    });
  } catch (eLog) {
    throw new Error('The permanent sign-off could not be written to ' + PORTAL.TAB.SIGNOFF +
      ' (' + String((eLog && eLog.message) || eLog) + '). Nothing was written.');
  }

  // 2. The queue row. The permanent row exists now, so a failure here must say so.
  // Joint review PJ31 (RVTR6-LOCKS-3): the tracker sorts 20 under its own
  // lock after every recorded decision and every skills submission, and a
  // lock of another Apps Script project does not exclude this one, so row r
  // may hold another request by now. The request is found again here, just
  // before the write (signoffQueueRowAgainV1_), its five cells are written on
  // that row, and the request is found again to see them (signoffQueueCloseV1_,
  // joint review PJ34). When it cannot be found again, or is no longer OPEN
  // with a blank DECISION, nothing is written to 20.
  // Joint review PJ35 (RVPJ31-4): this narrows the race with the tracker's
  // sort to the gap between that one read and the write; it does not remove
  // it. A sort in that gap puts the cells on another request's row, or splits
  // them over two rows; the request is then not found with the decision, and
  // the answer names the row written and the request it holds now. The root
  // fix is on the tracker side (stop physically sorting 20). Whenever the
  // request is not closed, the answer says so (notClosed), and the audit
  // detail says which happened: nothing written to 20, written to row N (with
  // the REQUEST ID read back there), or closed on row N.
  var qRow = r, notClosed = '', wroteRow = 0, wroteHolds = '', decidedMeanwhile = false, closedRow = 0;
  var again = signoffQueueRowAgainV1_(rid, r, trainee, skillId, skill);
  if (again.row) qRow = again.row;
  if (again.why) {
    notClosed = again.why;
    decidedMeanwhile = !!again.other;
  } else {
    try {
      var shut = signoffQueueCloseV1_(again.t, again.row, [['DECISION', decision], ['DECIDED BY', viewer.email],
        ['DECISION DATE', today], ['RATIONALE', clean_(why)], ['RECORD STATUS', recordStatus]],
        rid, trainee, skillId, skill);
      notClosed = shut.why || '';
      if (notClosed) { wroteRow = again.row; wroteHolds = shut.there; } else closedRow = shut.row;
    } catch (eQ) {
      forgetTabsV1_();
      throw new Error('The permanent sign-off ' + decisionId + ' WAS written to ' + PORTAL.TAB.SIGNOFF +
        ', but queue row ' + qRow + ' on ' + PORTAL.TAB.QUEUE + ' could not be closed (' +
        String((eQ && eQ.message) || eQ) + '). Do not decide it again: close that row by hand in ' +
        'the tracker, marked ' + recordStatus + '.');
    }
  }

  // 3. The matrix: a convenience so clearance sees the decision before the
  //    tracker's next rebuild. Its outcome is reported, never assumed.
  var matrixRows = 0, matrixError = '';
  try {
    matrixRows = touchMatrixAfterSignoffV1_(trainee, skill, skillId, decision, viewer.email, today, why) || 0;
  } catch (eM) { matrixError = String((eM && eM.message) || eM); }

  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;

  var msg = notClosed
    ? (decision === 'Return for more evidence'
      ? 'Returned on the tracker: sign-off log written (' + decisionId + '), but queue NOT marked ' + recordStatus
      : 'Accepted on the tracker: permanent sign-off log written (' + decisionId + '), but queue row NOT closed')
    : decision === 'Return for more evidence'
    ? 'Returned on the tracker: queue ' + recordStatus + ', sign-off log written'
    : 'Accepted on the tracker: queue closed, permanent sign-off log written';
  if (matrixError) {
    msg += '. The skills matrix was NOT updated (' + matrixError + '); it will show the ' +
      'decision after the tracker\'s next matrix rebuild.';
  } else if (!matrixRows) {
    msg += '. No matching row on ' + PORTAL.TAB.SKILLS + ' was found to update; the tracker\'s ' +
      'next matrix rebuild will show it.';
  } else {
    msg += decision === 'Return for more evidence' ? ', matrix updated.' : ', matrix SIGNED OFF.';
  }
  if (notClosed) {
    msg += ' ' + signoffNotClosedV1_(notClosed, rid, r, recordStatus, wroteRow, decision, decisionId, decidedMeanwhile,
      wroteHolds);
  }

  // The identity tier (R2): the portal acts only for the account Google names
  // (whoIsVisitingV1_, no fallback), which the tracker calls ACTIVE, verified.
  // Neither queue tab has a tier column, so it is said here.
  // Joint review PJ35 (RVPJ31-4): the detail also says what happened on 20:
  // closed on row N, nothing written, or written to row N, with the REQUEST ID
  // read back there (another request's, when the tracker's sort moved the rows).
  var onQueue = !notClosed ? 'queue closed on row ' + closedRow : 'queue row NOT closed: ' + (wroteRow
    ? 'written to row ' + wroteRow + ', read back shows ' + (wroteHolds || 'no REQUEST ID') + ' there'
    : 'nothing written to ' + PORTAL.TAB.QUEUE);
  auditRequiredV1_('SIGN-OFF RECORDED', viewer.email, decision + ' | ' + decisionId +
    ' | row ' + qRow + (have ? ' | ' + have : '') + ' | ' + onQueue +
    ' | identity ACTIVE | ' + why.slice(0, 120), msg);
  return msg;
}

/** Joint review PJ31 (RVTR6-LOCKS-3). The decided request's queue row, found
 *  again on a fresh read of 20 just before it is written, by the tracker's
 *  own rule (round 6 TR35/TR40, queueRequestRowV20_8_ and
 *  queueTickedRowV20_8_): by its REQUEST ID when it has one (exactly one row
 *  carries it, and that row still names the same trainee, SKILL ID and
 *  SKILL); with none, row `row` only while it still names them. The row must
 *  also still be OPEN with a blank DECISION. { t, row } when it is, else
 *  { why } (with { row } when the request was found but has changed, and
 *  other: true when that row is no longer OPEN or holds a DECISION: the
 *  request was decided or cancelled meanwhile, joint review PJ32).
 *  READ-ONLY. */
function signoffQueueRowAgainV1_(rid, row, trainee, skillId, skill) {
  var t = readTabUncachedV1_(PORTAL.TAB.QUEUE);
  if (!t.ok) return { why: PORTAL.TAB.QUEUE + ' could not be read again before the write' };
  var missing = ['DECISION', 'DECIDED BY', 'DECISION DATE', 'RATIONALE', 'RECORD STATUS']
    .filter(function (h) { return t.col[h] === undefined; });
  if (missing.length) return { why: 'its header row no longer has ' + missing.join(', ') };
  var cell = function (live, h) {
    return t.col[h] === undefined ? '' : String(live[t.col[h]] == null ? '' : live[t.col[h]]).trim();
  };
  var at = -1;
  if (rid) {
    var hits = [];
    t.rows.forEach(function (live, i) { if (cell(live, 'REQUEST ID') === rid) hits.push(i); });
    if (!hits.length) return { why: 'request ' + rid + ' is no longer on any row of ' + PORTAL.TAB.QUEUE };
    if (hits.length > 1) return { why: 'request ' + rid + ' is on ' + hits.length + ' rows of ' + PORTAL.TAB.QUEUE };
    at = hits[0];
  } else {
    at = row - t.firstDataRow;
    if (at < 0 || at >= t.rows.length) return { why: 'row ' + row + ' is no longer on ' + PORTAL.TAB.QUEUE };
  }
  var live = t.rows[at], found = t.firstDataRow + at;
  if (!signoffQueueRowIsV1_(t, live, rid, trainee, skillId, skill)) {
    return rid ? { row: found, why: 'the row of request ' + rid + ' (row ' + found + ') no longer names the same trainee and skill' }
               : { why: 'row ' + row + ' no longer holds that trainee and skill (the queue has moved)' };
  }
  var status = cell(live, 'RECORD STATUS'), already = cell(live, 'DECISION');
  if (status !== 'OPEN' || already) {
    return { row: found, other: true, why: 'row ' + found + ' is no longer OPEN with a blank DECISION (' +
      (status || 'no status') + (already ? ', DECISION ' + already : '') + ')' };
  }
  return { t: t, row: found };
}

/** Joint review PJ33 (RVPJ31-3). The tracker's refusal, in its words (round 6
 *  TR36, queueRequestDuplicateV20_8_), when REQUEST ID `rid` is on more than
 *  one row of the queue table `t`: 'REQUEST ID <id> is on two rows of 20
 *  SKILL VALIDATION QUEUE (rows 6, 7); nothing recorded. Fix the duplicate
 *  there first.' '' when it is on one row or none. READ-ONLY. */
function signoffRequestDuplicateV1_(t, rid) {
  var want = String(rid || '').trim();
  if (!want || !t || !t.ok || t.col['REQUEST ID'] === undefined) return '';
  var rows = [];
  for (var i = 0; i < t.rows.length; i++) {
    if (String((t.rows[i] || [])[t.col['REQUEST ID']] || '').trim() === want) rows.push(t.firstDataRow + i);
  }
  if (rows.length < 2) return '';
  return 'REQUEST ID ' + want + ' is on ' + (['two', 'three', 'four'][rows.length - 2] || String(rows.length)) +
    ' rows of ' + PORTAL.TAB.QUEUE + ' (rows ' + rows.join(', ') + '); nothing recorded. Fix the duplicate there first.';
}

/** Whether queue row `live` (of table `t`) is the request: its REQUEST ID
 *  when the request has one, and the same trainee, SKILL ID and SKILL
 *  (normalised as rule V compares them). */
function signoffQueueRowIsV1_(t, live, rid, trainee, skillId, skill) {
  var cell = function (h) {
    return t.col[h] === undefined ? '' : String(live[t.col[h]] == null ? '' : live[t.col[h]]).trim();
  };
  if (rid && cell('REQUEST ID') !== rid) return false;
  return signoffMatchNormV1_(cell('TRAINEE')) === signoffMatchNormV1_(trainee) &&
    cell('SKILL ID') === String(skillId || '').trim() &&
    signoffMatchNormV1_(cell('SKILL')) === signoffMatchNormV1_(skill);
}

/** Joint review PJ31: writes the decision's cells on queue row `row` of the
 *  table just read (each run of adjacent cells with one setValues, so only
 *  those cells are written: on the tracker's layout EXPIRATION sits between
 *  DECISION DATE and the reason, and is not touched), then checks the request
 *  shows the decision. cells: [[header, value], ...].
 *  Joint review PJ34 (RVPJ31-5): with a REQUEST ID, that is decided by the
 *  request, found again by its REQUEST ID on a fresh read (exactly one row,
 *  the same trainee and skill, as signoffQueueRowAgainV1_ finds it), not by
 *  the row number, which the tracker's sort may have moved since the write.
 *  Row `row` is read back only to say which request it holds now (there), so
 *  the answer can name another request's row that may carry this decision.
 *  With no REQUEST ID, row `row` itself must show the request with the
 *  decision (round 6 TR40). { row } (the row the request was closed on), or
 *  { why, there }. */
function signoffQueueCloseV1_(t, row, cells, rid, trainee, skillId, skill) {
  var byCol = cells.map(function (c) { return { col: t.col[c[0]], v: c[1] }; })
    .sort(function (a, b) { return a.col - b.col; });
  for (var i = 0; i < byCol.length;) {
    var j = i;
    while (j + 1 < byCol.length && byCol[j + 1].col === byCol[j].col + 1) j++;
    t.sheet.getRange(row, byCol[i].col + 1, 1, j - i + 1)
      .setValues([byCol.slice(i, j + 1).map(function (x) { return x.v; })]);
    i = j + 1;
  }
  flushPortalWritesV1_();
  var back = t.sheet.getRange(row, 1, 1, Math.max(t.headers.length, 1)).getValues()[0] || [];
  var text = function (tt, live, h) {
    return tt.col[h] === undefined ? '' : String(live[tt.col[h]] == null ? '' : live[tt.col[h]]).trim();
  };
  var wanted = function (h) {
    for (var k = 0; k < cells.length; k++) if (cells[k][0] === h) return String(cells[k][1]).trim();
    return '';
  };
  var shows = function (tt, live) {
    return signoffQueueRowIsV1_(tt, live, rid, trainee, skillId, skill) &&
      text(tt, live, 'DECISION') === wanted('DECISION') && text(tt, live, 'DECIDED BY') === wanted('DECIDED BY') &&
      text(tt, live, 'RECORD STATUS') === wanted('RECORD STATUS');
  };
  var there = text(t, back, 'REQUEST ID');
  if (!rid) {
    return shows(t, back) ? { row: row } : { there: there, why: 'it was written to row ' + row + ', but read back that ' +
      'row does not show this request with this decision (the queue may have moved as it was written)' };
  }
  var t2 = readTabUncachedV1_(PORTAL.TAB.QUEUE), hits = [];
  if (t2.ok) t2.rows.forEach(function (live, k) { if (text(t2, live || [], 'REQUEST ID') === rid) hits.push(k); });
  if (hits.length === 1 && shows(t2, t2.rows[hits[0]])) return { row: t2.firstDataRow + hits[0] };
  return { there: there, why: 'it was written to row ' + row + ', but ' + (!t2.ok ? PORTAL.TAB.QUEUE +
    ' could not be read back' : 'read back ' + (hits.length === 1 ? 'request ' + rid + ' (row ' +
    (t2.firstDataRow + hits[0]) + ') does not show this decision' : 'request ' + rid + ' is on ' +
    (hits.length || 'no') + ' rows of ' + PORTAL.TAB.QUEUE)) + ' (the queue may have moved as it was written)' };
}

/** Joint review PJ31: the words added when the queue row was not closed.
 *  row: the row as first read; written: the row written, when the request
 *  was not found again with the decision on it; holds: the REQUEST ID that
 *  row holds now, read back (PJ34: when it is not this request's, the answer
 *  names it, as that request's row may now carry this decision).
 *  Joint review PJ32 (RVPJ31-1, RVPJ31-2): what the Training Division does
 *  depends on the row. other: the request's row was decided or cancelled
 *  meanwhile (it holds a DECISION, or is no longer OPEN), so 21 now also
 *  holds this decision, and the Division decides which one stands; nothing
 *  is said about marking it. Otherwise the row is put right by hand: DECISION,
 *  DECIDED BY, DECISION DATE and the reason as on the SD-P- row of 21, then
 *  RECORD STATUS. RECORD STATUS alone leaves the row a PHANTOM in the
 *  tracker's reconcileDecisionsV20; with the decision cells too it reconciles
 *  clean. RECORD is not ticked: the RECORD tick, recordPendingDecisionsV20_1
 *  and the single writer come to an Approve only through its evidence gate,
 *  which refuses once the matrix reads SIGNED OFF (unless the reason carries
 *  the override marker), and a row with no REQUEST ID is given a new one
 *  first, so it would be recorded a second time.
 *  For an Approve that is urgent. While the row is OPEN with a blank
 *  DECISION, reconcileDecisionsV20 shows it (with a REQUEST ID) under TYPE
 *  CONTRADICTIONS ("log has ... but the row now asks (nothing)"), and the
 *  tracker's queue refresh after every matrix rebuild
 *  (refreshSkillValidationQueueV19_, sweepStaleQueueRowsV20_2_) takes it for
 *  stale, as its skill no longer reads READY on the matrix: it marks it
 *  CANCELLED : CRITERIA CHANGED (reconcile then ignores it), or, when that
 *  would cancel past its limit (as when it is the only OPEN request), refuses
 *  the sweep and mails a 'queue sweep refused' alert on every rebuild. A row
 *  with a DECISION typed on it is left alone by the sweep. */
function signoffNotClosedV1_(why, rid, row, recordStatus, written, decision, decisionId, other, holds) {
  var head = 'The queue row was not closed: ' + why + '. Do not decide it again. ';
  var check = 'The Training Division should check ' +
    (rid ? 'request ' + rid : 'the ' + (other ? '' : 'OPEN ') + 'row of this trainee and skill') +
    (written ? ' and row ' + written + ' (written' + (String(holds || '') === String(rid || '') ? '' : '; it now holds ' +
    (holds ? 'request ' + holds : 'a row with no REQUEST ID')) + ')' : ' (row ' + row + ' when it was read)') +
    ' on ' + PORTAL.TAB.QUEUE;
  if (other) {
    return head + (rid ? 'Request ' + rid : 'This request') + ' was decided or cancelled on ' + PORTAL.TAB.QUEUE +
      ' meanwhile, so ' + PORTAL.TAB.SIGNOFF + ' now also holds this decision (' + decisionId + '). ' + check +
      ' and decide which one stands.';
  }
  return head + check + '. While its row is OPEN, set DECISION there to ' + decision + ', and DECIDED BY, DECISION DATE ' +
    'and the reason to match ' + decisionId + ' on ' + PORTAL.TAB.SIGNOFF + ', then set RECORD STATUS to ' + recordStatus +
    '. Do not tick RECORD.' + (decision === 'Approve sign-off' ? ' Do this before the tracker\'s next matrix rebuild, ' +
    'which may otherwise mark the row CANCELLED : CRITERIA CHANGED or send a \'queue sweep refused\' alert.' : '');
}

/**
 * Accept a skill from Field Training even when no OPEN queue card is on Home yet.
 * Ensures an OPEN queue row on the live tracker, then records Approve sign-off
 * (sign-off log + queue RECORDED + matrix SIGNED OFF).
 */
/** acceptSkillV1, under the portal lock (B-07). expect (review F1): the page
 *  sends { gate: 'ready' } for Accept on tracker and { gate: 'override' } for
 *  Approve as override; an older page sends nothing (signoffGateIntentV1_). */
function acceptSkillV1(traineeName, skillId, skillName, reason, expect) {
  return withPortalWriteLockV1_(function () {
    refuseIfDivisionTraineeAmbiguousV1_(traineeName);   // rule K1 (Phase 3b I1)
    return acceptSkillUnlockedV1_(traineeName, skillId, skillName, reason, expect);
  });
}

function acceptSkillUnlockedV1_(traineeName, skillId, skillName, reason, expect) {
  requireWritableV1_('accept a skill sign-off');
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may accept a skill sign-off.');
  }
  var trainee = String(traineeName || '').trim();
  var skill = String(skillName || '').trim();
  var sid = String(skillId || '').trim();
  var why = String(reason || '').trim();
  // A name that cleans to '' (blank, spaces, invisible characters only) is no
  // trainee: it would match every nameless row (P1).
  if (!normNameV1_(trainee)) throw new Error('Missing trainee.');
  if (!normNameV1_(skill) && !sid) throw new Error('Missing skill.');
  // The kind of approval, read before the reason (re-review R3): exactly
  // 'ready' or 'override', or none (an older page).
  var intent = signoffGateIntentV1_(expect);

  var skills = [];
  try { skills = skillsForV1_(normNameV1_(trainee)); } catch (eS) { skills = []; }
  // The row the gate reads (an exact SKILL ID first).
  var hit = portalGateSkillRowV1_(skills, skill, sid);
  // Review S2: a skill already SIGNED OFF on the matrix (Accept repeated from
  // a second tab, or after the desk approved it) is refused in its own words
  // first, ahead of the gate below, whose reading would only imply it.
  if (hit && hit.signed) {
    throw new Error('That skill is already SIGNED OFF on the matrix. Nothing was written.');
  }
  // Re-review R1: Accept on tracker ('ready') on a skill the gate no longer
  // opens is the rule V refusal, whatever the reason says.
  if (intent === 'ready') {
    var stale = portalEvidenceGateV1_('Approve sign-off', trainee, skill || (hit ? hit.skill : ''),
      sid || (hit ? hit.skillId || '' : ''), '', 'ready');
    if (stale) throw new Error(stale);
  }
  var reasonProblem = signoffReasonProblemV1_(why,
    'Type why you are accepting this. It goes on the permanent record in your name.');
  if (reasonProblem) throw new Error(reasonProblem);
  if (!skill && hit) skill = hit.skill;
  if (!sid && hit) sid = hit.skillId || '';

  var gate = portalEvidenceGateV1_('Approve sign-off', trainee, skill, sid, why, intent);
  if (gate) throw new Error(gate);
  if (intent === 'ready' && plainReasonMarkedV1_(why)) throw new Error(PORTAL_PLAIN_MARKED_V1);   // I6, S3

  var ensured = ensureOpenQueueRowForSkillV1_(trainee, skill, sid, hit);
  // Rule V: the call names its request by trainee and skill, so the row found
  // (or appended) above is checked against them like any desk decision. The
  // page's intent goes with it (review F1).
  var named = { trainee: trainee, skill: skill, skillId: sid, requestId: ensured.requestId, requested: '' };
  if (intent) named.gate = intent;
  return recordSignoffDecisionV1_(ensured.row, why, ensured.requestId, 'Approve sign-off', named);
}

/** Find or append an OPEN validation-queue row for this trainee + skill. */
function ensureOpenQueueRowForSkillV1_(trainee, skill, skillId, skillHit) {
  var queue = readTabV1_(PORTAL.TAB.QUEUE);
  if (!queue.ok) throw new Error('No validation queue on the tracker.');
  var needQ = ['TRAINEE', 'SKILL', 'RECORD STATUS'];
  var missingQ = needQ.filter(function (h) { return queue.col[h] === undefined; });
  if (missingQ.length) {
    throw new Error('The queue is missing ' + missingQ.join(', ') + '. Nothing was written.');
  }

  var tn = normNameV1_(trainee);
  var sk = normNameV1_(skill);
  var sid = String(skillId || '').trim();
  // No name joins nothing (P1): a '' key would find, or append beside, the
  // queue's nameless rows.
  if (!tn) throw new Error('Missing trainee. Nothing was written.');
  var found = null;
  queue.rows.forEach(function (r, i) {
    if (found) return;
    if (String(r[queue.col['RECORD STATUS']] || '').trim() !== 'OPEN') return;
    if (!sameNameV1_(r[queue.col['TRAINEE']], trainee)) return;
    var idHit = sid && queue.col['SKILL ID'] !== undefined &&
      String(r[queue.col['SKILL ID']] || '').trim() === sid;
    var nameHit = sk && normNameV1_(r[queue.col['SKILL']]) === sk;
    if (!idHit && !nameHit) return;
    found = {
      row: queue.firstDataRow + i,
      requestId: queue.col['REQUEST ID'] !== undefined
        ? String(r[queue.col['REQUEST ID']] || '').trim() : ''
    };
  });
  if (found) return found;

  var succ = skillHit ? Number(skillHit.successful || 0) : 0;
  var indep = skillHit ? Number(skillHit.independent || 0) : 0;
  var dates = skillHit ? Number(skillHit.distinctDates || 0) : 0;
  var ftos = skillHit ? Number(skillHit.distinctFtos || 0) : 0;
  var evidence = succ + ' successful, ' + indep + ' independent, ' +
    dates + ' dates, ' + ftos + ' FTOs';
  var requestId = 'QR-P-' + String(new Date().getTime());
  var domain = '';
  try {
    var matrix = readTabV1_(PORTAL.TAB.SKILLS);
    if (matrix.ok && matrix.col['DOMAIN'] !== undefined) {
      matrix.rows.forEach(function (r) {
        if (domain) return;
        if (!sameNameV1_(r[matrix.col['TRAINEE']], trainee)) return;
        var idHit = sid && matrix.col['SKILL ID'] !== undefined &&
          String(r[matrix.col['SKILL ID']] || '').trim() === sid;
        var nameHit = sk && normNameV1_(r[matrix.col['SKILL']]) === sk;
        if (idHit || nameHit) domain = String(r[matrix.col['DOMAIN']] || '').trim();
      });
    }
  } catch (eD) {}

  var line = queue.headers.map(function (h) {
    var H = canonicalHeaderV1_(PORTAL.TAB.QUEUE, h);
    if (H === 'READY DATE' || H === 'LAST EVIDENCE DATE') return new Date();
    if (H === 'TRAINEE') return trainee;
    if (H === 'SKILL ID') return sid;
    if (H === 'DOMAIN') return domain;
    if (H === 'SKILL') return skill;
    if (H === 'EVIDENCE SUMMARY') return evidence;
    if (H === 'RECORD STATUS') return 'OPEN';
    if (H === 'REQUEST ID') return requestId;
    return '';
  });
  queue.sheet.appendRow(line);
  forgetTabsV1_();
  var again = readTabV1_(PORTAL.TAB.QUEUE);
  if (!again.ok) throw new Error('Queue append failed.');
  var rowNum = again.firstDataRow + again.rows.length - 1;
  return { row: rowNum, requestId: requestId };
}

/**
 * Approve without READY FOR VALIDATION needs an explicit override (R8,
 * SPEC-v20.2 #2; shared rule G). The gate opens only when the skill's matrix
 * READINESS reads READY FOR VALIDATION, normalised, or for an override: the
 * page sent intent 'override', or (an older page, no intent) the reason
 * carries the bracketed PORTAL_OVERRIDE_MARKER (review F1). Evidence counts
 * never open it: they used to, for a NOT STARTED / IN PROGRESS / blank row
 * whose counts met the catalog minimums, and on the production matrix 36 such
 * rows had counts left over from before the tracker's rebuild with no
 * accepted evidence behind them (Phase 3 D3). The tracker's own gate
 * (evidenceGateProblemV20_2_) has always been READINESS alone, and the two
 * now agree. A tracker hold (NEEDS REVIEW, MORE EVIDENCE REQUIRED, ...) keeps
 * its own message. With intent 'ready' (a plain approval the page offered
 * because the gate was open when it read the desk) a closed gate is the
 * rule V refusal instead, saying what the matrix reads now, and no marker in
 * the reason opens it.
 */
function portalEvidenceGateV1_(decision, trainee, skill, skillId, rationale, intent) {
  if (decision !== 'Approve sign-off') return '';
  var kind = intent === 'ready' || intent === 'override' ? intent : '';
  if (kind === 'override') return '';
  if (!kind && overrideMarkedV1_(rationale)) return '';
  var rows = skillsForV1_(normNameV1_(trainee));
  var hit = portalGateSkillRowV1_(rows, skill, skillId);
  var ready = kind === 'ready';
  var changed = function (now) { return PORTAL_SIGNOFF_CHANGED_V1 + ' ' + now; };
  if (!hit) {
    // No matrix row is not a pass, and the evidence log does not stand in for
    // one: nothing calls the skill READY FOR VALIDATION.
    if (ready) return changed('There is no row for this skill on ' + PORTAL.TAB.SKILLS + ' now.');
    return 'There is no row for this skill on ' + PORTAL.TAB.SKILLS + ', so nothing calls it ' +
      'READY FOR VALIDATION. Rebuild the matrix in the tracker first, or type ' +
      PORTAL_OVERRIDE_MARKER + ' in your reason if you are overruling it. Nothing was written.';
  }
  var readiness = String(hit.readiness || '').trim();
  if (portalReadinessReadyV1_(readiness)) {
    var signedRow = portalGateSignedRowV1_(hit, rows);
    if (!signedRow) return '';
    // READY, but a SIGN-OFF cell is filled in (this row's, or another row of
    // this trainee with the same SKILL ID): approving is a second permanent
    // sign-off, treated as plain SIGNED OFF is (override).
    if (ready) return changed('The matrix now shows this skill SIGNED OFF (' + portalSignedWhyV1_(signedRow, hit) + ').');
    return 'The matrix already shows this skill SIGNED OFF (' + portalSignedWhyV1_(signedRow, hit) +
      '), so approving it again would be a second permanent sign-off. Type ' + PORTAL_OVERRIDE_MARKER +
      ' in your reason if you are overruling it. Nothing was written.';
  }
  if (ready) {
    return changed('The matrix does not call this READY FOR VALIDATION now: it reads "' +
      (readiness || 'blank') + '".');
  }
  if (!portalReadinessOpenV1_(readiness) && !portalReadinessSignedV1_(readiness)) {
    return 'The matrix reads "' + readiness + '" for this skill, a tracker state that evidence ' +
      'counts do not clear. Resolve it in the tracker first, or type ' + PORTAL_OVERRIDE_MARKER +
      ' in your reason if you are overruling it. Nothing was written.';
  }
  return 'The matrix does not call this READY FOR VALIDATION (it reads "' +
    (readiness || 'blank') + '"), and evidence counts alone do not open an approval. Rebuild ' +
    'the matrix in the tracker first, or type ' + PORTAL_OVERRIDE_MARKER +
    ' in your reason if you are overruling it. Nothing was written.';
}

/** READY FOR VALIDATION, normalised (rule G): the one READINESS that opens
 *  the approval gate without an override. */
function portalReadinessReadyV1_(readiness) {
  return signoffMatchNormV1_(readiness) === 'ready for validation';
}

/** The 05 SKILLS PROGRESS row the approval gate reads for a skill: the row
 *  with exactly this SKILL ID first; otherwise the first row of the same name
 *  whose SKILL ID does not contradict it (two different SKILL IDs are two
 *  skills, as in rule V). null when there is none. skills: skillsForV1_ rows. */
function portalGateSkillRowV1_(skills, skill, skillId) {
  var list = skills || [];
  var sid = String(skillId == null ? '' : skillId).trim();
  var i;
  if (sid) {
    for (i = 0; i < list.length; i++) {
      if (String(list[i].skillId == null ? '' : list[i].skillId).trim() === sid) return list[i];
    }
  }
  var sk = normNameV1_(skill);
  if (!sk) return null;
  for (i = 0; i < list.length; i++) {
    var own = String(list[i].skillId == null ? '' : list[i].skillId).trim();
    if (sid && own && own !== sid) continue;
    if (normNameV1_(list[i].skill) === sk) return list[i];
  }
  return null;
}

/** The SIGN-OFF cell of a matrix row is filled in. Any non-blank value
 *  (normalised: invisible characters and spaces alone are blank) counts as
 *  signed off for the gate - SIGNED OFF, SIGNED-OFF, YES, 'Signed Off
 *  2026-01-02' alike - so an unusual spelling fails closed and needs the
 *  override, never a second plain approval (P6d). The one exception (review
 *  F3) is EXPIRED, exactly (trimmed, any case): the tracker's rebuild writes
 *  it, with READINESS READY FOR VALIDATION, to ask for a revalidation, and
 *  the tracker's gate (evidenceGateProblemV20_2_) takes a plain approval for
 *  it. So does the portal's. */
function portalSignoffCellSignedV1_(row) {
  if (!row) return false;
  if (row.signoff !== undefined) {
    return signoffMatchNormV1_(row.signoff) !== '' && !portalSignoffExpiredV1_(row.signoff);
  }
  return !!row.signed;
}
/** SIGN-OFF reads EXPIRED (trimmed, any case): the tracker's revalidation state. */
function portalSignoffExpiredV1_(v) {
  return String(v == null ? '' : v).trim().toUpperCase() === 'EXPIRED';
}
/** A matrix row the gate treats as signed off: its SIGN-OFF cell is filled
 *  in, or its READINESS reads SIGNED OFF. */
function portalGateRowSignedV1_(row) {
  return !!row && (portalSignoffCellSignedV1_(row) || signoffMatchNormV1_(row.readiness) === 'signed off');
}
/** The row that makes this skill signed off for the gate, or null: the row
 *  itself when its SIGN-OFF cell is filled in, else another row of the same
 *  trainee (rows: their skillsForV1_ rows) with the same SKILL ID that is
 *  signed off. Two rows of one trainee and one SKILL ID count as signed off
 *  if either is (P6d). */
function portalGateSignedRowV1_(row, rows) {
  if (!row) return null;
  if (portalSignoffCellSignedV1_(row)) return row;
  var sid = String(row.skillId == null ? '' : row.skillId).trim();
  if (!sid) return null;
  var list = rows || [];
  for (var i = 0; i < list.length; i++) {
    if (list[i] === row) continue;
    if (String(list[i].skillId == null ? '' : list[i].skillId).trim() !== sid) continue;
    if (portalGateRowSignedV1_(list[i])) return list[i];
  }
  return null;
}
/** Words for why the gate reads a skill as signed off. */
function portalSignedWhyV1_(signedRow, row) {
  if (signedRow === row || !row) {
    return 'its SIGN-OFF column reads "' + String(signedRow.signoff == null ? '' : signedRow.signoff).trim() + '"';
  }
  var cell = String(signedRow.signoff == null ? '' : signedRow.signoff).trim();
  return 'another row for SKILL ID ' + String(row.skillId).trim() + ' reads ' +
    (portalSignoffCellSignedV1_(signedRow) ? 'SIGN-OFF "' + cell + '"'
                                           : 'READINESS "' + String(signedRow.readiness || '').trim() + '"');
}

/** Whether the approval gate opens for this matrix row with no override:
 *  READINESS reads READY FOR VALIDATION and no SIGN-OFF cell is filled in
 *  (this row's, or another row of the same SKILL ID: rows, when given). The
 *  page offers Accept / 'Ready to accept' / a plain Approve only when this is
 *  true, so it never offers what the server refuses. */
function portalSkillGateReadyV1_(row, rows) {
  return !!row && portalReadinessReadyV1_(row.readiness) && !portalGateSignedRowV1_(row, rows);
}

/** The gate's view of one desk card's skill, for the page: the matrix row it
 *  reads (READINESS, SIGN-OFF) and whether it opens without an override.
 *  memo keeps each trainee's matrix rows for one desk read. A matrix that
 *  cannot be read is not READY: the card says so and Approve stays an override. */
function portalGateStateV1_(trainee, skill, skillId, memo) {
  var norm = normNameV1_(trainee);
  var rows = memo && (norm in memo) ? memo[norm] : undefined;   // memo has no prototype (P11)
  if (rows === undefined) {
    try { rows = skillsForV1_(norm); } catch (e) { rows = null; }
    if (memo) memo[norm] = rows;
  }
  var hit = rows ? portalGateSkillRowV1_(rows, skill, skillId) : null;
  var signedRow = hit ? portalGateSignedRowV1_(hit, rows) : null;
  return {
    matrixRow: !!hit,
    readiness: hit ? String(hit.readiness == null ? '' : hit.readiness).trim() : '',
    signoff: hit ? String(hit.signoff == null ? '' : hit.signoff).trim() : '',
    // The gate reads this skill as signed off (P6d), and in which words.
    gateSigned: !!signedRow,
    gateSignedWhy: signedRow ? portalSignedWhyV1_(signedRow, hit) : '',
    gateReady: portalSkillGateReadyV1_(hit, rows)
  };
}

/** Matrix READINESS values that are progress, not a tracker hold. Short of
 *  READY FOR VALIDATION they are refused without the override like any other
 *  (rule G); they only keep the plainer refusal, not the hold message. */
var PORTAL_READINESS_OPEN_V1 = ['', 'NOT STARTED', 'IN PROGRESS', 'READY FOR VALIDATION'];
function portalReadinessOpenV1_(readiness) {
  return PORTAL_READINESS_OPEN_V1.indexOf(normNameV1_(readiness).toUpperCase()) >= 0;
}
/** Plain SIGNED OFF (not SIGNED OFF - REVIEW REQUIRED): a completed skill, not
 *  a hold, so it gets the plain refusal too. Approving it again is a second
 *  permanent sign-off, which needs the override (R8), as in the tracker. */
function portalReadinessSignedV1_(readiness) {
  return normNameV1_(readiness).toUpperCase() === 'SIGNED OFF';
}

/** Every bar met. A bar whose need is unknown (null) is not met: a gate that
 *  cannot say what the bar is does not open. */
function skillBarsMetV1_(hit) {
  var bars = (hit && hit.bars) || [];
  if (!bars.length) return false;
  for (var i = 0; i < bars.length; i++) {
    if (bars[i].need === null || bars[i].need === undefined) return false;
    if (Number(bars[i].have || 0) < Number(bars[i].need)) return false;
  }
  return true;
}

function skillCountsMeetBarsV1_(counts, bars) {
  if (!counts || !bars || !bars.length) return false;
  var map = {
    Successful: counts.successful,
    Independent: counts.independent,
    Dates: counts.distinctDates,
    FTOs: counts.distinctFtos
  };
  for (var i = 0; i < bars.length; i++) {
    if (bars[i].need === null || bars[i].need === undefined) return false;
    var have = map[bars[i].label];
    if (have == null) have = 0;
    if (Number(have) < Number(bars[i].need)) return false;
  }
  return true;
}

/** Event date on the evidence log — live tabs use SHIFT DATE / TIMESTAMP. */
function evidenceEventDateV1_(ev, r) {
  var cols = ['SHIFT DATE', 'EVENT DATE', 'DATE', 'TIMESTAMP'];
  for (var i = 0; i < cols.length; i++) {
    if (ev.col[cols[i]] === undefined) continue;
    var d = asDateV1_(r[ev.col[cols[i]]]);
    if (d) return d;
  }
  return null;
}

/* ---------------------------------------------------------------- *
 *  Evidence counts: the tracker's own (cleanup P9, P10)
 *
 *  "Sync matrix from evidence" writes what the tracker's matrix rebuild
 *  (computeSkillMatrixV20_8_, tracker/40_skills.gs) would write, read the
 *  way it reads 19 SKILL EVIDENCE LOG:
 *   - a row belongs to the trainee whose cleaned name it carries, or, when
 *     the log has a PERSON ID column and the row a PERSON ID that 90 PERSON
 *     REGISTRY gives a TRAINEE name for, to that name; and to the skill whose
 *     SKILL ID it carries (trimmed). No skill-name match: the tracker has none.
 *   - it counts only when VALIDATION RESULT is exactly 'ACCEPTED'. A blank
 *     result, 'LEGACY IMPORT ...', 'REJECTED : ...' and anything else do not.
 *   - successful: OUTCOME exactly 'Successful' and STAGE exactly 'P' or 'I';
 *     independent: STAGE 'I'. A blank OUTCOME or STAGE does not count.
 *   - distinct dates: SHIFT DATE days (America/New_York) of the successful
 *     rows; distinct FTOs: their FTO cells, trimmed, as written.
 *   - STAGE: the highest stage (O < A < P < I) on an accepted 'Successful'
 *     row; only when there is none, the highest on a LEGACY IMPORT row.
 *   - LAST DATE: the SHIFT DATE of the latest accepted row (any outcome),
 *     else of the latest LEGACY IMPORT row.
 *  It used to count every row when VALIDATION RESULT was missing, blank and
 *  LEGACY IMPORT rows, a blank OUTCOME (as Successful) or STAGE (as P), rows
 *  matched by skill name, and dates from EVENT DATE or TIMESTAMP.
 * ---------------------------------------------------------------- */
/** The columns the count reads. Without any one of them nothing can be
 *  counted the tracker's way: the counts are unknown (null), never zero. */
var EVIDENCE_COUNT_COLUMNS_V1 = ['TRAINEE', 'SKILL ID', 'SHIFT DATE', 'FTO', 'STAGE', 'OUTCOME', 'VALIDATION RESULT'];
function evidenceCountMissingV1_(ev) {
  return EVIDENCE_COUNT_COLUMNS_V1.filter(function (h) { return ev.col[h] === undefined; });
}
function evidenceCellV1_(r, ev, h) {
  var v = ev.col[h] === undefined ? '' : r[ev.col[h]];
  return v == null ? '' : v;
}
/** VALIDATION RESULT is exactly 'ACCEPTED' (the tracker compares the cell as
 *  written: String(r[18]) === 'ACCEPTED'). */
function evidenceAcceptedV1_(r, ev) {
  if (ev.col['VALIDATION RESULT'] === undefined) return false;
  return String(evidenceCellV1_(r, ev, 'VALIDATION RESULT')) === 'ACCEPTED';
}
/** A 'LEGACY IMPORT ...' row: never counted; it gives STAGE and LAST DATE
 *  only when no accepted row does. */
function evidenceLegacyV1_(r, ev) {
  return String(evidenceCellV1_(r, ev, 'VALIDATION RESULT')).indexOf('LEGACY IMPORT') === 0;
}
/** The tracker's stage order (stageRankV19_): '' < O < A < P < I, any case. */
function evidenceStageRankV1_(stage) {
  return { '': 0, O: 1, A: 2, P: 3, I: 4 }[String(stage || '').toUpperCase()] || 0;
}
/** The tracker's day key for a SHIFT DATE (dateKeyV19_): '' when not a date. */
function evidenceDayKeyV1_(v) {
  if (!(v instanceof Date) || isNaN(v.getTime())) return '';
  try { return Utilities.formatDate(v, 'America/New_York', 'yyyy-MM-dd'); }
  catch (e) { return v.getFullYear() + '-' + (v.getMonth() + 1) + '-' + v.getDate(); }
}
/** The tracker's latest row by one column (latestByTimestampV19_, a stable
 *  sort by dateMsV19_, latest first): the first row, in log order, holding
 *  the latest date, a cell that is not a date reading as 0; null when there
 *  are none. It starts from "no row yet", not from a date, so a date before
 *  1970 (negative milliseconds), or a time of day that Sheets reads back as
 *  1899-12-30, is picked as the tracker picks it (review F4). */
function evidenceLatestV1_(rows, ev, h) {
  var best = null, bestMs = 0;
  rows.forEach(function (r) {
    var v = evidenceCellV1_(r, ev, h);
    var ms = v instanceof Date && !isNaN(v.getTime()) ? v.getTime() : 0;
    if (best === null || ms > bestMs) { best = r; bestMs = ms; }
  });
  return best;
}
/** PERSON ID -> cleaned TRAINEE name from 90 PERSON REGISTRY, as the tracker
 *  builds it for the rebuild (TYPE exactly 'TRAINEE'; NORMALIZED NAME, else
 *  DISPLAY NAME). {} when the registry cannot be read. */
function evidenceTraineeByPersonIdV1_() {
  var out = Object.create(null);   // no prototype (P11): a PERSON ID such as '__proto__' is an ordinary key
  try {
    var t = readTabV1_(PERSON_REGISTRY_TAB_V1);
    if (!t.ok || t.col['PERSON ID'] === undefined) return out;
    t.rows.forEach(function (r) {
      var id = String(r[t.col['PERSON ID']] || '').trim();
      if (!id) return;
      if ((t.col['TYPE'] === undefined ? '' : String(r[t.col['TYPE']] || '').trim()) !== 'TRAINEE') return;
      var norm = (t.col['NORMALIZED NAME'] === undefined ? '' : String(r[t.col['NORMALIZED NAME']] || '').trim()) ||
        (t.col['DISPLAY NAME'] === undefined ? '' : normNameV1_(r[t.col['DISPLAY NAME']]));
      if (norm) out[id] = normNameV1_(norm);
    });
  } catch (e) {}
  return out;
}

/**
 * The tracker's counts for one trainee + SKILL ID (above), or null when they
 * cannot be told: no log, a column the count reads is missing, a name that
 * cleans to '' (P1), or no SKILL ID. A caller treats null as "could not
 * count", never as zero. `skill` is not used to match rows (P10).
 */
function evidenceCountsForSkillV1_(trainee, skill, skillId) {
  var ev = readTabV1_(PORTAL.TAB.EVIDENCE);
  if (!ev.ok || evidenceCountMissingV1_(ev).length) return null;
  var want = normNameV1_(trainee);
  var sid = String(skillId == null ? '' : skillId).trim();
  // No name counts nobody's evidence, not the nameless rows (P1); no SKILL ID
  // is no key the tracker would count under.
  if (!want || !sid) return null;
  var byPid = ev.col['PERSON ID'] !== undefined ? evidenceTraineeByPersonIdV1_() : Object.create(null);
  var accepted = [], legacy = [];
  ev.rows.forEach(function (r) {
    var pid = ev.col['PERSON ID'] !== undefined ? String(r[ev.col['PERSON ID']] || '').trim() : '';
    var who = (pid && byPid[pid]) || normNameV1_(r[ev.col['TRAINEE']]);
    if (!who || who !== want) return;
    if (String(evidenceCellV1_(r, ev, 'SKILL ID')).trim() !== sid) return;
    if (evidenceAcceptedV1_(r, ev)) accepted.push(r);
    else if (evidenceLegacyV1_(r, ev)) legacy.push(r);
  });
  var stageOf = function (r) { return String(evidenceCellV1_(r, ev, 'STAGE')); };
  var progress = accepted.filter(function (r) { return String(evidenceCellV1_(r, ev, 'OUTCOME')) === 'Successful'; });
  var successful = progress.filter(function (r) { return stageOf(r) === 'P' || stageOf(r) === 'I'; });
  var stage = '';
  progress.forEach(function (r) { if (evidenceStageRankV1_(stageOf(r)) > evidenceStageRankV1_(stage)) stage = stageOf(r); });
  if (!stage) {
    legacy.forEach(function (r) { if (evidenceStageRankV1_(stageOf(r)) > evidenceStageRankV1_(stage)) stage = stageOf(r); });
  }
  var last = evidenceLatestV1_(accepted.length ? accepted : legacy, ev, 'SHIFT DATE');
  var days = Object.create(null), ftos = Object.create(null);   // no prototype (P11): an FTO named '__proto__' is one more FTO
  successful.forEach(function (r) {
    var k = evidenceDayKeyV1_(evidenceCellV1_(r, ev, 'SHIFT DATE'));
    if (k) days[k] = true;
    var f = String(evidenceCellV1_(r, ev, 'FTO') || '').trim();
    if (f) ftos[f] = true;
  });
  return {
    successful: successful.length,
    independent: successful.filter(function (r) { return stageOf(r) === 'I'; }).length,
    distinctDates: Object.keys(days).length,
    distinctFtos: Object.keys(ftos).length,
    lastDate: last ? evidenceCellV1_(last, ev, 'SHIFT DATE') || null : null,
    stage: stage
  };
}

/** The sign-off log row already carrying this REQUEST ID, or null. */
function signoffForRequestV1_(requestId) {
  var want = String(requestId || '').trim();
  if (!want) return null;
  var t = readTabV1_(PORTAL.TAB.SIGNOFF);
  if (!t.ok || t.col['REQUEST ID'] === undefined) return null;
  var hit = null;
  t.rows.forEach(function (r) {
    if (hit) return;
    if (String(r[t.col['REQUEST ID']] == null ? '' : r[t.col['REQUEST ID']]).trim() !== want) return;
    hit = {
      decisionId: t.col['DECISION ID'] !== undefined ? String(r[t.col['DECISION ID']] || '').trim() : '',
      decision: t.col['DECISION'] !== undefined ? String(r[t.col['DECISION']] || '').trim() : ''
    };
  });
  return hit;
}

function ensureSignoffLogV1_() {
  try {
    var book = targetBookV1_();
    if (book.getSheetByName(PORTAL.TAB.SIGNOFF)) return true;
    var sh = book.insertSheet(PORTAL.TAB.SIGNOFF);
    sh.getRange(1, 1).setValue(
      'Permanent skill sign-off decisions. Append-only. Field Training writes here.')
      .setFontWeight('bold');
    sh.getRange(PORTAL.HEADER_ROW, 1, 1, 12).setValues([[
      'DECISION ID', 'TIMESTAMP', 'TRAINEE', 'SKILL ID', 'SKILL', 'DECISION',
      'DECIDED BY', 'DECISION DATE', 'EXPIRATION', 'RATIONALE',
      'SOURCE QUEUE ROW', 'REQUEST ID'
    ]]).setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
    sh.setFrozenRows(PORTAL.HEADER_ROW);
    forgetTabsV1_();
    return true;
  } catch (e) { return false; }
}

/** Header-mapped append — works against live tracker headers or staging's shorter set. */
function appendSignoffLogV1_(f) {
  var t = readTabV1_(PORTAL.TAB.SIGNOFF);
  if (!t.ok) throw new Error('No sign-off log.');
  var row = t.headers.map(function (h) {
    var H = canonicalHeaderV1_(PORTAL.TAB.SIGNOFF, h);
    if (H === 'DECISION ID') return f.decisionId || '';
    if (H === 'TIMESTAMP' || H === 'SIGN-OFF DATE') return f.when || new Date();
    if (H === 'TRAINEE') return f.trainee || '';
    if (H === 'SKILL ID') return f.skillId || '';
    if (H === 'SKILL') return f.skill || '';
    if (H === 'DECISION') return f.decision || '';
    if (H === 'DECIDED BY' || H === 'SIGNED OFF BY') return f.decidedBy || '';
    if (H === 'DECISION DATE') return f.decisionDate || f.when || '';
    if (H === 'EXPIRATION') return '';
    if (H === 'RATIONALE') return f.rationale || '';
    if (H === 'SOURCE QUEUE ROW') return f.sourceRow || '';
    if (H === 'REQUEST ID') return f.requestId || '';
    if (H === 'SUPERSEDES') return '';
    if (H === 'STANDARD / CATALOG VERSION') return trackerSkillStandardV1_(t);   // PR5 (20_Data.gs)
    // The registry PERSON ID when the signed-in account maps to exactly one
    // active 90 PERSON REGISTRY row; otherwise the verified email, which is
    // what the tracker's own writer puts here (recordDecisionForRowV20_1_,
    // tracker/50_decisions.gs 'DECIDED BY PERSON ID': authority.email).
    if (H === 'DECIDED BY PERSON ID') return f.decidedByPersonId || f.decidedBy || '';
    if (H === 'WRITER VERSION') return PORTAL.VERSION;
    return '';
  });
  t.sheet.appendRow(row);
}

/** The 90 PERSON REGISTRY PERSON ID of a signed-in account, or '' (the
 *  CONTRACT 'DECIDED BY PERSON ID' note, cleanup P3 / P8b): exactly one
 *  ACTIVE row has this EMAIL (trimmed, any case) - rows are counted, not
 *  distinct ids - and that row's PERSON ID is non-blank. ACTIVE is the
 *  identity rule of the tracker's loadRegistryV20_1_: 'N' or 'No' (any case,
 *  trimmed, invisible characters removed) is inactive; a blank cell, or no
 *  ACTIVE column, is active. (The Medical Director rule K2 reads ACTIVE
 *  differently - blank / y / yes only - and is not this function.) No
 *  registry, no such row, more than one (one production address is on a
 *  LEADER row and an FTO row, even when they share a PERSON ID), or a blank
 *  PERSON ID: '' - the caller writes the email instead, and a decision is
 *  never credited to a guessed person. Read only. */
var PORTAL_REGISTRY_TAB_V1 = '90 PERSON REGISTRY';
function registryPersonIdForEmailV1_(email) {
  var e = String(email || '').trim().toLowerCase();
  if (!e) return '';
  var t;
  try { t = readTabV1_(PORTAL_REGISTRY_TAB_V1); } catch (eR) { return ''; }
  if (!t.ok || t.col['PERSON ID'] === undefined || t.col['EMAIL'] === undefined) return '';
  var hits = t.rows.filter(function (r) {
    if (String(r[t.col['EMAIL']] == null ? '' : r[t.col['EMAIL']]).trim().toLowerCase() !== e) return false;
    return t.col['ACTIVE'] === undefined || registryRowActiveV1_(r[t.col['ACTIVE']]);
  });
  return hits.length === 1
    ? String(hits[0][t.col['PERSON ID']] == null ? '' : hits[0][t.col['PERSON ID']]).trim() : '';
}

/** A 90 PERSON REGISTRY ACTIVE cell, read as the tracker's
 *  loadRegistryV20_1_ reads it: 'N' or 'No' (any case, exactly) is inactive,
 *  anything else (a blank cell included) is active. Fail closed (review S1):
 *  the row is inactive when EITHER reading is exactly N / No. Reading one is
 *  the 54f36cc reading (the reason normaliser's set removed, U+00A0 read as a
 *  space, trimmed); reading two is the ACTIVE cell rule (activeCellTextV1_:
 *  NFKC, then every \p{Cf} and \p{Mn} character and the reason normaliser's
 *  set removed, then trimmed), so 'N' + U+2063 or a fullwidth 'N' is 'N'. */
function registryRowActiveV1_(v) {
  var raw = String(v == null ? '' : v);
  return !/^(n|no)$/i.test(raw.replace(PORTAL_REASON_INVISIBLE_V1, '').replace(/\u00A0/g, ' ').trim()) &&
    !/^(n|no)$/i.test(activeCellTextV1_(v));
}

/**
 * Write the live tracker matrix so Home / clearance / truck gates see the
 * decision without waiting on a full tracker rebuild.
 */
function touchMatrixAfterSignoffV1_(trainee, skill, skillId, decision, decidedBy, decisionDate, rationale) {
  var t = readTabV1_(PORTAL.TAB.SKILLS);
  if (!t.ok) return 0;
  if (t.col['SIGN-OFF'] === undefined && t.col['READINESS'] === undefined) return 0;
  var norm = normNameV1_(trainee);
  var skillNorm = normNameV1_(skill);
  if (!norm) return 0;                       // no name touches no row (P1)
  var by = String(decidedBy || '').trim();
  var when = decisionDate instanceof Date ? decisionDate : new Date();
  var note = String(rationale || '').trim().slice(0, 240);
  var touched = 0;
  t.rows.forEach(function (r, i) {
    if (!sameNameV1_(r[t.col['TRAINEE']], trainee)) return;
    var idHit = skillId && t.col['SKILL ID'] !== undefined &&
      String(r[t.col['SKILL ID']] || '').trim() === skillId;
    var nameHit = !!skillNorm && normNameV1_(r[t.col['SKILL']]) === skillNorm;
    if (!idHit && !nameHit) return;
    var row = t.firstDataRow + i;
    function setCol(name, value) {
      if (t.col[name] === undefined) return;
      t.sheet.getRange(row, t.col[name] + 1).setValue(value);
    }
    if (decision === 'Approve sign-off') {
      setCol('SIGN-OFF', 'SIGNED OFF');
      setCol('READINESS', 'SIGNED OFF');
      setCol('SIGNED BY', by);
      setCol('SIGNED DATE', when);
      if (note) setCol('DECISION / EVIDENCE NOTE', note);
    } else if (decision === 'Return for more evidence') {
      setCol('READINESS', 'NEEDS MORE EVIDENCE');
      setCol('SIGN-OFF', '');
      setCol('SIGNED BY', '');
      setCol('SIGNED DATE', '');
      if (note) setCol('DECISION / EVIDENCE NOTE', note);
    }
    touched++;
  });
  return touched;
}

/* ---------------- coaching create ---------------- */

function ensureCoachingLogV1_() {
  try {
    var book = targetBookV1_();
    if (book.getSheetByName(PORTAL.TAB.COACHING)) return true;
    var sh = book.insertSheet(PORTAL.TAB.COACHING);
    sh.getRange(1, 1).setValue(
      'Coaching notes filed from Field Training. Trainees acknowledge here.')
      .setFontWeight('bold');
    sh.getRange(PORTAL.HEADER_ROW, 1, 1, 5)
      .setValues([['DATE', 'TRAINEE', 'FROM', 'NOTE', 'ACKNOWLEDGED']])
      .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
    sh.setFrozenRows(PORTAL.HEADER_ROW);
    forgetTabsV1_();
    return true;
  } catch (e) { return false; }
}

/**
 * FTO (their trainee) or Division files a coaching note.
 * Trainee ack path (ackCoachingV1) already exists.
 */
function createCoachingV1(traineeName, note, writeId) {
  return withPortalWriteLockV1_(function () { return createCoachingUnlockedV1_(traineeName, note, writeId); });
}

function createCoachingUnlockedV1_(traineeName, note, writeId) {
  requireWritableV1_('file a coaching note');
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.FTO && viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only a training officer or Training Division may file coaching.');
  }
  var who = String(traineeName || '').trim();
  var text = String(note || '').trim();
  if (!normNameV1_(who)) throw new Error('Pick a trainee.');   // a name that cleans to '' is none (P1)
  if (text.length < 8) {
    throw new Error('Type the note. It goes on their record in your name.');
  }
  refuseIfTraineeAmbiguousV1_(who);     // rule K1: two active rows of the name, nothing is written

  var rec = null;
  try {
    traineesV1_().forEach(function (t) {
      if (!rec && sameNameV1_(t.name, who) && !t.closed) rec = t;
    });
  } catch (e) {}
  if (!rec) throw new Error('No active trainee named "' + who + '".');

  if (viewer.role === PORTAL.ROLE.FTO) {
    // sameNameV1_: a trainee with no FTO is nobody's line, not the line of an
    // officer whose name also cleans to '' (P1).
    if (!sameNameV1_(rec.fto, viewer.name)) {
      throw new Error(rec.name + ' is not on your line. Only their assigned FTO or Division can file coaching.');
    }
  }

  if (!ensureCoachingLogV1_()) {
    throw new Error('Could not open or create ' + PORTAL.TAB.COACHING + '. Nothing was written.');
  }
  var t = readTabV1_(PORTAL.TAB.COACHING);
  if (!t.ok) throw new Error('No coaching log.');

  var from = viewer.name || viewer.email;
  var auditDetail = rec.name + ' | ' + text.slice(0, 120);
  // Rule W: the same note again (a retry, a second tab) writes nothing.
  var once = writeIdCacheKeyV1_('coaching', viewer.email, writeId);
  if (writeIdSeenV1_(once) || coachingRepeatedV1_(t, viewer.email, from, rec.name, text, auditDetail)) {
    return alreadySavedV1_('The coaching note for ' + rec.name);
  }

  var today = new Date();
  today.setHours(0, 0, 0, 0);
  var row = t.headers.map(function (h) {
    var H = String(h || '').trim().toUpperCase();
    if (H === 'DATE') return today;
    if (H === 'TRAINEE') return rec.name;
    if (H === 'FROM') return from;
    if (H === 'NOTE') return clean_(text);
    if (H === 'ACKNOWLEDGED') return '';
    return '';
  });
  t.sheet.appendRow(row);
  rememberWriteIdV1_(once);
  forgetTabsV1_();
  auditRequiredV1_('COACHING FILED', viewer.email, auditDetail,
    'The coaching note for ' + rec.name + ' was filed.');
  return { ok: true, message: 'Coaching filed for ' + rec.name + '.' };
}

/** (b) for a coaching note: this account filed the same note for the same
 *  trainee in the last 15 minutes. PORTAL COACHING itself is read first: a row
 *  of the same trainee, FROM and words, dated today or yesterday. That tab
 *  keeps the day only, so the time comes from the write's PORTAL AUDIT row
 *  (COACHING FILED, its WHO, WHEN and detail): one within 15 minutes is a
 *  repeat. When such a coaching row dated today has no audit row of its own
 *  (the audit write failed, or the audit cannot be read), its time is unknown,
 *  and the identical note is not written a second time that day. */
function coachingRepeatedV1_(t, email, from, trainee, text, auditDetail) {
  var c = t.col;
  if (c['TRAINEE'] === undefined || c['NOTE'] === undefined) return false;
  var tn = normNameV1_(trainee), fromN = normNameV1_(from), words = repeatTextV1_(text);
  var now = new Date();
  var since = now.getTime() - 2 * 24 * 60 * 60 * 1000;
  var dayStart = new Date(now.getTime());
  dayStart.setHours(0, 0, 0, 0);
  var recent = 0, today = 0;
  for (var j = t.rows.length - 1; j >= 0; j--) {
    var r = t.rows[j];
    if (normNameV1_(r[c['TRAINEE']]) !== tn) continue;
    if (repeatTextV1_(r[c['NOTE']]) !== words) continue;
    if (c['FROM'] !== undefined && normNameV1_(r[c['FROM']]) !== fromN) continue;
    var d = c['DATE'] !== undefined ? asDateV1_(r[c['DATE']]) : null;
    if (c['DATE'] !== undefined && (!d || d.getTime() < since)) continue;
    recent++;
    if (d && d.getTime() >= dayStart.getTime()) today++;
  }
  if (!recent) return false;
  var au = readTabV1_(PORTAL.TAB.AUDIT);
  if (!au.ok || au.col['WHEN'] === undefined || au.col['WHAT'] === undefined ||
      au.col['WHO'] === undefined || au.col['DETAIL'] === undefined) return today > 0;
  var me = String(email || '').trim().toLowerCase();
  var detail = repeatTextV1_(auditDetail);
  var auditedToday = 0;
  for (var i = au.rows.length - 1; i >= 0; i--) {
    var a = au.rows[i];
    if (String(a[au.col['WHAT']] || '').trim() !== 'COACHING FILED') continue;
    if (String(a[au.col['WHO']] == null ? '' : a[au.col['WHO']]).trim().toLowerCase() !== me) continue;
    if (repeatTextV1_(a[au.col['DETAIL']]) !== detail) continue;
    if (withinRepeatWindowV1_(a[au.col['WHEN']])) return true;
    var w = asDateV1_(a[au.col['WHEN']]);
    if (w && w.getTime() >= dayStart.getTime()) auditedToday++;
  }
  return today > auditedToday;
}

/* ---------------- assign FTO from Division ---------------- */

/**
 * One assignment from Field Training. Reuses the same dropdown rebuild and
 * master write as the editor assignFto() path.
 */
/** assignFtoV1, under the portal lock (B-07). */
function assignFtoV1(traineeName, ftoName) {
  return withPortalWriteLockV1_(function () { return assignFtoUnlockedV1_(traineeName, ftoName); });
}

function assignFtoUnlockedV1_(traineeName, ftoName) {
  requireWritableV1_('assign a training officer');
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may assign a training officer from Field Training.');
  }
  var trainee = String(traineeName || '').trim();
  var fto = String(ftoName || '').trim();
  if (!trainee) throw new Error('Pick a trainee.');
  if (!fto) throw new Error('Pick a training officer.');
  // Rule K1, before anything is written (the plan property included).
  refuseIfTraineeAmbiguousV1_(trainee);

  PropertiesService.getScriptProperties()
    .setProperty(PORTAL_ASSIGN_PROPERTY, trainee + ' -> ' + fto);
  var p = assignPlanV1_();
  if (p.problem) throw new Error(p.problem);
  if (p.noTrainee.length) throw new Error('No trainee named "' + trainee + '" on the master.');
  if (p.noFto.length) {
    throw new Error(fto + ' is not on the active roster. Add them with addFto first.');
  }
  if (p.twoRows.length) {
    throw new Error('More than one master row matches "' + trainee + '". Fix the duplicate first.');
  }
  if (p.same.length && !p.set.length) {
    return { ok: true, message: trainee + ' is already assigned to ' + fto + '.' };
  }
  if (!p.set.length) throw new Error('Nothing to assign.');

  try { rebuildFtoDropdownV1_(); } catch (eD) {}
  var c = assignColumnV1_();
  if (!c) throw new Error('No ASSIGNED FTO column on the master.');
  var s = p.set[0];
  c.sheet.getRange(s.row, c.col).setValue(s.fto);

  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  try {
    writeAssignManifestV1_([[stamp, PORTAL.TAB.MASTER, s.row, p.header, s.trainee,
      s.was || '', s.fto, viewer.email, PORTAL.VERSION]]);
  } catch (eM) {}

  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;
  auditRequiredV1_('FTO ASSIGNED', viewer.email, s.trainee + ' -> ' + s.fto,
    s.trainee + ' is now assigned to ' + s.fto + '.');
  return { ok: true, message: s.trainee + ' is now assigned to ' + s.fto + '.' };
}

/* ---------------- matrix seed after enroll ---------------- */

/**
 * Put catalog skills onto 05 SKILLS PROGRESS for a new trainee when the
 * catalog tab is present. Full rebuildSkillMatrix remains the gold path;
 * this unblocks clearance tracking without opening the tracker project.
 */
function seedSkillMatrixForTraineeV1_(traineeName, level) {
  var out = { ok: false, added: 0, why: '' };
  var name = String(traineeName || '').trim();
  if (!normNameV1_(name)) { out.why = 'no name'; return out; }   // cleans to '': no trainee (P1)

  var matrix = readTabV1_(PORTAL.TAB.SKILLS);
  if (!matrix.ok) { out.why = 'no skills matrix'; return out; }
  if (matrix.col['TRAINEE'] === undefined || matrix.col['SKILL'] === undefined) {
    out.why = 'matrix headers incomplete';
    return out;
  }

  var catalog = readCatalogSkillsV1_();
  if (!catalog.length) { out.why = 'no skill catalog (or none applicable)'; return out; }

  var have = {};
  matrix.rows.forEach(function (r) {
    if (!sameNameV1_(r[matrix.col['TRAINEE']], name)) return;
    var sid = matrix.col['SKILL ID'] !== undefined
      ? String(r[matrix.col['SKILL ID']] || '').trim() : '';
    var sk = normNameV1_(r[matrix.col['SKILL']]);
    if (sid) have['id:' + sid] = true;
    if (sk) have['sk:' + sk] = true;
  });

  var lvl = String(level || '').toLowerCase();
  var added = 0;
  catalog.forEach(function (c) {
    if (!skillAppliesToLevelV1_(c, lvl)) return;
    if (c.id && have['id:' + c.id]) return;
    if (have['sk:' + normNameV1_(c.skill)]) return;
    var row = matrix.headers.map(function (h) {
      var H = canonicalHeaderV1_(PORTAL.TAB.SKILLS, h);
      if (H === 'TRAINEE') return name;
      if (H === 'SKILL') return c.skill;
      if (H === 'SKILL ID') return c.id || '';
      if (H === 'DOMAIN') return c.domain || '';
      if (H === 'LEVEL') return level || '';
      if (H === 'STAGE') return '';
      if (H === 'READINESS') return 'NOT STARTED';
      if (H === 'SIGN-OFF') return '';
      if (H === 'SUCCESSFUL REPS' || H === 'INDEPENDENT REPS' ||
          H === 'DISTINCT DATES' || H === 'DISTINCT FTOS') return 0;
      return '';
    });
    matrix.sheet.appendRow(row);
    added++;
    if (c.id) have['id:' + c.id] = true;
    have['sk:' + normNameV1_(c.skill)] = true;
  });

  if (added) forgetTabsV1_();
  out.ok = true;
  out.added = added;
  return out;
}

function readCatalogSkillsV1_() {
  try {
    var book = targetBookV1_();
    var sh = book.getSheetByName(PORTAL_CATALOG_TAB);
    if (!sh || sh.getLastRow() < PORTAL.HEADER_ROW + 1) return [];
    var width = Math.max(sh.getLastColumn(), 17);
    var headers = sh.getRange(PORTAL.HEADER_ROW, 1, 1, width).getValues()[0];
    var col = {};
    headers.forEach(function (h, i) {
      var k = String(h || '').trim().toUpperCase();
      if (k && col[k] === undefined) col[k] = i;
    });
    if (col['SKILL ID'] === undefined || col['SKILL'] === undefined) return [];
    var n = sh.getLastRow() - PORTAL.HEADER_ROW;
    if (n < 1) return [];
    var rows = sh.getRange(PORTAL.HEADER_ROW + 1, 1, n, width).getValues();
    var out = [];
    rows.forEach(function (r) {
      var id = String(r[col['SKILL ID']] || '').trim();
      var skill = String(r[col['SKILL']] || '').trim();
      if (!id || !skill) return;
      var active = col['ACTIVE'] !== undefined ? yesishV1_(r[col['ACTIVE']]) : true;
      var status = col['APPROVAL STATUS'] !== undefined
        ? String(r[col['APPROVAL STATUS']] || '').trim()
        : (col['STATUS'] !== undefined ? String(r[col['STATUS']] || '').trim() : 'APPROVED');
      if (!active) return;
      if (status && !/^APPROVED$/i.test(status) && status !== '') return;
      out.push({
        id: id,
        skill: skill,
        domain: col['DOMAIN'] !== undefined ? String(r[col['DOMAIN']] || '').trim() : '',
        emt: col['EMT'] !== undefined ? yesishV1_(r[col['EMT']]) : true,
        aemt: col['AEMT'] !== undefined ? yesishV1_(r[col['AEMT']]) : true,
        paramedic: col['PARAMEDIC'] !== undefined ? yesishV1_(r[col['PARAMEDIC']]) : true
      });
    });
    return out;
  } catch (e) { return []; }
}

function yesishV1_(v) {
  var s = String(v == null ? '' : v).trim().toUpperCase();
  return s === 'Y' || s === 'YES' || s === 'TRUE' || s === '1' || s === 'X';
}

function skillAppliesToLevelV1_(c, lvl) {
  if (/paramedic|pmd/.test(lvl)) return !!c.paramedic;
  if (/advanced|aemt/.test(lvl)) return !!c.aemt;
  if (/emt/.test(lvl)) return !!c.emt;
  // Unknown level — seed everything active so the person is not invisible.
  return true;
}

/**
 * Push matrix READY skills onto the OPEN validation queue when they are missing.
 * Append-only. Does not cancel, sort, or sweep — that stays a human / tracker job
 * until Field Training owns the full rebuild. Division can run this from the desk
 * so READY skills show up without opening the tracker.
 */
/** refreshValidationQueueV1, under the portal lock (B-07). */
function refreshValidationQueueV1() {
  return withPortalWriteLockV1_(function () { return refreshValidationQueueUnlockedV1_(); });
}

function refreshValidationQueueUnlockedV1_() {
  requireWritableV1_('refresh the validation queue');
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may refresh the validation queue.');
  }

  var matrix = readTabV1_(PORTAL.TAB.SKILLS);
  var queue = readTabV1_(PORTAL.TAB.QUEUE);
  if (!matrix.ok) throw new Error('No skills matrix.');
  if (!queue.ok) throw new Error('No validation queue.');

  var needQ = ['TRAINEE', 'SKILL', 'RECORD STATUS'];
  var missingQ = needQ.filter(function (h) { return queue.col[h] === undefined; });
  if (missingQ.length) {
    throw new Error('The queue is missing ' + missingQ.join(', ') + '. Nothing was written.');
  }
  if (matrix.col['TRAINEE'] === undefined || matrix.col['READINESS'] === undefined) {
    throw new Error('The matrix is missing TRAINEE or READINESS. Nothing was written.');
  }

  // Index OPEN by skill id AND skill name so a nameless id row and an id-less
  // name row of the same skill do not both get another OPEN.
  var open = {};
  queue.rows.forEach(function (r) {
    if (String(r[queue.col['RECORD STATUS']] || '').trim() !== 'OPEN') return;
    var tn = normNameV1_(r[queue.col['TRAINEE']]);
    if (!tn) return;                         // a nameless OPEN row is nobody's request (P1)
    var sid = queue.col['SKILL ID'] !== undefined
      ? String(r[queue.col['SKILL ID']] || '').trim() : '';
    var sk = normNameV1_(r[queue.col['SKILL']]);
    if (sid) open[tn + '||' + sid] = true;
    if (sk) open[tn + '||' + sk] = true;
  });

  // Exact readiness only — /READY FOR VALIDATION/ would also match NOT READY.
  // No prototype (P11): a READINESS such as 'constructor' qualifies nothing.
  var QUALIFY = Object.assign(Object.create(null), {
    'READY FOR VALIDATION': true,
    'SIGNED OFF - REVIEW REQUIRED': true,
    'LEGACY SIGN-OFF REVIEW REQUIRED': true
  });
  var added = 0;
  matrix.rows.forEach(function (r) {
    var readiness = String(r[matrix.col['READINESS']] || '').trim();
    if (!QUALIFY[readiness]) return;
    var trainee = String(r[matrix.col['TRAINEE']] || '').trim();
    var tn = normNameV1_(trainee);
    if (!tn) return;                         // cleans to '': no trainee, no request (P1)
    var skill = matrix.col['SKILL'] !== undefined
      ? String(r[matrix.col['SKILL']] || '').trim() : '';
    var skillId = matrix.col['SKILL ID'] !== undefined
      ? String(r[matrix.col['SKILL ID']] || '').trim() : '';
    var skn = normNameV1_(skill);
    if (!skn && !skillId) return;
    var idKey = skillId ? tn + '||' + skillId : '';
    var nameKey = skn ? tn + '||' + skn : '';
    if ((idKey && open[idKey]) || (nameKey && open[nameKey])) return;

    var lastDate = matrix.col['LAST DATE'] !== undefined
      ? asDateV1_(r[matrix.col['LAST DATE']]) : null;
    var domain = matrix.col['DOMAIN'] !== undefined
      ? String(r[matrix.col['DOMAIN']] || '').trim() : '';
    var succ = matrix.col['SUCCESSFUL REPS'] !== undefined ? Number(r[matrix.col['SUCCESSFUL REPS']]) || 0 : 0;
    var indep = matrix.col['INDEPENDENT REPS'] !== undefined ? Number(r[matrix.col['INDEPENDENT REPS']]) || 0 : 0;
    var dates = matrix.col['DISTINCT DATES'] !== undefined ? Number(r[matrix.col['DISTINCT DATES']]) || 0 : 0;
    var ftos = matrix.col['DISTINCT FTOS'] !== undefined ? Number(r[matrix.col['DISTINCT FTOS']]) || 0 : 0;
    // Staging-style text — never "4 / 2 / 2 / 2", which parseEvidenceBarsV1_
    // misreads as have/need pairs.
    var evidence = succ + ' successful, ' + indep + ' independent, ' +
      dates + ' dates, ' + ftos + ' FTOs';
    var requestId = 'QR-P-' + String(new Date().getTime()) + '-' + added;

    var row = queue.headers.map(function (h) {
      var H = canonicalHeaderV1_(PORTAL.TAB.QUEUE, h);
      if (H === 'READY DATE' || H === 'LAST EVIDENCE DATE') return lastDate || new Date();
      if (H === 'TRAINEE') return trainee;
      if (H === 'SKILL ID') return skillId;
      if (H === 'DOMAIN') return domain;
      if (H === 'SKILL') return skill;
      if (H === 'EVIDENCE SUMMARY') return evidence;
      if (H === 'RECORD STATUS') return 'OPEN';
      if (H === 'REQUEST ID') return requestId;
      return '';
    });
    queue.sheet.appendRow(row);
    if (idKey) open[idKey] = true;
    if (nameKey) open[nameKey] = true;
    added++;
  });

  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;
  auditRequiredV1_('VALIDATION QUEUE REFRESH', viewer.email, added + ' row(s) added',
    added + ' OPEN row(s) were added to ' + PORTAL.TAB.QUEUE + '.');
  return {
    ok: true,
    added: added,
    message: added
      ? ('Added ' + added + ' OPEN row' + (added === 1 ? '' : 's') + ' from the matrix.')
      : 'Queue already has every READY skill. Nothing added.'
  };
}

/**
 * When the tracker matrix is stale but skills are on the evidence log, recount
 * each matrix row from the log and flip readiness to READY FOR VALIDATION when
 * the bars are met. Does not wipe or rebuild the matrix. Optionally refreshes
 * the OPEN queue afterward.
 */
/** syncMatrixFromEvidenceV1, under the portal lock (B-07). */
function syncMatrixFromEvidenceV1() {
  return withPortalWriteLockV1_(function () { return syncMatrixFromEvidenceUnlockedV1_(); });
}

function syncMatrixFromEvidenceUnlockedV1_() {
  requireWritableV1_('sync the skills matrix from the evidence log');
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may sync the matrix from evidence.');
  }

  var matrix = readTabV1_(PORTAL.TAB.SKILLS);
  var ev = readTabV1_(PORTAL.TAB.EVIDENCE);
  if (!matrix.ok) throw new Error('No skills matrix.');
  if (!ev.ok) throw new Error('No evidence log.');
  if (matrix.col['TRAINEE'] === undefined) {
    throw new Error('The matrix is missing TRAINEE. Nothing was written.');
  }
  // P9, P10: the counts are the tracker's (evidenceCountsForSkillV1_). Without
  // a column the count reads (TRAINEE, SKILL ID, SHIFT DATE, FTO, STAGE,
  // OUTCOME, VALIDATION RESULT) no skill can be counted, so nothing is
  // written: no counts, no queue rows. Not zero, and not "nothing needed".
  var missing = evidenceCountMissingV1_(ev);
  if (missing.length) {
    throw new Error(PORTAL.TAB.EVIDENCE + ' has no ' + missing.join(', ') + ' column' +
      (missing.length === 1 ? '' : 's') + ', so the portal cannot count the evidence the way the tracker ' +
      'does (' + (missing.indexOf('VALIDATION RESULT') >= 0 ? 'which evidence the tracker accepted cannot be told'
        : 'the tracker reads ' + (missing.length === 1 ? 'it' : 'them')) + ') and could not count any skill. ' +
      'Nothing was written: no counts, no queue rows. Put the header' + (missing.length === 1 ? '' : 's') +
      ' back on row ' + PORTAL.HEADER_ROW + ' of ' + PORTAL.TAB.EVIDENCE + ', then try again.');
  }

  var updated = 0;
  var unknown = 0;          // P9: rows whose counts could not be read (null): nothing written to them
  var unsupported = 0;      // P9: rows showing counts that no ACCEPTED row supports: left for the rebuild
  matrix.rows.forEach(function (r, i) {
    var trainee = String(r[matrix.col['TRAINEE']] || '').trim();
    if (!normNameV1_(trainee)) return;       // cleans to '': no trainee to recount (P1)
    var readiness = matrix.col['READINESS'] !== undefined
      ? String(r[matrix.col['READINESS']] || '').trim() : '';
    var signoff = matrix.col['SIGN-OFF'] !== undefined
      ? String(r[matrix.col['SIGN-OFF']] || '').trim() : '';
    if (signoff === 'SIGNED OFF' || readiness === 'SIGNED OFF') return;

    var skill = matrix.col['SKILL'] !== undefined
      ? String(r[matrix.col['SKILL']] || '').trim() : '';
    var skillId = matrix.col['SKILL ID'] !== undefined
      ? String(r[matrix.col['SKILL ID']] || '').trim() : '';
    if (!skill && !skillId) return;

    // No SKILL ID: the tracker keys evidence on it, so this row cannot be
    // counted (null below) and is reported, not matched by skill name (P10).
    var counts = evidenceCountsForSkillV1_(trainee, skill, skillId);
    if (!counts) { unknown++; return; }     // could not count: write nothing, say so below
    if (!counts.successful) {
      // No ACCEPTED successful row. Left as it is (as before), but said: a
      // count here rested on rows the tracker does not count.
      if (['SUCCESSFUL REPS', 'INDEPENDENT REPS', 'DISTINCT DATES', 'DISTINCT FTOS'].some(function (h) {
        return matrix.col[h] !== undefined && Number(r[matrix.col[h]]) > 0;
      })) unsupported++;
      return;
    }

    var row = matrix.firstDataRow + i;
    var wrote = false;
    function setCol(name, value) {
      if (matrix.col[name] === undefined) return;
      var cur = r[matrix.col[name]];
      if (String(cur) === String(value)) return;
      matrix.sheet.getRange(row, matrix.col[name] + 1).setValue(value);
      r[matrix.col[name]] = value;
      wrote = true;
    }
    setCol('SUCCESSFUL REPS', counts.successful);
    setCol('INDEPENDENT REPS', counts.independent);
    setCol('DISTINCT DATES', counts.distinctDates);
    setCol('DISTINCT FTOS', counts.distinctFtos);
    if (counts.lastDate) setCol('LAST DATE', counts.lastDate);
    if (counts.stage) setCol('STAGE', counts.stage);

    // READINESS is the tracker's to set (rebuildSkillMatrixV19_ applies the
    // catalog minimums, outcome order and the unsafe / more-evidence /
    // revalidation states). This used to overwrite NEEDS REVIEW with READY FOR
    // VALIDATION from invented thresholds (B-05). Counts only, now.
    if (wrote) updated++;
  });

  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;

  var queueMsg = '';
  var added = 0;
  try {
    var q = refreshValidationQueueV1();
    added = q && q.added ? q.added : 0;
    queueMsg = q && q.message ? q.message : '';
  } catch (eQ) {
    queueMsg = 'Queue refresh skipped: ' + String(eQ.message || eQ);
  }

  var notes = '';
  if (unknown) {
    notes += unknown + ' matrix row' + (unknown === 1 ? '' : 's') + ' could not be counted from the ' +
      'evidence log, so nothing was written to ' + (unknown === 1 ? 'it' : 'them') + '. ';
  }
  if (unsupported) {
    notes += unsupported + ' matrix row' + (unsupported === 1 ? ' shows' : 's show') + ' counts that no ACCEPTED ' +
      'row on the evidence log supports; ' + (unsupported === 1 ? 'it was' : 'they were') + ' left as ' +
      (unsupported === 1 ? 'it is' : 'they are') + ' for the tracker\'s matrix rebuild. ';
  }

  auditRequiredV1_('MATRIX SYNC FROM EVIDENCE', viewer.email,
    updated + ' row(s) recounted, readiness untouched, queue +' + added +
    (unknown ? ', ' + unknown + ' not countable' : '') + (unsupported ? ', ' + unsupported + ' unsupported left' : ''),
    updated + ' matrix row(s) were recounted from the evidence log.');

  return {
    ok: true,
    updated: updated,
    markedReady: 0,
    queueAdded: added,
    notCounted: unknown,
    unsupported: unsupported,
    message: (updated
      ? ('Recounted ' + updated + ' matrix row' + (updated === 1 ? '' : 's') +
         ' from the evidence log (ACCEPTED rows only). ')
      : (unknown || unsupported ? 'No matrix row was recounted. '
                                : 'No matrix rows needed a recount from the evidence log. ')) + notes +
      'Readiness is left to the tracker\'s matrix rebuild. ' + queueMsg
  };
}


/* ======================================================================
 * 92_Lifecycle.gs
 * ====================================================================== */

/**
 * Phase and clearance — Field Training lifecycle.
 *
 * Training Division keeps CURRENT PHASE current and can clear a trainee for
 * independent partner duty when they have finished the program.
 *
 * Advance:
 *   CURRENT PHASE → next · PHASE START DATE → today · optional assignment
 *   history row · PORTAL AUDIT.
 *
 * Clear for the truck (successful completion — not termination):
 *   SET STATUS → Cleared / Independent · archive snapshot · cancel OPEN
 *   skill-queue rows · refresh form Trainee lists · PORTAL AUDIT.
 *
 * End training / close (stops weekly mail; not a truck clearance):
 *   SET STATUS → Closed / Released · same archive / queue cancel / form refresh.
 *
 * "Cleared / Independent" means they completed every phase and the required
 * skills and may ride as a partner. It is a graduation, not leaving the job.
 */

var PORTAL_PHASES_V1 = ['Phase 1', 'Phase 2', 'Phase 3', 'Phase 4'];
var PORTAL_RELEASE_LOG = 'PORTAL RELEASE LOG';
var PORTAL_ARCHIVE_TAB = '17 TRAINEE ARCHIVE';
var PORTAL_ASSIGNMENTS_TAB = '92 ASSIGNMENT HISTORY';
/** Vault status for someone cleared to ride as an independent partner. */
var PORTAL_CLEARED_STATUS = 'Cleared / Independent';
/** Vault status when training ends without truck clearance (leaves digests). */
var PORTAL_CLOSED_STATUS = 'Closed / Released';

function phaseIndexV1_(phase) {
  var p = String(phase || '').trim();
  var i = PORTAL_PHASES_V1.indexOf(p);
  if (i >= 0) return i;
  var m = p.match(/(\d+)/);
  if (m) {
    var n = Number(m[1]) - 1;
    if (n >= 0 && n < PORTAL_PHASES_V1.length) return n;
  }
  return -1;
}

function nextPhaseV1_(phase) {
  var i = phaseIndexV1_(phase);
  if (i < 0 || i >= PORTAL_PHASES_V1.length - 1) return '';
  return PORTAL_PHASES_V1[i + 1];
}

/** Live master row for an active (or any) trainee by exact/normalized name.
 *  Round 8 (rule K1): when the name is on more than one row, the one row whose
 *  PROGRAM STATUS is active (releaseRowActiveV1_); otherwise the first, as
 *  before. It used to be the first row always, so an old cleared row above the
 *  current one answered every release and advance as "already cleared".
 *  Round 8b: the name and the active test are the two-key check's own
 *  (releaseNormV1_, releaseRowActiveV1_, as dualReleaseTraineeV1_ reads them),
 *  and this book's rows come first, so the row found here is the row the keys
 *  are read from. With normNameV1_ a name holding U+00C2 or a zero-width
 *  character was a different person here and the same person there, and a
 *  release could clear one row on the strength of another row's keys. */
function findTraineeOnMasterV1_(name) {
  var want = releaseNormV1_(name);
  if (!want) return null;
  var all = traineesV1_().filter(function (t) { return releaseNormV1_(t.name) === want; });
  var here = all.filter(function (t) { return !t.from; });
  var hits = here.length ? here : all;
  if (hits.length > 1) {
    var active = hits.filter(function (t) { return releaseRowActiveV1_(t); });
    if (active.length === 1) return active[0];
  }
  return hits.length ? hits[0] : null;
}

/** Cleanup P8a (CONTRACT "Master STATUS", lead, revised): a WRITE GUARD.
 *  Rule K1 and every release-key computation keep reading PROGRAM STATUS as
 *  the cell reads (traineeRowsV1_ `closed`, releaseRowActiveV1_; vectors
 *  V60, V84, V86 unchanged). Advance, release and close also refuse, writing
 *  nothing, when the row they would write, or another 01 TRAINEE MASTER row
 *  of this book with the same cleaned name (releaseNormV1_), has a STATUS
 *  that reads active as the cell reads but closed once the invisible
 *  characters U+200B-U+200D, U+2060, U+FEFF, U+00C2 and U+00AD are removed
 *  (U+00A0 read as a space): 'Clo' + U+200B + 'sed'. Such a row beside an
 *  old 'Closed / Released' row would otherwise be "the one active row" and be
 *  cleared on the strength of its keys. The words are the tracker's
 *  (statusHidesInactiveV20_8_ / hiddenStatusReasonV20_8_, tracker/10_identity.gs). */
var LIFECYCLE_CLOSED_RE_V1 = /closed|released|cleared|independent|withdraw|archiv/i;
var LIFECYCLE_INVISIBLE_RE_V1 = /[\u200B\u200C\u200D\u2060\uFEFF\u00C2\u00AD]/g;
function lifecycleStatusHidesClosedV1_(status) {
  var raw = String(status == null ? '' : status);
  if (LIFECYCLE_CLOSED_RE_V1.test(raw)) return false;
  return LIFECYCLE_CLOSED_RE_V1.test(raw.replace(LIFECYCLE_INVISIBLE_RE_V1, '').replace(/\u00A0/g, ' '));
}
/** The WRITE HOLD (the tracker's masterStatusWriteHoldV20_8_): null when
 *  advance, release or close may write, else { rows, single, reason }. rows
 *  are the 01 TRAINEE MASTER rows of this book with rec's cleaned name
 *  (releaseNormV1_), rec's own row included, whose STATUS hides a closed
 *  word; single is true when the name is on one master row only. It applies
 *  to a name on one row too. READ-ONLY. */
function lifecycleWriteHoldV1_(rec) {
  if (!rec) return null;
  var want = releaseNormV1_(rec.name);
  var mine = [], rows = [];
  function see(row, status) {
    if (!row || mine.indexOf(row) >= 0) return;
    mine.push(row);
    if (lifecycleStatusHidesClosedV1_(status)) rows.push(row);
  }
  if (rec.row && !rec.from) see(rec.row, rec.status);
  if (want) {
    traineeRowsV1_().forEach(function (t) {
      if (t.from || releaseNormV1_(t.name) !== want) return;
      see(t.row, t.status);
    });
  }
  if (!rows.length) return null;
  rows.sort(function (x, y) { return x - y; });
  var single = mine.length === 1;
  return { rows: rows, single: single, reason: lifecycleHiddenStatusReasonV1_(rows, single) };
}
/** The tracker's words (hiddenStatusReasonV20_8_), then the portal's
 *  "Nothing was written." The 'ambiguous: ...' opening only when the name is
 *  on more than one master row. */
function lifecycleHiddenStatusReasonV1_(rows, single) {
  return (single ? '' : 'ambiguous: ' + DUAL_RELEASE_DUP_PHRASE_V1 + ', and ') +
    'PROGRAM STATUS on ' + PORTAL.TAB.MASTER + ' row ' + rows.join(', ') +
    ' holds an invisible character inside a word that reads closed or cleared, so it cannot be told whether ' +
    'that row is active. Retype that cell, then try again. Nothing was written.';
}
/** Refuses (throws) when the hold applies, after one audit row naming the
 *  action and the reason, as the tracker logs RELEASE HELD. If that audit row
 *  cannot be written the refusal says so; the refusal stands either way. */
function refuseIfStatusInDoubtV1_(rec, action, viewer) {
  var hold = lifecycleWriteHoldV1_(rec);
  if (!hold) return;
  var fail = auditV1_(action + ' HELD : PROGRAM STATUS IN DOUBT', viewer && viewer.email,
    rec.name + ' | ' + hold.reason);
  throw new Error(hold.reason + (fail ? '\n\n(The portal could not write its audit entry for this ' +
    'refusal: ' + fail + '.)' : ''));
}

/** Rule K1 (Phase 3b I1) for advance, release and close: a name on more than
 *  one active 01 TRAINEE MASTER row is refused with the K1 words, before
 *  anything else is read against the row, and nothing is written. The P8a
 *  write hold keeps precedence: when it applies to the name, its own reason
 *  and audit row follow (refuseIfStatusInDoubtV1_). `detail` (optional) adds
 *  a second paragraph after the K1 words. */
function refuseIfLifecycleAmbiguousV1_(rec, detail) {
  var k = traineeK1V1_(rec.name);
  if (!k.ambiguous || lifecycleWriteHoldV1_(rec)) return;
  throw new Error(K1_WRITE_REFUSAL_V1 + (detail ? '\n\n' + detail(k) : ''));
}
/** The release's second paragraph for a K1 refusal: which rows, and that no
 *  two authorisations on file can count for either enrolment. */
function releaseK1DetailV1_(rec) {
  return function (k) {
    var note = dualReleaseDupNoteV1_(dualReleaseTraineeV1_(rec)) || DUAL_RELEASE_DUP_PHRASE_V1;
    return rec.name + ': ' + note + ', and ' + k.active.length + ' of them are active, so no row can be ' +
      'cleared and no two authorisations on file can count for either enrolment.';
  };
}

/** Round 8b (hard guard). '' when `dual` (dualAuthForV1_) was read from the
 *  very master row a release would write, else why not. A release clears
 *  exactly the row its two keys were judged on, or nothing. */
function releaseKeyRowProblemV1_(rec, dual) {
  if (dual && !dual.unresolved && dual.keyRow && dual.keyRow === rec.row) return '';
  return 'the two-key check read ' + (dual && dual.keyRow && !dual.unresolved
      ? PORTAL.TAB.MASTER + ' row ' + dual.keyRow
      : 'no single ' + PORTAL.TAB.MASTER + ' row (' + DUAL_RELEASE_DUP_PHRASE_V1 + ', and not exactly one of ' +
        'them is active by PROGRAM STATUS)') +
    ' for "' + rec.name + '", but the release would clear row ' + rec.row + '. A release clears only the row ' +
    'its keys were read from. Close the rows that are not the current trainee (PROGRAM STATUS), or correct the ' +
    'names on ' + PORTAL.TAB.MASTER + ', then try again';
}

/** Interface addition C (stale writes). The page sends the phase or status it
 *  showed when the screen was drawn; `expected` undefined or null is an older
 *  page that does not, and changes nothing. When it no longer matches the
 *  master (normalised), refuse before anything is written: a second press on
 *  a stale screen must not advance, clear or close somebody twice. Runs under
 *  the portal lock, after the re-read, so the comparison is against now. */
function refuseIfStaleV1_(rec, what, current, expected) {
  if (expected === undefined || expected === null) return;
  if (normNameV1_(current) === normNameV1_(expected)) return;
  var now = String(current == null ? '' : current).trim();
  var shown = String(expected).trim();
  throw new Error(rec.name + '\'s ' + what + ' on ' + PORTAL.TAB.MASTER + ' changed after this screen ' +
    'was loaded: it is now ' + (now ? '"' + now + '"' : 'blank') + ' (the screen showed ' +
    (shown ? '"' + shown + '"' : 'blank') + '), which is not the ' + what + ' you were looking at. ' +
    'Nothing was written.');
}

function requireDivisionWritableV1_(what) {
  requireWritableV1_(what);
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may ' + what + '.');
  }
  return viewer;
}

/**
 * Advance one phase. Typed reason required (≥8). expectedPhase (optional) is
 * the CURRENT PHASE the page showed; a mismatch refuses (refuseIfStaleV1_).
 * Returns { ok, name, from, to, message }.
 */
/** advanceTraineePhaseV1, under the portal lock (B-07). */
function advanceTraineePhaseV1(traineeName, reason, expectedPhase) {
  return withPortalLockV1_(function () {
    return advanceTraineePhaseUnlockedV1_(traineeName, reason, expectedPhase);
  });
}

function advanceTraineePhaseUnlockedV1_(traineeName, reason, expectedPhase) {
  var viewer = requireDivisionWritableV1_('advance a phase');
  var why = String(reason || '').trim();
  if (why.length < 8) {
    throw new Error('Type why you are advancing them. It goes on the permanent record in your name.');
  }
  var who = String(traineeName || '').trim();
  var rec = findTraineeOnMasterV1_(who);
  if (!rec) throw new Error('No trainee named "' + who + '" on the master.');
  refuseIfLifecycleAmbiguousV1_(rec);
  // P8a write guard, before the closed check (review F8): a name whose rows
  // include an old closed row and a hidden-closed one is held with the
  // tracker's reason and audit row, whichever row the lookup found. Before
  // the stale check too (PR6, review ID-3): from the other row's card the
  // stale comparison read the held row and refused in a reload loop.
  refuseIfStatusInDoubtV1_(rec, 'ADVANCE', viewer);
  refuseIfStaleV1_(rec, 'phase', rec.phase, expectedPhase);
  if (rec.from) {
    throw new Error(rec.name + ' was read from another book (' + rec.from +
      '). Bring them onto this tracker before advancing.');
  }
  if (rec.closed) throw new Error(rec.name + ' is already closed / released.');
  if (!rec.row) throw new Error('Cannot find a writable row for ' + rec.name + '.');

  var next = nextPhaseV1_(rec.phase);
  if (!next) {
    if (phaseIndexV1_(rec.phase) === PORTAL_PHASES_V1.length - 1) {
      throw new Error(rec.name + ' is already in Phase 4. Clear them for the truck when the program is complete — phase does not advance past that.');
    }
    throw new Error('Current phase "' + (rec.phase || '(blank)') +
      '" is not a known phase. Fix the master row first.');
  }

  var t = readTabV1_(PORTAL.TAB.MASTER);
  if (!t.ok) throw new Error(PORTAL.TAB.MASTER + ' is missing.');
  if (t.col['CURRENT PHASE'] === undefined) {
    throw new Error('CURRENT PHASE column is missing on the master.');
  }

  var today = new Date();
  today.setHours(0, 0, 0, 0);

  // The history row goes first. When 92 ASSIGNMENT HISTORY is there it is a
  // required record of the move, and it used to fail silently after the phase
  // had already changed - reported as success. Now a failure stops the advance
  // before anything moves, so trying again is safe.
  var history = '';
  try { history = appendAssignmentHistoryV1_(rec, next, today, viewer.email, why); }
  catch (eHist) {
    forgetTabsV1_();
    throw new Error('Could not write the ' + PORTAL_ASSIGNMENTS_TAB + ' row for ' + rec.name +
      ' (' + String((eHist && eHist.message) || eHist) + '). Nothing was changed: ' +
      rec.name + ' is still in ' + rec.phase + '.');
  }

  try {
    t.sheet.getRange(rec.row, t.col['CURRENT PHASE'] + 1).setValue(next);
    if (t.col['PHASE START DATE'] !== undefined) {
      t.sheet.getRange(rec.row, t.col['PHASE START DATE'] + 1).setValue(today);
    }
  } catch (ePhase) {
    forgetTabsV1_();
    throw new Error('The phase on ' + PORTAL.TAB.MASTER + ' could not be changed (' +
      String((ePhase && ePhase.message) || ePhase) + '). ' + rec.name + ' is still in ' + rec.phase +
      '.' + (history === 'written' ? ' A ' + PORTAL_ASSIGNMENTS_TAB + ' row for ' + next +
      ' WAS written; remove it by hand or the history will show a move that did not happen.' : ''));
  }

  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;
  var msg = rec.name + ' is now in ' + next + '.';
  auditRequiredV1_('PHASE ADVANCED', viewer.email,
    rec.name + ' | ' + rec.phase + ' → ' + next + ' | ' + why.slice(0, 200), msg);

  return {
    ok: true,
    name: rec.name,
    from: rec.phase,
    to: next,
    message: msg
  };
}

/**
 * Clear a trainee for independent partner duty (successful program completion).
 * Typed reason required. Soft-closes on the master, archives the clearance,
 * cancels open skill requests, refreshes form lists. expectedStatus (optional)
 * is the status the page showed; a mismatch refuses (refuseIfStaleV1_).
 */
/** releaseTraineeV1, under the portal lock (B-07). */
function releaseTraineeV1(traineeName, reason, expectedStatus) {
  return withPortalLockV1_(function () {
    return releaseTraineeUnlockedV1_(traineeName, reason, expectedStatus);
  });
}

function releaseTraineeUnlockedV1_(traineeName, reason, expectedStatus) {
  var viewer = requireDivisionWritableV1_('clear a trainee for independent duty');
  var why = String(reason || '').trim();
  if (why.length < 8) {
    throw new Error('Type why they are cleared. It goes on the permanent record in your name.');
  }
  var who = String(traineeName || '').trim();
  var rec = findTraineeOnMasterV1_(who);
  if (!rec) throw new Error('No trainee named "' + who + '" on the master.');
  refuseIfLifecycleAmbiguousV1_(rec, releaseK1DetailV1_(rec));
  // P8a write guard, before the closed check (review F8) and the stale check
  // (PR6, review ID-3). A name on more than one master row says that as well
  // (ambiguous: more than one trainee row matches this name).
  refuseIfStatusInDoubtV1_(rec, 'RELEASE', viewer);
  refuseIfStaleV1_(rec, 'status', rec.status, expectedStatus);
  if (rec.from) {
    throw new Error(rec.name + ' was read from another book. Bring them onto this tracker before clearing.');
  }
  if (rec.closed) throw new Error(rec.name + ' is already cleared / closed.');
  if (!rec.row) throw new Error('Cannot find a writable row for ' + rec.name + '.');

  var assess = clearanceAssessmentV1_(rec);
  if (!assess.canClear) {
    throw new Error(rec.name + ' is not ready for the truck yet.\n\n' +
      (assess.gaps.length ? assess.gaps.join('\n') : 'Finish Phase 4 and every skill sign-off first.'));
  }
  // R7: the release screen read Phase 4, the two-key rule did not. Refused
  // with the reason the screen shows, until CURRENT PHASE is corrected.
  var phaseProblem = releasePhaseProblemV1_(rec);
  if (phaseProblem) {
    throw new Error(rec.name + ' cannot be cleared yet. ' + phaseProblem + '.\n\nNothing was written.');
  }
  // Two keys for a Paramedic in Phase 4 (rule B', owner decision D-2; the
  // tracker's rule). An Advanced EMT or an EMT is released on the Division
  // key alone. Fails closed: a level nobody can read is treated as Paramedic,
  // and anything unreadable leaves the keys "not on file".
  var dual = assess.dualAuth || dualAuthForV1_(rec);
  // Round 8b (hard guard): the keys must have been read from the row this
  // writes. A name the two-key check cannot resolve to one row is refused
  // just below, with the keys' own reason; any other mismatch is refused here.
  var keyRowProblem = releaseKeyRowProblemV1_(rec, dual);
  if (keyRowProblem && !dual.unresolved) {
    throw new Error(rec.name + ' cannot be cleared: ' + keyRowProblem + '.\n\nNothing was written.');
  }
  if (dual.required && !(dual.division && dual.medical)) {
    var levelText = dual.levelInDoubt ? 'LEVEL differs between the rows of this name on ' + PORTAL.TAB.MASTER +
        ', so it is treated as ' + DUAL_RELEASE_LEVELS_V1.join(' or ')
      : inNormListV1_(rec.level, DUAL_RELEASE_LEVELS_V1) ? rec.level
      : (rec.level ? 'level "' + rec.level + '" is not one the portal recognises, so it is treated as ' +
         DUAL_RELEASE_LEVELS_V1.join(' or ') : 'level not recorded, so it is treated as ' +
         DUAL_RELEASE_LEVELS_V1.join(' or '));
    var missingKeys = [];
    if (!dual.division) missingKeys.push(DUAL_RELEASE_ROLE_DIVISION_V1);
    if (!dual.medical) missingKeys.push(DUAL_RELEASE_ROLE_MEDICAL_V1);
    throw new Error(rec.name + ' (' + levelText + ') cannot be cleared yet. Releasing a ' +
      DUAL_RELEASE_LEVELS_V1.join(' or ') + ' in ' + DUAL_RELEASE_PHASE_V1 + ' needs two authorisations ' +
      'on file: the ' + DUAL_RELEASE_ROLE_DIVISION_V1 + ' and the ' + DUAL_RELEASE_ROLE_MEDICAL_V1 +
      ', each filing a Training Decision Record (Item type: ' + DUAL_RELEASE_ITEM_V1 + ', Decision: ' +
      DUAL_RELEASE_DECISIONS_V1.join(' or ') + ', Phase at decision: ' + DUAL_RELEASE_PHASE_V1 +
      '), as two different people, after the open ' + DUAL_RELEASE_ITEM_V1 + ' on 12 DECISION QUEUE was ' +
      'raised, or after ' + DUAL_RELEASE_PHASE_V1 + ' began when none is open. Each role\'s newest filing ' +
      'is the one that counts.\n\nMissing: the ' + missingKeys.join(' and the ') + ' key' +
      (missingKeys.length > 1 ? 's' : '') + '. Why: ' + (dual.why || 'an authorisation is missing') +
      '.\n\nNothing was written.');
  }

  if (keyRowProblem) throw new Error(rec.name + ' cannot be cleared: ' + keyRowProblem + '.\n\nNothing was written.');

  var t = readTabV1_(PORTAL.TAB.MASTER);
  if (!t.ok) throw new Error(PORTAL.TAB.MASTER + ' is missing.');

  var statusHeader = t.col['SET STATUS'] !== undefined ? 'SET STATUS'
                   : (t.col['PROGRAM STATUS'] !== undefined ? 'PROGRAM STATUS' : '');
  if (!statusHeader) {
    throw new Error('No SET STATUS / PROGRAM STATUS column on the master. Nothing was written.');
  }

  writeReleaseArchiveV1_(rec, viewer.email, why, PORTAL_CLEARED_STATUS,
    'Cleared for independent partner duty by ' + viewer.email + ': ' + why);

  t.sheet.getRange(rec.row, t.col[statusHeader] + 1).setValue(PORTAL_CLEARED_STATUS);

  var cancelled = cancelOpenSkillQueueForV1_(rec.name);
  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;

  var sync = null;
  try { sync = syncRegisteredFormChoicesV1_(); } catch (eSync) {}

  auditRequiredV1_('TRAINEE CLEARED', viewer.email,
    rec.name + ' | phase ' + (rec.phase || '?') + ' | independent partner | cancelled ' +
    cancelled + ' | ' + why.slice(0, 160),
    rec.name + ' was cleared for independent partner duty on ' + PORTAL.TAB.MASTER + '.');

  var msg = rec.name + ' is cleared for independent partner duty. Captured with your reason.';
  if (cancelled) msg += ' ' + cancelled + ' open skill request(s) cancelled.';
  if (sync && sync.ok && sync.forms > 0) msg += ' Form Trainee lists updated.' + formSyncDecisionRecordLeftV1_(sync);
  else msg += ' ' + formSyncSentenceV1_(sync, rec.name);
  return {
    ok: true,
    name: rec.name,
    phase: rec.phase,
    cancelled: cancelled,
    message: msg
  };
}

/**
 * End training without truck clearance. Sets Closed / Released so they leave
 * Active digests and form Trainee lists. Typed reason required. No Phase 4 gate.
 * expectedStatus (optional) is the status the page showed; a mismatch refuses
 * (refuseIfStaleV1_).
 */
/** closeTraineeV1, under the portal lock (B-07). */
function closeTraineeV1(traineeName, reason, expectedStatus) {
  return withPortalLockV1_(function () {
    return closeTraineeUnlockedV1_(traineeName, reason, expectedStatus);
  });
}

function closeTraineeUnlockedV1_(traineeName, reason, expectedStatus) {
  var viewer = requireDivisionWritableV1_('close a trainee out of training');
  var why = String(reason || '').trim();
  if (why.length < 8) {
    throw new Error('Type why training is ending. It goes on the permanent record in your name.');
  }
  var who = String(traineeName || '').trim();
  var rec = findTraineeOnMasterV1_(who);
  if (!rec) throw new Error('No trainee named "' + who + '" on the master.');
  refuseIfLifecycleAmbiguousV1_(rec);
  // P8a write guard, before the closed check (review F8) and the stale check (PR6, review ID-3).
  refuseIfStatusInDoubtV1_(rec, 'CLOSE', viewer);
  refuseIfStaleV1_(rec, 'status', rec.status, expectedStatus);
  if (rec.from) {
    throw new Error(rec.name + ' was read from another book. Bring them onto this tracker before closing.');
  }
  if (rec.closed) throw new Error(rec.name + ' is already cleared / closed.');
  if (!rec.row) throw new Error('Cannot find a writable row for ' + rec.name + '.');

  var t = readTabV1_(PORTAL.TAB.MASTER);
  if (!t.ok) throw new Error(PORTAL.TAB.MASTER + ' is missing.');

  var statusHeader = t.col['SET STATUS'] !== undefined ? 'SET STATUS'
                   : (t.col['PROGRAM STATUS'] !== undefined ? 'PROGRAM STATUS' : '');
  if (!statusHeader) {
    throw new Error('No SET STATUS / PROGRAM STATUS column on the master. Nothing was written.');
  }

  writeReleaseArchiveV1_(rec, viewer.email, why, PORTAL_CLOSED_STATUS,
    'Training closed by ' + viewer.email + ': ' + why);

  t.sheet.getRange(rec.row, t.col[statusHeader] + 1).setValue(PORTAL_CLOSED_STATUS);

  var cancelled = cancelOpenSkillQueueForV1_(rec.name);
  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;

  var sync = null;
  try { sync = syncRegisteredFormChoicesV1_(); } catch (eSync) {}

  auditRequiredV1_('TRAINEE CLOSED', viewer.email,
    rec.name + ' | phase ' + (rec.phase || '?') + ' | closed / released | cancelled ' +
    cancelled + ' | ' + why.slice(0, 160),
    rec.name + ' was closed out of training on ' + PORTAL.TAB.MASTER + '.');

  var msg = rec.name + ' is closed out of training (Closed / Released). ' +
    'They will not get Monday status cards. Your reason is on the record.';
  if (cancelled) msg += ' ' + cancelled + ' open skill request(s) cancelled.';
  if (sync && sync.ok && sync.forms > 0) msg += ' Form Trainee lists updated.' + formSyncDecisionRecordLeftV1_(sync);
  else msg += ' ' + formSyncSentenceV1_(sync, rec.name);
  return {
    ok: true,
    name: rec.name,
    phase: rec.phase,
    status: PORTAL_CLOSED_STATUS,
    cancelled: cancelled,
    message: msg
  };
}

/** 'written', or 'absent' when this tracker keeps no assignment history.
 *  Throws when the tab is there and the row cannot be written. */
function appendAssignmentHistoryV1_(rec, newPhase, eff, by, why) {
  var book = targetBookV1_();
  var sh = book.getSheetByName(PORTAL_ASSIGNMENTS_TAB);
  if (!sh) return 'absent';
  var t = readTabUncachedV1_(PORTAL_ASSIGNMENTS_TAB);
  if (!t.ok) return 'absent';
  var row = new Array(t.headers.length);
  for (var i = 0; i < row.length; i++) row[i] = '';
  function put(h, v) {
    if (t.col[h] !== undefined) row[t.col[h]] = v;
  }
  put('TRAINEE', rec.name);
  put('LEVEL', rec.level);
  put('FTO', rec.fto);
  put('PHASE', newPhase);
  put('PHASE START', eff);
  put('STATUS', 'ACTIVE');
  put('OPENED', new Date());
  put('SOURCE', 'advancement by ' + by + ' (Field Training)');
  put('NOTES', why);
  sh.getRange(sh.getLastRow() + 1, 1, 1, row.length).setValues([row]);
  return 'written';
}

function writeReleaseArchiveV1_(rec, by, why, finalStatus, notes) {
  var book = targetBookV1_();
  var stamp = new Date();
  var status = finalStatus || PORTAL_CLEARED_STATUS;
  var payload = {
    'DATE ARCHIVED': stamp,
    'TRAINEE': rec.name,
    'LEVEL': rec.level || '',
    'FTO': rec.fto || '',
    'PHASE AT EXIT': rec.phase || '',
    'FINAL STATUS': status,
    'NOTES': notes || ('Status set to ' + status + ' by ' + by + ': ' + why),
    'RELEASED BY': by,
    'EMAIL': rec.email || ''
  };

  var sh = book.getSheetByName(PORTAL_ARCHIVE_TAB);
  if (sh) {
    var t = readTabUncachedV1_(PORTAL_ARCHIVE_TAB);
    if (t.ok && t.headers.length) {
      var row = new Array(t.headers.length);
      for (var i = 0; i < row.length; i++) row[i] = '';
      Object.keys(payload).forEach(function (h) {
        if (t.col[h] !== undefined) row[t.col[h]] = payload[h];
      });
      sh.getRange(sh.getLastRow() + 1, 1, 1, row.length).setValues([row]);
      return;
    }
  }

  // Fallback log owned by the portal — always available.
  sh = book.getSheetByName(PORTAL_RELEASE_LOG);
  if (!sh) {
    sh = book.insertSheet(PORTAL_RELEASE_LOG);
    sh.getRange(1, 1).setValue(
      'Clearances and closes captured from Field Training. Do not edit or sort.')
      .setFontWeight('bold');
    sh.getRange(PORTAL.HEADER_ROW, 1, 1, 8)
      .setValues([['DATE ARCHIVED', 'TRAINEE', 'LEVEL', 'FTO', 'PHASE AT EXIT',
                   'FINAL STATUS', 'RELEASED BY', 'NOTES']])
      .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
    sh.setFrozenRows(PORTAL.HEADER_ROW);
  }
  sh.appendRow([
    stamp, rec.name, rec.level || '', rec.fto || '', rec.phase || '',
    status, by, why
  ]);
}

function cancelOpenSkillQueueForV1_(traineeName) {
  var t = readTabV1_(PORTAL.TAB.QUEUE);
  if (!t.ok || t.col['TRAINEE'] === undefined) return 0;
  if (t.col['RECORD STATUS'] === undefined) return 0;
  var want = normNameV1_(traineeName);
  if (!want) return 0;                       // no name: never the rows with a blank TRAINEE
  var n = 0;
  t.rows.forEach(function (r, i) {
    if (normNameV1_(r[t.col['TRAINEE']]) !== want) return;
    if (String(r[t.col['RECORD STATUS']] || '').trim() !== 'OPEN') return;
    t.sheet.getRange(t.firstDataRow + i, t.col['RECORD STATUS'] + 1)
      .setValue('CANCELLED : TRAINEE CLOSED');
    n++;
  });
  return n;
}


/* ======================================================================
 * 93_Acknowledge.gs
 * ====================================================================== */

/**
 * "I have seen this."
 *
 * The Division screen names three people and a reason each: 27 days since an
 * evaluation, not responding to training, never evaluated. Tapping one used to
 * open a screen that did not even repeat the reason, let alone offer anything
 * to do about it. Three problems, no way to act on any of them, and no way to
 * stop being shown them tomorrow.
 *
 * The doctrine says exactly what the answer is not:
 *
 *   "Never build anything that blanks a finding without the data changing or
 *    a named acknowledgment."
 *
 * So this is the named acknowledgment, and nothing more. It does not clear a
 * finding and it cannot. It records that a named person saw it, in their own
 * words, on a date, and how long they are asking for before it comes back.
 * The finding stays on the screen the whole time - demoted out of the alarm
 * list, never deleted from it.
 *
 * Three properties make it safe to defend:
 *
 *   APPEND ONLY   Nothing here edits or deletes a row. An acknowledgment you
 *                 disagree with is superseded by a later one, exactly the way
 *                 a decision is revoked rather than erased.
 *
 *   IT EXPIRES    A hold lasts a stated number of days and then the finding is
 *                 back, unchanged. Without that, acknowledging is just a way
 *                 to hide something permanently, which is the thing the rule
 *                 above exists to prevent.
 *
 *   IT IS KEYED   TO THE FINDING'S OWN WORDS. "27 days since an evaluation" is
 *                 not the same finding as "34 days since an evaluation", so
 *                 acknowledging one does not silence the other. When the data
 *                 changes, the new state surfaces on its own.
 */

var ACK_HEADERS_V1 = ['WHEN', 'TRAINEE', 'FINDING', 'WHO', 'NOTE', 'HOLDS UNTIL'];

/** The log, made if it is not there. Returns 'present', 'created' or ''. */
function ensureAckLogV1_() {
  try {
    var book = targetBookV1_();
    if (book.getSheetByName(PORTAL.TAB.ACKS)) return 'present';
    var sh = book.insertSheet(PORTAL.TAB.ACKS);
    sh.getRange(1, 1).setValue(
      'Findings the Training Division has seen, in their own words. Written by ' +
      'the portal, append only. Do not edit, sort or delete rows: an entry you ' +
      'disagree with is superseded by a later one.').setFontWeight('bold');
    sh.getRange(PORTAL.HEADER_ROW, 1, 1, ACK_HEADERS_V1.length)
      .setValues([ACK_HEADERS_V1])
      .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
    sh.setFrozenRows(PORTAL.HEADER_ROW);
    forgetTabsV1_();
    return 'created';
  } catch (e) { return ''; }
}

/** How long a hold may last. A month is the outside of "I am dealing with it";
 *  anything longer is a decision, and a decision belongs on the record as one. */
var ACK_MAX_DAYS_V1 = 30;
var ACK_DEFAULT_DAYS_V1 = 7;

function ackDaysV1_(v) {
  var n = Math.floor(Number(v));
  if (!n || n < 1) return ACK_DEFAULT_DAYS_V1;
  return n > ACK_MAX_DAYS_V1 ? ACK_MAX_DAYS_V1 : n;
}

/** Everything ever acknowledged, read across every listed spreadsheet. */
function ackRowsV1_() {
  var t = readTabAllV1_(PORTAL.TAB.ACKS);
  if (!t.ok) return [];
  var iWhen = headerIndexV1_(t, ['WHEN']);
  var iWho  = headerIndexV1_(t, ['TRAINEE']);
  var iWhat = headerIndexV1_(t, ['FINDING']);
  var iBy   = headerIndexV1_(t, ['WHO']);
  var iNote = headerIndexV1_(t, ['NOTE']);
  var iTill = headerIndexV1_(t, ['HOLDS UNTIL']);
  if (iWho < 0 || iWhat < 0) return [];

  var out = [];
  t.rows.forEach(function (r) {
    var who = atV1_(r, iWho);
    if (!normNameV1_(who)) return;           // no name (blank or invisible characters only)
    out.push({
      norm: normNameV1_(who),
      finding: atV1_(r, iWhat),
      by: atV1_(r, iBy),
      note: atV1_(r, iNote),
      when: iWhen < 0 ? null : asDateV1_(r[iWhen]),
      until: iTill < 0 ? null : asDateV1_(r[iTill])
    });
  });
  return out;
}

/** The acknowledgment standing over this exact finding right now, or null.
 *
 *  The LAST matching row wins, because the log is append-only and a later
 *  entry supersedes an earlier one. An expired hold returns null: the finding
 *  is back, and the record of having seen it is still there. */
function liveAckForV1_(norm, finding, rows) {
  var f = String(finding || '').trim().toLowerCase();
  if (!f) return null;
  var now = new Date();
  var hit = null;
  (rows || ackRowsV1_()).forEach(function (a) {
    if (a.norm !== norm) return;
    if (String(a.finding || '').trim().toLowerCase() !== f) return;
    hit = a;
  });
  if (!hit) return null;
  if (!hit.until || hit.until.getTime() < now.getTime()) return null;
  return { by: hit.by, note: hit.note,
           when: hit.when ? hit.when.toDateString() : '',
           until: hit.until.toDateString(),
           daysLeft: Math.max(0, Math.ceil((hit.until - now) / 86400000)) };
}

/** Everything the Division has ever said about one person, newest first.
 *  Read only, and shown on their sheet whether it is still holding or not. */
function ackHistoryForV1_(norm) {
  var now = new Date();
  return ackRowsV1_().filter(function (a) { return a.norm === norm; })
    .map(function (a) {
      return { finding: a.finding, by: a.by, note: a.note,
               when: a.when ? a.when.toDateString() : '',
               until: a.until ? a.until.toDateString() : '',
               live: !!(a.until && a.until.getTime() >= now.getTime()),
               at: a.when ? a.when.getTime() : 0 };
    })
    .sort(function (x, y) { return y.at - x.at; });
}


/* ======================================================================
 * 94_Assign.gs
 * ====================================================================== */

/**
 * Who trains whom.
 *
 * The ASSIGNED FTO column on the trainee master is a dropdown, and the list
 * inside it is a fixed list of names typed in at some point in the past. It
 * does not follow the roster. So every time the roster changes, that dropdown
 * quietly becomes wrong, and the sheet starts refusing names that are now
 * perfectly correct:
 *
 *   "The data you entered in cell E10 violates the data validation rules"
 *
 * That single stale list is what stopped Hollis Laterby being written, and what
 * would have stopped Quinn Mockridge. It is also, indirectly, how a whole sentence
 * of the dropdown's own help text ended up in a trainee's cell.
 *
 * So this rebuilds the list from the roster before writing anything into it.
 * The dropdown becomes what it always should have been: the people who
 * actually work here, and nobody else.
 *
 * Every roster change in this project now rebuilds it too - a rename, a
 * retirement, somebody joining - so it cannot go stale again.
 *
 * What it will not do:
 *   Offer somebody who has left. That is the point of rebuilding it.
 *   Write an assignment to an officer who is not on the active roster.
 *   Guess between two people with the same name.
 */

var PORTAL_ASSIGN_PROPERTY = 'PORTAL_ASSIGN';
var PORTAL_ASSIGN_LOG = 'PORTAL ASSIGNMENT LOG';

/** The ASSIGNED FTO column on the trainee master, or null. */
function assignColumnV1_() {
  var t = readTabV1_(PORTAL.TAB.MASTER);
  if (!t.ok) return null;
  var header = '';
  ['ASSIGNED FTO', 'TRAINING OFFICER', 'FTO'].forEach(function (h) {
    if (!header && t.col[h] !== undefined) header = h; });
  if (!header) return null;
  var sh = targetBookV1_().getSheetByName(PORTAL.TAB.MASTER);
  if (!sh) return null;
  return { tab: t, sheet: sh, header: header, col: t.col[header] + 1 };
}

/** Puts the active roster into the ASSIGNED FTO dropdown.
 *
 *  Returns { ok, names, was, why }. It reads the old rule first so the report
 *  can say what it replaced, and so undoAssignDropdown() can put it back. */
function rebuildFtoDropdownV1_() {
  var c = assignColumnV1_();
  if (!c) return { ok: false, names: [], was: null, why: 'no ASSIGNED FTO column' };

  var names = [];
  try {
    rosterActivePeopleV1_().forEach(function (p) {
      if (p.name && names.indexOf(p.name) < 0) names.push(p.name); });
  } catch (e) { return { ok: false, names: [], was: null, why: String(e.message || e) }; }
  if (!names.length) return { ok: false, names: [], was: null, why: 'the roster names nobody' };
  names.sort();

  var firstRow = c.tab.firstDataRow;
  var lastRow = Math.max(c.sheet.getMaxRows ? c.sheet.getMaxRows() : c.sheet.getLastRow(),
                         c.sheet.getLastRow(), firstRow);
  var nRows = Math.max(lastRow - firstRow + 1, 1);

  // what it held before, so the report can say what changed
  var was = null;
  try {
    var old = c.sheet.getRange(firstRow, c.col).getDataValidation();
    if (old) {
      var vals = old.getCriteriaValues() || [];
      was = { type: String(old.getCriteriaType()),
              list: (vals[0] && vals[0].slice) ? vals[0].slice() : [] };
    }
  } catch (e) {}

  try {
    c.sheet.getRange(firstRow, c.col, nRows, 1).setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList([''].concat(names), true)
        .setAllowInvalid(false)
        .setHelpText('Pick a training officer.')
        .build());
  } catch (e) {
    return { ok: false, names: names, was: was, why: String(e.message || e) };
  }
  return { ok: true, names: names, was: was, why: '', header: c.header, col: c.col };
}

/** Rebuilds it and says what happened, on its own. */
function fixFtoDropdown() {
  requireOwnerRunV1_('fixFtoDropdown');
  var r = rebuildFtoDropdownV1_();
  if (!r.ok) {
    return noteV1_('Could not rebuild the ASSIGNED FTO dropdown: ' + r.why +
      '\n\nNothing was changed.');
  }
  var L = ['THE ASSIGNED FTO DROPDOWN NOW MATCHES THE ROSTER', '',
    'In : ' + safeTargetNameV1_(), '',
    r.names.length + ' name(s) in it, everybody on the roster who still works here:'];
  r.names.forEach(function (n) { L.push('  ' + n); });
  if (r.was && r.was.list && r.was.list.length) {
    var gone = r.was.list.filter(function (n) {
      return n && r.names.indexOf(String(n)) < 0; });
    var added = r.names.filter(function (n) {
      return r.was.list.map(String).indexOf(n) < 0; });
    if (added.length) { L.push(''); L.push('Added: ' + added.join(', ')); }
    if (gone.length) {
      L.push('');
      L.push('No longer offered: ' + gone.map(String).join(', '));
      L.push('  Nobody\'s existing assignment was changed. A trainee still');
      L.push('  assigned to one of these appears on the Division screen under');
      L.push('  "On nobody\'s list".');
    }
    if (!added.length && !gone.length) { L.push(''); L.push('It was already correct.'); }
  }
  L.push('');
  L.push('This list was a fixed one, typed in at some point, that did not follow');
  L.push('the roster. That is what refused a renamed officer. Every roster change in');
  L.push('this portal rebuilds it now, so it cannot go stale again.');
  return noteV1_(L.join('\n'));
}

/* ---------------------------------------------------------------- *
 *  Assigning a trainee to an officer
 * ---------------------------------------------------------------- */

/** "Linnea Fakeham -> Quinn Mockridge", semicolons between several. */
function assignRequestsV1_() {
  var raw = String(PropertiesService.getScriptProperties()
    .getProperty(PORTAL_ASSIGN_PROPERTY) || '');
  var out = [];
  raw.split(/[;\n\r]+/).forEach(function (piece) {
    var m = String(piece).split(/\s*(?:->|=>|-->|:)\s*/);
    if (m.length !== 2) return;
    var who = m[0].replace(/[,|\t]+/g, ' ').replace(/\s+/g, ' ').trim();
    var fto = m[1].replace(/[,|\t]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!normNameV1_(who) || !normNameV1_(fto)) return;   // invisible characters only: no name
    out.push({ trainee: who, fto: fto });
  });
  return out;
}

function assignPlanV1_() {
  var plan = { set: [], same: [], noTrainee: [], noFto: [], twoRows: [], problem: '',
               header: '' };
  plan.requests = assignRequestsV1_();
  if (!plan.requests.length) {
    plan.problem = 'Nothing is in ' + PORTAL_ASSIGN_PROPERTY + '.\n\n' +
      'The trainee, an arrow, and their training officer:\n' +
      '  Linnea Fakeham -> Quinn Mockridge\n\n' +
      'More than one? Put a semicolon between them.';
    return plan;
  }

  var c = assignColumnV1_();
  if (!c) {
    plan.problem = PORTAL.TAB.MASTER + ' has no ASSIGNED FTO column.';
    return plan;
  }
  plan.header = c.header;

  var t = c.tab;
  var active = rosterActivePeopleV1_();

  plan.requests.forEach(function (req) {
    var tn = normNameV1_(req.trainee);
    var rows = [];
    t.rows.forEach(function (r, i) {
      if (normNameV1_(r[t.col['TRAINEE']]) === tn) {
        rows.push({ row: realRowV1_(t, i),
                    now: String(r[t.col[c.header]] == null ? '' : r[t.col[c.header]]).trim(),
                    closed: masterStatusClosedV1_(pickV1_(t, r, ['SET STATUS', 'PROGRAM STATUS'])) });
      }
    });
    if (!rows.length) { plan.noTrainee.push(req); return; }
    // Rule K1 (Phase 3b I1): of several rows of the name, exactly one active
    // row is the trainee (a re-enrolment beside a cleared row). None, or more
    // than one, is refused as before.
    if (rows.length > 1) {
      var live = rows.filter(function (x) { return !x.closed; });
      if (live.length !== 1) {
        plan.twoRows.push({ name: req.trainee,
          rows: rows.map(function (x) { return x.row; }) });
        return;
      }
      rows = live;
    }

    // The officer has to be somebody who works here. Writing a name the
    // roster does not have is how a trainee ends up on nobody's list, which
    // is the exact thing this is for.
    var fn = normNameV1_(req.fto);
    var hits = active.filter(function (p) { return p.norm === fn; });
    if (!hits.length) { plan.noFto.push(req); return; }
    if (hits.length > 1) {
      plan.twoRows.push({ name: req.fto,
        rows: hits.map(function (p) { return p.row; }) });
      return;
    }

    var row = rows[0];
    if (row.row < 0) {
      plan.noTrainee.push({ trainee: req.trainee, fto: req.fto,
        why: 'that row is in another spreadsheet, not this one' });
      return;
    }
    if (normNameV1_(row.now) === fn) {
      plan.same.push({ trainee: req.trainee, fto: hits[0].name, row: row.row });
      return;
    }
    plan.set.push({ trainee: req.trainee, fto: hits[0].name, row: row.row, was: row.now });
  });

  plan.set.sort(function (a, b) { return a.row - b.row; });
  return plan;
}

/** The before picture. Writes nothing. */
function assignBeforeAndAfter() {
  requireOwnerRunV1_('assignBeforeAndAfter');
  var p = assignPlanV1_();
  var L = ['ASSIGNING TRAINEES  (nothing has been written)', '',
    'In   : ' + safeTargetNameV1_(),
    'Mode : ' + safeModeV1_(), ''];
  if (p.problem) { L.push(p.problem); return noteV1_(L.join('\n')); }
  assignBodyV1_(p, L, false);
  L.push('');
  L.push('Nothing has been written. To do it: assignFto()');
  return noteV1_(L.join('\n'));
}

function assignBodyV1_(p, L, done) {
  p.set.forEach(function (s) {
    L.push((done ? 'ASSIGNED   ' : 'WOULD ASSIGN   ') + s.trainee + '   ->   ' + s.fto);
    L.push('  row ' + s.row + ', ' + p.header + ' was ' +
           (s.was ? '"' + (s.was.length > 60 ? s.was.slice(0, 60) + '...' : s.was) + '"'
                  : '(blank)'));
    L.push('');
  });
  if (p.same.length) {
    L.push('ALREADY ASSIGNED THAT WAY  (' + p.same.length + ')');
    p.same.forEach(function (s) { L.push('  ' + s.trainee + '   ->   ' + s.fto); });
    L.push('');
  }
  if (p.noTrainee.length) {
    L.push('NO SUCH TRAINEE  (' + p.noTrainee.length + ')');
    p.noTrainee.forEach(function (r) {
      L.push('  ' + r.trainee + (r.why ? '   ' + r.why : ''));
    });
    L.push('  The name has to match ' + PORTAL.TAB.MASTER + ' exactly.');
    L.push('');
  }
  if (p.noFto.length) {
    L.push('NOT ON THE ACTIVE ROSTER  (' + p.noFto.length + ')');
    p.noFto.forEach(function (r) { L.push('  ' + r.fto + '   for ' + r.trainee); });
    L.push('  Assigning somebody the roster does not have is how a trainee ends');
    L.push('  up on nobody\'s list, which is what this exists to prevent. If they');
    L.push('  are new, set ' + PORTAL_ADD_FTO_PROPERTY + ' and run addFto first.');
    L.push('');
  }
  if (p.twoRows.length) {
    L.push('MORE THAN ONE ROW WITH THAT NAME  (' + p.twoRows.length + ')');
    p.twoRows.forEach(function (d) {
      L.push('  ' + d.name + '   rows ' + d.rows.join(', ') + '   left alone');
    });
    L.push('');
  }
  return L;
}

/** Rebuilds the dropdown from the roster, then writes the assignments. */
function assignFto() {
  requireOwnerRunV1_('assignFto');
  var p = assignPlanV1_();
  if (p.problem) return noteV1_(p.problem);

  var L = ['WHO TRAINS WHOM', '',
    'In     : ' + safeTargetNameV1_(),
    'Run by : ' + (whoIsAskingV1_() || 'unidentified'), ''];

  // First, so the sheet will actually accept the names about to be written.
  var d = rebuildFtoDropdownV1_();
  if (d.ok) {
    L.push('The ASSIGNED FTO dropdown was rebuilt from the roster first: ' +
           d.names.length + ' name(s).');
    L.push('');
  } else if (p.set.length) {
    L.push('Could not rebuild the ASSIGNED FTO dropdown (' + d.why + '), so the');
    L.push('sheet may refuse a name it should accept. Anything refused is');
    L.push('reported below and nothing is left half-written.');
    L.push('');
  }

  if (!p.set.length) {
    L.push('Nothing was changed.');
    L.push('');
    assignBodyV1_(p, L, true);
    return noteV1_(L.join('\n'));
  }

  var c = assignColumnV1_();
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  var manifest = [], written = [], refused = [];

  p.set.forEach(function (s) {
    try {
      c.sheet.getRange(s.row, c.col).setValue(s.fto);
    } catch (e) {
      refused.push({ s: s, why: validationReasonV1_(c.sheet, s.row, c.col) });
      return;
    }
    manifest.push([stamp, PORTAL.TAB.MASTER, s.row, c.header, s.trainee,
                   s.was, s.fto, whoIsAskingV1_() || 'unidentified', PORTAL.VERSION]);
    written.push(s);
  });

  writeAssignManifestV1_(manifest);
  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;

  L.push(written.length + ' assignment(s) written.');
  L.push('');
  assignBodyV1_({ set: written, same: p.same, noTrainee: p.noTrainee, noFto: p.noFto,
                  twoRows: p.twoRows, header: p.header }, L, true);

  if (refused.length) {
    L.push('THE SHEET REFUSED  (' + refused.length + ')');
    refused.forEach(function (r) {
      L.push('  ' + r.s.trainee + '   ' + r.why);
    });
    L.push('  Those trainees stay where they were, and the Division screen still');
    L.push('  shows them under "On nobody\'s list" if that is where they were.');
    L.push('');
  }

  if (written.length) {
    L.push('Those trainees now appear on their officer\'s screen. Run START to');
    L.push('check nothing is left over.');
    L.push('');
    L.push('To reverse it: undoAssign()');
  }
  return noteV1_(L.join('\n'));
}

function writeAssignManifestV1_(rows) {
  if (!rows.length) return;
  var book = targetBookV1_();
  var sh = book.getSheetByName(PORTAL_ASSIGN_LOG);
  if (!sh) {
    sh = book.insertSheet(PORTAL_ASSIGN_LOG);
    sh.getRange(1, 1).setValue(
      'Assignments the portal wrote. Do not edit or sort.').setFontWeight('bold');
    sh.getRange(PORTAL.HEADER_ROW, 1, 1, 9)
      .setValues([['RUN', 'TAB', 'ROW', 'COLUMN', 'TRAINEE', 'WAS', 'NOW', 'BY', 'VERSION']])
      .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
    sh.setFrozenRows(PORTAL.HEADER_ROW);
  }
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 9).setValues(rows);
}

/** Puts the last run's assignments back to what they were. */
function undoAssign() {
  requireOwnerRunV1_('undoAssign');
  var t = readTabV1_(PORTAL_ASSIGN_LOG);
  if (!t.ok || !t.rows.length) return noteV1_('This portal has written no assignments.');
  var runs = t.rows.map(function (r) { return String(r[t.col['RUN']] || ''); })
    .filter(String).sort();
  var last = runs[runs.length - 1];
  var entries = t.rows.filter(function (r) { return String(r[t.col['RUN']] || '') === last; })
    .map(function (r) {
      return { row: Number(r[t.col['ROW']]), trainee: String(r[t.col['TRAINEE']] || ''),
               was: String(r[t.col['WAS']] || ''), now: String(r[t.col['NOW']] || '') };
    });
  if (!entries.length) return noteV1_('The log names nothing for the last run.');

  var c = assignColumnV1_();
  if (!c) return noteV1_(PORTAL.TAB.MASTER + ' has no ASSIGNED FTO column.');

  var put = [], left = [];
  entries.forEach(function (e) {
    var now = String(c.sheet.getRange(e.row, c.col).getValue() || '').trim();
    if (normNameV1_(now) !== normNameV1_(e.now)) {
      left.push({ e: e, found: now || '(empty)' });
      return;
    }
    try { c.sheet.getRange(e.row, c.col).setValue(e.was); }
    catch (err) {
      // Putting back what was there can itself be refused: the old value may
      // be a name the rebuilt dropdown no longer offers, which is often the
      // whole reason it was changed.
      left.push({ e: e, found: 'the sheet refused "' + e.was + '" - it is not in the dropdown' });
      return;
    }
    put.push(e);
  });
  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;

  var L = ['ASSIGNMENTS REVERSED', '',
    put.length + ' put back to what they were on ' + last, ''];
  put.forEach(function (e) {
    L.push('  ' + e.trainee + '   ->   ' + (e.was || '(blank)'));
  });
  if (left.length) {
    L.push('');
    L.push('LEFT ALONE  (' + left.length + ')');
    left.forEach(function (l) { L.push('  ' + l.e.trainee + '   ' + l.found); });
  }
  return noteV1_(L.join('\n'));
}

/** Named for the job. */
function WHO_TRAINS_WHOM() { requireOwnerRunV1_('WHO_TRAINS_WHOM'); return assignFto(); }
function FIX_THE_FTO_DROPDOWN() { requireOwnerRunV1_('FIX_THE_FTO_DROPDOWN'); return fixFtoDropdown(); }


/* ======================================================================
 * 95_Unprocessed.gs
 * ====================================================================== */

/**
 * Things already in the tracker that nothing is reading.
 *
 * A Google Form linked to a spreadsheet drops every response into a tab of
 * its own - "Form Responses 1" and the like - with its header on row 1. That
 * happens whether or not anything is listening. So a form with no submit
 * trigger does not lose its answers: they arrive, they sit in that tab, and
 * nothing ever turns them into rows in the log that the rest of the system
 * reads.
 *
 * Both reports here are READ ONLY, in every mode, and neither writes to
 * anything. They find what is sitting unused and say what it is.
 *
 * Turning a response into a skill-evidence row is the tracker's own ingestion
 * job and this portal does not do it. Saying exactly what is waiting is
 * something it can do, and that is what this is for.
 */

/** Every tab in the target that looks like a Google Forms response sheet.
 *
 *  The signature: the header sits on ROW 1, its first column is Timestamp,
 *  as Google writes it, and there is an Email Address column. A tab this
 *  portal already knows by name is never one of these. A book that cannot be
 *  opened is an error, never "nothing waiting".
 *
 *  A-R13: a skills-shaped tab (skillsResponseTabV1_) does not need the Email
 *  Address column. The combined skills log does not collect addresses, and
 *  requiring it made its responses invisible to this scan. The relaxation is
 *  for skills tabs only: the hub forms (shift evaluation, self-reflection,
 *  urgent concern, decision record) do not collect addresses either, but
 *  their answers go to 02/03/04/16, never to the skill evidence log, so a
 *  response-id match could never mark them processed and every one of them
 *  would show as waiting on the Division desk.
 *
 *  Phase 3b I8 (tracker T-N2): the Training Decision Record's response tab is
 *  never one of these, recognised by header (decisionResponseTabV1_) the way
 *  the tracker recognises it. Its answers go to 16 DECISIONS RAW. When the
 *  form collects email addresses, Google adds "Email Address" at column B; the
 *  tab used to pass the Email Address test above, and every filing on it
 *  showed as a waiting response on the Division Inbox.
 *
 *  PR6 (review ID-2): only a tab the tracker itself would call the Decision
 *  Record is skipped (responseTabClassV1_, in the tracker's order). A skills
 *  tab that happens to ask "Filed by" is still a skills tab and is listed. */
function formResponseTabsV1_() {
  var out = [];
  var book = targetBookV1_();

  book.getSheets().forEach(function (sh) {
    var name = sh.getName();
    if (knownTabV1_(name)) return;
    if (sh.getLastRow() < 1) return;

    var lastCol = Math.max(sh.getLastColumn(), 1);
    var headers;
    try {
      headers = sh.getRange(1, 1, 1, lastCol).getValues()[0]
        .map(function (h) { return String(h == null ? '' : h).trim(); });
    } catch (e) { return; }

    if (!headers.length) return;
    if (bareV1_(headers[0]) !== 'TIMESTAMP') return;
    if (decisionResponseTabV1_({ name: name, headers: headers })) return;   // I8: with or without Email Address
    var hasEmail = headers.some(function (h) { return bareV1_(h) === 'EMAILADDRESS'; });
    if (!hasEmail && !skillsResponseTabV1_({ name: name, headers: headers })) return;

    var col = {};
    headers.forEach(function (h, i) { if (h) col[h.toUpperCase()] = i; });
    var rows = sh.getLastRow() > 1
      ? sh.getRange(2, 1, sh.getLastRow() - 1, lastCol).getValues() : [];
    rows = rows.filter(function (r) {
      return r.some(function (v) { return v !== '' && v !== null && v !== undefined; });
    });

    out.push({ name: name, headers: headers, col: col, rows: rows, sheet: sh });
  });
  return out;
}

/** The first header on a response tab matching any of these patterns. */
function responseColV1_(tab, patterns) {
  for (var i = 0; i < tab.headers.length; i++) {
    var h = tab.headers[i];
    if (!h) continue;
    for (var j = 0; j < patterns.length; j++) {
      if (patterns[j].test(h)) return i;
    }
  }
  return -1;
}

/** What has arrived and never been turned into anything. Read only. */
function unprocessedResponses() {
  requireOwnerRunV1_('unprocessedResponses');
  var report = waitingFormResponsesV1_();
  var lines = ['UNPROCESSED FORM RESPONSES  (read only, nothing was written)', '',
    'In : ' + safeTargetNameV1_(), ''];

  if (!report.tabs.length) {
    lines.push('No form-response tabs are in this spreadsheet.');
    lines.push('Every form either writes somewhere else or has no responses yet.');
    return noteV1_(lines.join('\n'));
  }

  report.tabs.forEach(function (t) {
    lines.push('=======================================================');
    lines.push(t.name + (t.kind === 'skills' ? '  (skills log)' :
      t.kind === 'handover' ? '  (Trainee Handover Card: not counted below)' : ''));
    lines.push('  ' + t.total + ' response' + (t.total === 1 ? '' : 's') +
               ', ' + t.questions + ' questions');
    lines.push('=======================================================');
    if (!t.total) { lines.push('  nothing in it'); lines.push(''); return; }
    (t.responses || []).forEach(function (r) {
      lines.push('  ' + waitingTagV1_(r) +
        (r.when || 'no date') + '   ' +
        (r.trainee || '(no trainee named)') +
        (r.by ? '   by ' + r.by : '') +
        (r.email ? '   ' + r.email : '') +
        (r.handover && !r.copyOf ? (r.logged ? '   (its HANDOVER CARD row is on 93 ACCESS LOG)'
                                             : '   (no HANDOVER CARD row on 93 ACCESS LOG near its time)') : '') +
        (r.copyOf ? '   (same response as ' + r.copyOf + '; counted once)' : ''));
    });
    lines.push('');
  });

  // Phase 3b PR2: these add up to the tags above, one response once.
  var c = report.counts;
  lines.push('=======================================================');
  lines.push(report.rows + ' row(s) on file: ' + report.total + ' response(s)' +
             (report.copies ? ', ' + report.copies + ' row(s) being a copy of a response on another tab' +
              ' (counted once)' : '') + '.');
  lines.push('  ' + c.inLog + ' in the log, ' + c.evidence + ' with evidence, ' + c.cleared +
             ' cleared from the desk.');
  lines.push('  ' + report.waiting + ' waiting: ' + c.nothing + ' with nothing matching them in ' +
             PORTAL.TAB.EVIDENCE + ', ' + c.dayHint + ' with only a day hint.');
  var hoLine = handoverLineV1_(report.handover);
  if (hoLine) lines.push('Not counted above: ' + hoLine);
  lines.push('');
  lines.push('These are NOT lost. They are in this spreadsheet, in the tabs above,');
  lines.push('exactly as they were submitted. What has not happened is the step');
  lines.push('that turns a response into a row in the evidence log, which is the');
  lines.push('tracker\'s own ingestion job and not something this portal does.');
  lines.push('');
  lines.push('"in the log" means the same source response id is on the evidence log.');
  lines.push('"evidence" (skills responses) is the tracker\'s own join (reconciliation');
  lines.push('preview item 7): a Skills Quick Log row for the same trainee and FTO,');
  lines.push('written from 2 minutes before to 60 minutes after the response, or on its');
  lines.push('shift day. One response is one submit time on any skills tab.');
  lines.push('"cleared" means the Training Division cleared it from the desk.');
  lines.push('"day hint" means the same trainee has evidence that day — a strong hint,');
  lines.push('not a proof that this specific response was ingested. It is still waiting.');
  lines.push('"WAITING" means none of these. Clear from Field Training Home, or Sync matrix');
  lines.push('from evidence when skills are logged but the matrix is stuck.');
  return noteV1_(lines.join('\n'));
}

/**
 * Structured waiting list for Field Training Division.
 * Read only. Same matching rules as unprocessedResponses().
 *
 * Phase 3b PR2. A skills response is matched to its evidence the way the
 * tracker matches it (skillsEvidenceJoinV1_), so this counts what the
 * tracker's reconciliation preview item 7 counts. It used to match only by a
 * response-ID column that no Form Responses tab has, so on the live book
 * every response was "waiting" (57 of 57), and a response copied onto two
 * tabs counted twice. Now one response is one submit time, counted once, and
 * every row says why it is or is not waiting:
 *   inLog     its response id is on 19 SKILL EVIDENCE LOG;
 *   evidence  (skills) the tracker's join finds its evidence;
 *   cleared   (deskCleared) the Division cleared it from the desk;
 *   dayHint   still waiting, but the trainee has evidence that day;
 *   waiting   none of those (true on the one row a response is counted on);
 *   copyOf    'tab row N' when this row is a copy of a response listed there.
 * total counts responses, rows counts rows; counts{} adds up to total.
 *
 * JI6 (review PR2-HANDOVER). A Trainee Handover Card tab
 * (handoverResponseTabV1_) is left out of all of those: its answers never go
 * to the evidence log (the card is e-mailed and its record is a HANDOVER
 * CARD row on 93 ACCESS LOG), so nothing above could ever mark one
 * processed. Its responses are listed on their tab (kind 'handover', never
 * waiting) and counted in handover{}: responses (one submit time once, on
 * any handover tab), rows, logged (paired with a 93 HANDOVER CARD row by the
 * tracker's rule, handoverPairsV1_), unlogged, accessLog (93 could be read),
 * tabs (those with rows).
 */
function waitingFormResponsesV1_() {
  var tabs = formResponseTabsV1_();
  var knownDate = Object.create(null), knownId = Object.create(null);   // no prototype (P11): a response id such as 'toString' is an ordinary key
  var ev = readTabV1_(PORTAL.TAB.EVIDENCE);
  if (ev.ok) {
    ev.rows.forEach(function (r) {
      var who = String(r[ev.col['TRAINEE']] || '').trim();
      var when = evidenceEventDateV1_(ev, r);
      if (normNameV1_(who) && when) knownDate[normNameV1_(who) + '|' + when.toDateString()] = true;
      var sid = '';
      if (ev.col['SOURCE RESPONSE ID'] !== undefined) {
        sid = String(r[ev.col['SOURCE RESPONSE ID']] || '').trim();
      }
      if (sid) knownId[sid] = true;
    });
  }
  var join = skillsEvidenceJoinV1_(tabs, ev, knownId);

  var outTabs = [], rowsTotal = 0;
  var counts = { inLog: 0, evidence: 0, cleared: 0, dayHint: 0, nothing: 0 };
  var waiting = 0, skillsWaiting = 0, responsesTotal = 0;
  var reviewed = reviewedFormKeysV1_();
  var handover = { responses: 0, rows: 0, logged: 0, unlogged: 0, accessLog: false, tabs: [] };
  var hoFirst = Object.create(null), hoCounted = [];   // no prototype (P11)
  tabs.forEach(function (t) {
    var iWho  = responseColV1_(t, [/^trainee/i]);
    var iFto  = responseColV1_(t, [/^(fto|your name)/i]);
    var iWhen = responseColV1_(t, [/shift date|^date/i]);
    var iMail = responseColV1_(t, [/^email address/i]);
    var iTs   = responseColV1_(t, [/^timestamp/i]);
    var responses = [];
    if (handoverResponseTabV1_(t)) {
      // JI6: listed, never counted as intake. One response is one submit time
      // (to the second) on any handover tab; a copy on a later tab says so.
      t.rows.forEach(function (r, i) {
        handover.rows++;
        var sheetRow = i + 2;
        var ts = (iTs >= 0 && r[iTs] !== '' && r[iTs] != null) ? asDateV1_(r[iTs]) : null;
        var key = ts ? 'T' + Math.floor(ts.getTime() / 1000) : 'R' + t.name + '|' + sheetRow;
        var first = hoFirst[key] || '';
        if (!first) hoFirst[key] = t.name + ' row ' + sheetRow;
        var x = {
          tab: t.name, row: sheetRow,
          trainee: iWho >= 0 ? String(r[iWho] || '').trim() : '',
          by: iFto >= 0 ? String(r[iFto] || '').trim() : '',
          email: iMail >= 0 ? String(r[iMail] || '').trim() : '',
          when: ts ? ts.toDateString() : '', stamp: ts ? ts.toDateString() : '',
          inLog: false, evidence: false, dayHint: false, deskCleared: false, waiting: false,
          copyOf: first, kind: 'handover', handover: true, logged: false, responseId: ''
        };
        responses.push(x);
        if (!first) { handover.responses++; hoCounted.push({ rec: x, at: ts ? ts.getTime() : null }); }
      });
      if (t.rows.length) handover.tabs.push(t.name);
      outTabs.push({ name: t.name, kind: 'handover', total: t.rows.length,
                     questions: t.headers.filter(String).length, waiting: 0, responses: responses });
      return;
    }
    var kind = skillsResponseTabV1_(t) ? 'skills' : 'other';
    t.rows.forEach(function (r, i) {
      rowsTotal++;
      var who = iWho >= 0 ? String(r[iWho] || '').trim() : '';
      var when = iWhen >= 0 ? asDateV1_(r[iWhen]) : null;
      if (!when && iTs >= 0) when = asDateV1_(r[iTs]);
      var by = iFto >= 0 ? String(r[iFto] || '').trim() : '';
      var email = iMail >= 0 ? String(r[iMail] || '').trim() : '';
      var sheetRow = i + 2; // header on row 1
      var responseId = formResponseIdGuessV1_(t, r);
      // One response: a skills row joins the others of its submit time; any
      // other row is a response of its own.
      var rec = join.byRow[t.name + '|' + sheetRow] || null;
      var rowsOf = rec ? rec.rows : [t.name + '|' + sheetRow];
      var counted = rowsOf[0] === t.name + '|' + sheetRow;
      // Response-id match is authoritative. Same-day trainee match is only a
      // hint — one skill logged that day must not hide every other form.
      var inLog = rec ? rec.how === 'id' : !!(responseId && knownId[responseId]);
      var evidence = !!(rec && rec.how === 'name');
      var deskCleared = rowsOf.some(function (k) { return !!reviewed[k]; });
      var dayHint = !inLog && !evidence && !deskCleared &&
        !!(who && when && knownDate[normNameV1_(who) + '|' + when.toDateString()]);
      var isWaiting = counted && !inLog && !evidence && !deskCleared;
      if (counted) {
        responsesTotal++;
        if (inLog) counts.inLog++;
        else if (evidence) counts.evidence++;
        else if (deskCleared) counts.cleared++;
        else if (dayHint) counts.dayHint++;
        else counts.nothing++;
      }
      if (isWaiting) {
        waiting++;
        if (kind === 'skills') skillsWaiting++;
      }
      responses.push({
        tab: t.name,
        row: sheetRow,
        trainee: who,
        by: by,
        email: email,
        when: when ? when.toDateString() : '',
        stamp: iTs >= 0 && asDateV1_(r[iTs]) ? asDateV1_(r[iTs]).toDateString() : '',
        inLog: inLog,
        evidence: evidence,
        dayHint: dayHint,
        deskCleared: deskCleared,
        waiting: isWaiting,
        copyOf: counted ? '' : rowsOf[0].replace('|', ' row '),
        kind: kind,
        responseId: responseId || (rec && rec.rid) || ''
      });
    });
    outTabs.push({
      name: t.name,
      kind: kind,
      total: t.rows.length,
      questions: t.headers.filter(String).length,
      waiting: responses.filter(function (x) { return x.waiting; }).length,
      responses: responses
    });
  });

  // JI6: each handover response with a HANDOVER CARD row on 93 ACCESS LOG,
  // paired as the tracker pairs them (B-16).
  if (hoCounted.length) {
    var acc = handoverAccessTimesV1_();
    handover.accessLog = acc.ok;
    var paired = handoverPairsV1_(hoCounted.map(function (h) { return h.at; }), acc.times);
    hoCounted.forEach(function (h, i) { if (paired[i]) { h.rec.logged = true; handover.logged++; } });
  }
  handover.unlogged = handover.responses - handover.logged;

  var waitingList = [];
  outTabs.forEach(function (t) {
    t.responses.forEach(function (r) {
      if (r.waiting) waitingList.push(r);
    });
  });
  // Newest first when we have a date string we can sort loosely
  waitingList.sort(function (a, b) {
    return String(b.when || b.stamp || '').localeCompare(String(a.when || a.stamp || ''));
  });

  return {
    tabs: outTabs,
    total: responsesTotal,
    rows: rowsTotal,
    copies: rowsTotal - responsesTotal,
    waiting: waiting,
    skillsWaiting: skillsWaiting,
    counts: counts,
    handover: handover,
    waitingList: waitingList.slice(0, 40)
  };
}

/** The tag unprocessedResponses() prints for one row of waitingFormResponsesV1_. */
function waitingTagV1_(r) {
  if (r.handover) return 'handover   ';
  return r.inLog ? 'in the log ' : r.evidence ? 'evidence   ' : r.deskCleared ? 'cleared    ' :
    r.dayHint ? 'day hint   ' : 'WAITING    ';
}

/** JI6 (review PR2-HANDOVER). The Trainee Handover Card's response tab, by
 *  header: a tab the tracker's router gives no class (responseTabClassV1_
 *  '') that asks 'Trainee you are covering' and 'Reason', compared trimmed,
 *  upper case, inner whitespace collapsed. Production's (Form Responses 31,
 *  and 21 with no rows) reads Timestamp, Email Address, Your name, Trainee
 *  you are covering, Reason. The tracker knows the form by its title
 *  (FORM_TITLES.HANDOVER); the card is e-mailed and its record is a
 *  HANDOVER CARD row on 93 ACCESS LOG, never the evidence log. */
var PORTAL_ACCESS_LOG_TAB_V1 = '93 ACCESS LOG';
var PORTAL_HANDOVER_KIND_V1 = 'HANDOVER CARD';
function handoverResponseTabV1_(tab) {
  var hs = (tab && tab.headers) || [];
  if (responseTabClassV1_(hs) !== '') return false;
  var up = hs.map(function (h) { return String(h == null ? '' : h).trim().replace(/\s+/g, ' ').toUpperCase(); });
  return up.indexOf('TRAINEE YOU ARE COVERING') >= 0 && up.indexOf('REASON') >= 0;
}

/** JI6. The TIMESTAMPs (ms) of the HANDOVER CARD rows on 93 ACCESS LOG, read
 *  as the tracker reads them (handoverAccessTimesV20_8_: header row 4, KIND
 *  trimmed). ok is false when the tab, or its TIMESTAMP or KIND column, is
 *  not there. */
function handoverAccessTimesV1_() {
  var t = readTabV1_(PORTAL_ACCESS_LOG_TAB_V1);
  if (!t.ok || t.col['TIMESTAMP'] === undefined || t.col['KIND'] === undefined) return { ok: false, times: [] };
  var out = [];
  t.rows.forEach(function (r) {
    if (String(r[t.col['KIND']] == null ? '' : r[t.col['KIND']]).trim() !== PORTAL_HANDOVER_KIND_V1) return;
    var v = r[t.col['TIMESTAMP']];
    var d = (v === '' || v == null) ? null : asDateV1_(v);
    if (d) out.push(d.getTime());
  });
  return { ok: true, times: out };
}

/** JI6. The tracker's pairing of handover responses with 93 ACCESS LOG
 *  HANDOVER CARD rows (handoverPairsV20_8_, B-16): a row is a candidate for
 *  a response when it was written from 1 minute before to 15 minutes after
 *  the response's Timestamp (the handler writes it in the same execution);
 *  the closest pairs are taken first, and each response and each row is used
 *  at most once, so one row never vouches for two responses. `stamps` are ms
 *  (null: no Timestamp, never paired). Returns { index: true }. */
function handoverPairsV1_(stamps, times) {
  var cands = [];
  (stamps || []).forEach(function (a, i) {
    if (typeof a !== 'number' || isNaN(a)) return;
    (times || []).forEach(function (x, j) {
      if (x >= a - 60000 && x <= a + 15 * 60000) cands.push({ i: i, j: j, d: Math.abs(x - a) });
    });
  });
  cands.sort(function (p, q) { return p.d - q.d || p.i - q.i || p.j - q.j; });
  var usedR = Object.create(null), usedT = Object.create(null), matched = Object.create(null);
  cands.forEach(function (c) {
    if (usedR[c.i] || usedT[c.j]) return;
    usedR[c.i] = true; usedT[c.j] = true; matched[c.i] = true;
  });
  return matched;
}

/** JI6. The informational line for handover{} of waitingFormResponsesV1_
 *  ('' when there is no handover response). Counts and tab names only. */
function handoverLineV1_(h) {
  if (!h || !h.responses) return '';
  var n = h.responses;
  return n + ' Trainee Handover Card response' + (n === 1 ? '' : 's') + ' on ' + h.tabs.join(', ') +
    '. The card is e-mailed and its record is a ' + PORTAL_HANDOVER_KIND_V1 + ' row on ' +
    PORTAL_ACCESS_LOG_TAB_V1 + ', not the evidence log, so ' + (n === 1 ? 'it is' : 'they are') +
    ' not waiting. ' + (h.accessLog
      ? h.logged + ' of ' + n + ' found there (written from 1 minute before to 15 minutes after the response, ' +
        'as the tracker pairs them)' + (h.unlogged ? '; ' + h.unlogged + ' not: check ' + PORTAL_ACCESS_LOG_TAB_V1 +
        ', the card may not have been sent' : '') + '.'
      : PORTAL_ACCESS_LOG_TAB_V1 + ' cannot be read here, so none was looked up.');
}

/** Phase 3b PR2. The tracker's join of Skills Quick Log responses to their
 *  evidence (skillsEvidenceGapsV20_8_, behind reconciliation preview item 7),
 *  on the skills response tabs among `tabs`:
 *   - one response is one submit time (to the second) on any skills tab: a
 *     form moved to a new tab copies its old responses there, so the same
 *     response can sit on two tabs; its rows are taken together, in tab order;
 *   - its trainee, FTO and shift date are the first non-blank "Trainee",
 *     "FTO name" and "Shift date" column of any form version (Trainee 2 ...);
 *   - when the tab's form can be opened, its response id joins it to
 *     evidence by SOURCE RESPONSE ID, which is exact (how 'id'). A Response
 *     ID column on the tab, the old rule, still counts;
 *   - otherwise it has evidence when a 19 row from a Skills Quick Log form
 *     (the tab's own form when its title can be read) names the same trainee
 *     and FTO (normalised) and was written from 2 minutes before to 60
 *     minutes after the response, or holds the same shift day (how 'name').
 *  Returns { byRow: 'tab|row' -> { rows, how, rid } }. Reads; writes nothing. */
var PORTAL_SKILLS_FORM_TITLE_V1 = 'SCEMS Skills Quick Log';
function skillsEvidenceJoinV1_(tabs, ev, knownId) {
  var evRows = [];
  if (ev && ev.ok) {
    var at = function (r, h) { return ev.col[h] !== undefined ? r[ev.col[h]] : ''; };
    ev.rows.forEach(function (r) {
      var src = String(at(r, 'SOURCE FORM') || '').trim();
      if (src.indexOf(PORTAL_SKILLS_FORM_TITLE_V1) !== 0) return;
      var ts = asDateV1_(at(r, 'TIMESTAMP'));
      evRows.push({ who: normNameV1_(at(r, 'TRAINEE')), fto: normNameV1_(at(r, 'FTO')), src: src,
        ts: ts ? ts.getTime() : 0, day: shiftDayKeyV1_(at(r, 'SHIFT DATE')) });
    });
  }
  var byKey = Object.create(null), byRow = Object.create(null), order = [];   // no prototype (P11)
  var links = Object.create(null);
  tabs.forEach(function (t) {
    if (!skillsResponseTabV1_(t)) return;
    var cols = function (re) { var o = []; t.headers.forEach(function (h, i) { if (re.test(h)) o.push(i); }); return o; };
    var cT = cols(/^Trainee( \d+)?$/), cF = cols(/^FTO name( \d+)?$/), cS = cols(/^Shift date( \d+)?$/);
    var first = function (r, list) {
      for (var i = 0; i < list.length; i++) if (String(r[list[i]] == null ? '' : r[list[i]]).trim() !== '') return r[list[i]];
      return '';
    };
    var link = skillsTabFormLinkV1_(t, links);
    t.rows.forEach(function (r, i) {
      var when = asDateV1_(r[0]);
      if (!when) return;
      var key = String(Math.floor(when.getTime() / 1000));
      var rec = byKey[key];
      if (!rec) {
        rec = byKey[key] = { ms: when.getTime(), who: '', fto: '', day: '', titles: Object.create(null),
                             rid: '', rows: [], how: '' };
        order.push(key);
      }
      rec.rows.push(t.name + '|' + (i + 2));
      byRow[t.name + '|' + (i + 2)] = rec;
      if (!rec.rid && link.ridBySec[key]) rec.rid = link.ridBySec[key];
      if (!rec.rid) rec.rid = formResponseIdGuessV1_(t, r);
      if (!rec.who) rec.who = normNameV1_(first(r, cT));
      if (!rec.fto) rec.fto = normNameV1_(first(r, cF));
      if (!rec.day) rec.day = shiftDayKeyV1_(first(r, cS));
      if (link.title) rec.titles[link.title] = true;
    });
  });
  order.forEach(function (key) {
    var rec = byKey[key];
    if (rec.rid && knownId[rec.rid]) { rec.how = 'id'; return; }
    var titled = Object.keys(rec.titles).length > 0;
    var hit = evRows.some(function (e) {
      // a trainee or FTO name that cleans to '' matches nothing, not a blank name
      if (!rec.who || !rec.fto || e.who !== rec.who || e.fto !== rec.fto) return false;
      if (titled && !rec.titles[e.src]) return false;
      return (e.ts && e.ts >= rec.ms - 120000 && e.ts <= rec.ms + 3600000) || (rec.day && e.day === rec.day);
    });
    rec.how = hit ? 'name' : '';
  });
  return { byRow: byRow };
}

/** The form a skills response tab is linked to, as the tracker reads it
 *  (formForDestinationSheetV20_1_): its title and its responses' ids by
 *  submit second. Nothing when the link cannot be read; each form is opened
 *  once per call (memo by address). */
function skillsTabFormLinkV1_(t, memo) {
  var none = { title: '', ridBySec: Object.create(null) };
  var url = '';
  try { url = (t.sheet && t.sheet.getFormUrl) ? String(t.sheet.getFormUrl() || '') : ''; } catch (e) { url = ''; }
  if (!url) return none;
  if (memo[url]) return memo[url];
  var out = { title: '', ridBySec: Object.create(null) };   // no prototype (P11)
  try {
    var f = FormApp.openByUrl(url);
    out.title = String(f.getTitle() || '').trim();
    try {
      f.getResponses().forEach(function (fr) {
        out.ridBySec[String(Math.floor(fr.getTimestamp().getTime() / 1000))] = String(fr.getId());
      });
    } catch (eR) {}
  } catch (eF) { out = none; }
  memo[url] = out;
  return out;
}

/** The shift day a cell means, as the tracker keys it (shiftDayKeyV20_8_): a
 *  value at UTC midnight that is not local midnight was stored by the
 *  pre-v20.8 parse and is read on its UTC day. */
function shiftDayKeyV1_(v) {
  var d = asDateV1_(v);
  if (!d) return '';
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && (d.getHours() !== 0 || d.getMinutes() !== 0)) {
    d = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }
  return dayKeyV1_(d);
}

/** Keys Division has already reviewed so Waiting on you stops nagging. */
function reviewedFormKeysV1_() {
  var out = {};
  var t = readTabV1_('PORTAL FORM REVIEWS');
  if (!t.ok) return out;
  t.rows.forEach(function (r) {
    var tab = String(r[t.col['TAB']] || '').trim();
    var row = String(r[t.col['ROW']] || '').trim();
    if (!tab || !row) return;
    out[tab + '|' + row] = true;
  });
  return out;
}

function ensureFormReviewsLogV1_() {
  try {
    var book = targetBookV1_();
    if (book.getSheetByName('PORTAL FORM REVIEWS')) return true;
    var sh = book.insertSheet('PORTAL FORM REVIEWS');
    sh.getRange(1, 1).setValue(
      'Form responses Division reviewed from Field Training. Raw tabs stay.')
      .setFontWeight('bold');
    sh.getRange(PORTAL.HEADER_ROW, 1, 1, 7).setValues([[
      'WHEN', 'TAB', 'ROW', 'TRAINEE', 'BY', 'REASON', 'VERSION'
    ]]).setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
    sh.setFrozenRows(PORTAL.HEADER_ROW);
    forgetTabsV1_();
    return true;
  } catch (e) { return false; }
}

/**
 * Clear a waiting form response from the Division desk without ingesting it.
 * The Form Responses tab is untouched. Tracker ingest remains separate.
 */
function reviewFormResponseV1(tabName, sheetRow, reason) {
  // Phase 3b I4: under the portal lock, so the "already cleared?" check and
  // the append are one step (a second tab cannot write a second review row).
  return withPortalWriteLockV1_(function () {
    return reviewFormResponseUnlockedV1_(tabName, sheetRow, reason);
  });
}

function reviewFormResponseUnlockedV1_(tabName, sheetRow, reason) {
  requireWritableV1_('review a form response');
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may clear a waiting form response from the desk.');
  }
  var tab = String(tabName || '').trim();
  var row = String(sheetRow == null ? '' : sheetRow).trim();
  var why = String(reason || '').trim();
  if (!tab || !row || row === '0') throw new Error('Missing response identity.');
  if (why.length < 8) {
    throw new Error('Type why you are clearing this from the desk. It goes on the record.');
  }
  if (reviewedFormKeysV1_()[tab + '|' + row]) {
    return { ok: true, message: 'Already cleared from the desk.' };
  }
  // Confirm the row still exists
  formResponseDetailV1_(tab, Number(row));

  if (!ensureFormReviewsLogV1_()) {
    throw new Error('Could not open or create PORTAL FORM REVIEWS. Nothing was written.');
  }
  var t = readTabV1_('PORTAL FORM REVIEWS');
  if (!t.ok) throw new Error('No form-reviews log.');
  var detail = formResponseDetailV1_(tab, Number(row));
  var line = t.headers.map(function (h) {
    var H = String(h || '').trim().toUpperCase();
    if (H === 'WHEN') return new Date();
    if (H === 'TAB') return tab;
    if (H === 'ROW') return row;
    if (H === 'TRAINEE') return detail.trainee || '';
    if (H === 'BY') return viewer.email;
    if (H === 'REASON') return clean_(why);
    if (H === 'VERSION') return PORTAL.VERSION;
    return '';
  });
  t.sheet.appendRow(line);
  forgetTabsV1_();
  auditRequiredV1_('FORM RESPONSE REVIEWED', viewer.email, tab + ' | row ' + row + ' | ' + why.slice(0, 100),
    'The review of ' + tab + ' row ' + row + ' was recorded.');
  return { ok: true, message: 'Cleared from Waiting on you. The form-response tab is unchanged.' };
}

/** Phase 3b I8. The Training Decision Record's response tab, by header, as
 *  the tracker reads it. Its live header is Timestamp, Filed by, Your role,
 *  Trainee, Item type, Decision, Rationale, Effective date; with email
 *  collection on, Email Address sits at B and Filed by at C.
 *  PR6 (review ID-2): it used to be any tab with a "Filed by" header,
 *  tested before anything else, so a skills tab carrying that question
 *  vanished from every waiting count. It is now the tracker's own answer. */
function decisionResponseTabV1_(tab) {
  return responseTabClassV1_(tab.headers) === 'decision';
}

/** PR6 (review ID-2). What the tracker calls a form-response tab, in the
 *  tracker's order (classifySheetEventV20_1_):
 *    'skill-combined'  skills-shaped (skillsResponseHeadersV20_8_): an
 *                      'Attestation' column and a skills question;
 *    'eval' / 'reflect' / 'urgent'  column B is 'FTO name' / 'Trainee' /
 *                      starts 'Have you called';
 *    'decision'        (tracker TR12) 'Filed by' at column B, or at C when B
 *                      is 'Email Address'; these two compared trimmed,
 *                      upper-cased, inner whitespace collapsed, as the
 *                      tracker's decision reader compares them;
 *    ''                anything else.
 *  The other headers are compared trimmed, as the tracker compares them.
 *  test/fixtures/response-tab-classes.json holds the header rows and classes
 *  both sides are tested against. */
var PORTAL_LAB_GRID_TITLE_V1 = 'Classroom or skills lab';   // tracker LAB_GRID_TITLE_V20
var PORTAL_REPS_SUFFIX_V1 = ' : repetitions';              // tracker REPS_SUFFIX_V20
function responseTabClassV1_(headers) {
  var hs = (headers || []).map(function (h) { return String(h == null ? '' : h).trim(); });
  var up = function (h) { return String(h == null ? '' : h).trim().replace(/\s+/g, ' ').toUpperCase(); };
  var h2 = hs[1] || '';
  if (skillsResponseHeadersV1_(hs)) return 'skill-combined';
  if (h2 === 'FTO name') return 'eval';
  if (h2 === 'Trainee') return 'reflect';
  if (h2.indexOf('Have you called') === 0) return 'urgent';
  if (up(hs[1]) === 'FILED BY' || (up(hs[1]) === 'EMAIL ADDRESS' && up(hs[2]) === 'FILED BY')) return 'decision';
  return '';
}

/** The tracker's skillsResponseHeadersV20_8_: every version of the Skills
 *  Quick Log ends with 'Attestation', and carries a skills question (the v19
 *  'Skill' column, a 'Category [Skill]' grid column, a '... : repetitions'
 *  answer or the unsafe-outcome question). */
function skillsResponseHeadersV1_(headers) {
  var hs = (headers || []).map(function (h) { return String(h == null ? '' : h).trim(); });
  if (hs.indexOf('Attestation') < 0) return false;
  return hs.some(function (h) {
    return h === 'Skill' || h === 'Any skill above unsuccessful or unsafe' ||
      h.indexOf(PORTAL_LAB_GRID_TITLE_V1 + ' [') === 0 ||
      (h.length > PORTAL_REPS_SUFFIX_V1.length && h.slice(-PORTAL_REPS_SUFFIX_V1.length) === PORTAL_REPS_SUFFIX_V1) ||
      /^[^\[\]]+ \[[^\[\]]+\]$/.test(h);
  });
}

/** Skills-grid response tabs tend to carry many skill/stage columns. A tab
 *  the tracker reads as a skills log (Attestation plus a skills question,
 *  PR6 / review ID-2) is one too, whatever else it asks. */
function skillsResponseTabV1_(tab) {
  if (skillsResponseHeadersV1_(tab.headers)) return true;
  var n = 0;
  (tab.headers || []).forEach(function (h) {
    if (/skill|stage|independent|assisted|successful|unsuccessful|rep\b|grid/i.test(h)) n++;
  });
  if (n >= 3) return true;
  if (/skill/i.test(tab.name || '')) return true;
  return false;
}

function formResponseIdGuessV1_(tab, row) {
  var i = responseColV1_(tab, [/response\s*id|source\s*response/i]);
  if (i < 0) return '';
  return String(row[i] || '').trim();
}

/**
 * One raw form response for Division to read in Field Training.
 * Read only. Does not ingest.
 */
function formResponseDetailV1(tabName, sheetRow) {
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may open raw form responses here.');
  }
  return formResponseDetailV1_(tabName, sheetRow);
}

function formResponseDetailV1_(tabName, sheetRow) {
  var name = String(tabName || '').trim();
  var rowNum = Number(sheetRow);
  if (!name || !(rowNum >= 2)) throw new Error('Missing response identity. Reload and try again.');

  var hit = null;
  formResponseTabsV1_().forEach(function (t) {
    if (!hit && t.name === name) hit = t;
  });
  if (!hit) throw new Error('No form-response tab named "' + name + '".');

  var idx = rowNum - 2;
  if (idx < 0 || idx >= hit.rows.length) {
    throw new Error('That response is gone from the tab. Reload.');
  }
  var r = hit.rows[idx];
  var iWho  = responseColV1_(hit, [/^trainee/i]);
  var iFto  = responseColV1_(hit, [/^(fto|your name)/i]);
  var iWhen = responseColV1_(hit, [/shift date|^date/i]);
  var iMail = responseColV1_(hit, [/^email address/i]);
  var iTs   = responseColV1_(hit, [/^timestamp/i]);
  var fields = [];
  hit.headers.forEach(function (h, ci) {
    if (!h) return;
    if (ci === iWho || ci === iFto || ci === iWhen || ci === iMail || ci === iTs) return;
    var v = r[ci];
    if (v === '' || v === null || v === undefined) return;
    fields.push({ label: labelForV1_(h), value: displayValueV1_(v) });
  });

  var when = iWhen >= 0 ? asDateV1_(r[iWhen]) : null;
  if (!when && iTs >= 0) when = asDateV1_(r[iTs]);
  var trainee = iWho >= 0 ? String(r[iWho] || '').trim() : '';
  var responseId = formResponseIdGuessV1_(hit, r);
  var inLog = false;
  var dayHint = false;
  var ev = readTabV1_(PORTAL.TAB.EVIDENCE);
  if (ev.ok) {
    if (responseId && ev.col['SOURCE RESPONSE ID'] !== undefined) {
      inLog = ev.rows.some(function (er) {
        return String(er[ev.col['SOURCE RESPONSE ID']] || '').trim() === responseId;
      });
    }
    if (trainee && when) {
      var day = when.toDateString();
      dayHint = ev.rows.some(function (er) {
        var d = evidenceEventDateV1_(ev, er);
        return sameNameV1_(er[ev.col['TRAINEE']], trainee) &&
          d && d.toDateString() === day;
      });
    }
  }

  return {
    tab: name,
    row: rowNum,
    kind: skillsResponseTabV1_(hit) ? 'skills' : 'other',
    trainee: trainee,
    by: iFto >= 0 ? String(r[iFto] || '').trim() : '',
    email: iMail >= 0 ? String(r[iMail] || '').trim() : '',
    when: when ? when.toDateString() : '',
    stamp: iTs >= 0 && asDateV1_(r[iTs]) ? asDateV1_(r[iTs]).toDateString() : '',
    inLog: inLog,
    dayHint: dayHint,
    deskCleared: !!reviewedFormKeysV1_()[name + '|' + rowNum],
    fields: fields.slice(0, 40),
    note: 'Read only. Ingest into ' + PORTAL.TAB.EVIDENCE +
      ' still runs in the tracker (catchUpUnprocessed / form trigger). ' +
      'If skills are on the log but the matrix is stuck, use Sync matrix from evidence on Home.'
  };
}

var PORTAL_DIRECTORY_PROPERTY = 'PORTAL_DIRECTORY_EMAILS';

/** The directory, however it was pasted in.
 *
 *  A bare list of addresses is one line each. A staff list is a line with a
 *  name on it as well - "Robins, Ada, C, ada.robins248@example.org" or
 *  "Ada Robins <ada.robins248@example.org>" or a tab-separated row out of a
 *  report. Anything on the line that is not the address is taken as the name.
 *
 *  A name is worth far more than an address on its own: matching Ada Robins
 *  to that row is a fact, and matching ada.robins248@ to it by its shape is
 *  a guess that happens to be right. */
function directoryEntriesV1_() {
  var raw = String(PropertiesService.getScriptProperties()
    .getProperty(PORTAL_DIRECTORY_PROPERTY) || '');

  // Names first, by the same word walk the roster list uses - the property
  // editor is one line and eats the line breaks out of a pasted block.
  var seen = {}, out = [];
  nameEmailPairsV1_(raw).forEach(function (e) {
    if (seen[e.email]) return;
    seen[e.email] = true;
    out.push({ email: e.email, name: e.name });
  });

  // then any address that had no name in front of it
  var all = raw.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g) || [];
  all.forEach(function (a) {
    var email = a.toLowerCase().replace(/[.,;]+$/, '');
    if (seen[email]) return;
    seen[email] = true;
    out.push({ email: email, name: '' });
  });
  return out;
}

/** Just the addresses, for the shape matching. */
function directoryEmailsV1_() {
  return directoryEntriesV1_().map(function (e) { return e.email; });
}

/** Does a directory line name this person? Tries the name as written and
 *  reversed, because a staff list is usually surname first. */
function directoryNameMatchV1_(name, entryName) {
  var a = normNameV1_(name);
  var b = normNameV1_(entryName);
  if (!a || !b) return false;
  if (a === b) return true;
  var bp = b.split(' ');
  if (bp.length >= 2) {
    if (bp.slice(1).join(' ') + ' ' + bp[0] === a) return true;   // "Robins Ada"
    if (bp[bp.length - 1] + ' ' + bp.slice(0, -1).join(' ') === a) return true;
  }
  return false;
}

/** How much an address LOOKS like it belongs to a name, and why.
 *
 *  This is shape, not evidence. jhale@ looks like Juniper Hale and probably is,
 *  but it looks exactly as much like Jane Hale. The score exists so the report
 *  can separate what it is confident about from what it is guessing at, and
 *  the "why" exists so a person can judge it rather than trust it. */
function nameShapeScoreV1_(name, address) {
  var local = String(address).split('@')[0].toLowerCase().replace(/[^a-z]/g, '');
  var p = String(name).toLowerCase().split(/\s+/)
    .map(function (x) { return x.replace(/[^a-z]/g, ''); })
    .filter(Boolean);
  if (p.length < 2 || !local) return { score: 0, why: '' };

  var first = p[0], last = p[p.length - 1];
  var fi = first.charAt(0), li = last.charAt(0);

  if (local === first + last || local === last + first) return { score: 100, why: 'the whole name' };
  if (local.indexOf(first + last) >= 0 || local.indexOf(last + first) >= 0) {
    return { score: 92, why: 'the whole name, inside' };
  }
  if (local.indexOf(fi + last) === 0) return { score: 86, why: 'initial and surname' };
  if (local.length > last.length + 1 && local.charAt(0) === fi &&
      local.slice(2, 2 + last.length) === last) {
    return { score: 84, why: 'two initials and surname' };
  }
  if (local.indexOf(first + li) === 0) return { score: 80, why: 'given name and initial' };
  for (var cut = first.length - 1; cut > 2; cut--) {
    if (local.indexOf(first.slice(0, cut) + last) === 0) {
      return { score: 76, why: 'shortened given name and surname' };
    }
  }
  for (var lc = last.length; lc >= 4; lc--) {
    if (local.indexOf(fi + last.slice(0, lc)) === 0 && lc >= 4) {
      return { score: 72, why: 'initial and part of the surname' };
    }
    if (local.indexOf(first.slice(0, 2) + last.slice(0, lc)) === 0 && lc >= 4) {
      return { score: 70, why: 'part of both names' };
    }
  }
  if (local.indexOf(last) === 0 && last.length >= 5) return { score: 62, why: 'surname only' };
  if (local.indexOf(first) === 0 && first.length >= 5) return { score: 56, why: 'given name only' };
  if (local.indexOf(last) > 0 && last.length >= 6) return { score: 54, why: 'surname somewhere inside' };
  return { score: 0, why: '' };
}

/** Addresses for the roster, taken from what people actually submitted.
 *
 *  Every FTO on the roster has no email, so no FTO can sign in. But they have
 *  been submitting forms for months, and a Google Form that collects the
 *  respondent's address has been recording it every time. This pairs the name
 *  they typed with the account they submitted from.
 *
 *  Read only. It suggests; it does not write to the roster. */
function suggestFtoEmails() {
  requireOwnerRunV1_('suggestFtoEmails');
  var pairs = Object.create(null);      // normalised name -> { name, emails{} }; no prototype (P11)
  function note(name, email) {
    var n = normNameV1_(name), e = String(email || '').trim().toLowerCase();
    if (!n || e.indexOf('@') < 1) return;
    if (!pairs[n]) pairs[n] = { name: String(name).trim(), emails: Object.create(null) };
    pairs[n].emails[e] = (pairs[n].emails[e] || 0) + 1;
  }

  // the form-response tabs
  formResponseTabsV1_().forEach(function (t) {
    var iFto = responseColV1_(t, [/^(fto|your name)/i]);
    var iMail = responseColV1_(t, [/^email address/i]);
    if (iFto < 0 || iMail < 0) return;
    t.rows.forEach(function (r) { note(r[iFto], r[iMail]); });
  });

  // and the processed evaluation log, which may carry both as well
  var ev = readTabV1_(PORTAL.TAB.EVAL);
  if (ev.ok) {
    var fi = -1, mi = -1;
    ev.headers.forEach(function (h, i) {
      if (fi < 0 && /^(fto|evaluator|your name)/i.test(h)) fi = i;
      if (mi < 0 && /email/i.test(h)) mi = i;
    });
    if (fi >= 0 && mi >= 0) ev.rows.forEach(function (r) { note(r[fi], r[mi]); });
  }

  // who on the roster is missing one
  var roster = readTabV1_(PORTAL.TAB.ROSTER);
  var missing = [], haveAlready = 0, retiredNames = [];
  rosterPeopleV1_().forEach(function (p) {
    if (!p.active) { retiredNames.push(p.name); return; }
    if (p.email.indexOf('@') > 0) { haveAlready++; return; }
    missing.push(p.name);
  });

  var lines = ['ADDRESSES FOR THE ROSTER  (read only, nothing was written)', '',
    'In : ' + safeTargetNameV1_(), ''];

  if (!roster.ok) {
    lines.push(PORTAL.TAB.ROSTER + ' is not in this spreadsheet.');
    return noteV1_(lines.join('\n'));
  }

  lines.push((haveAlready + missing.length) + ' on the roster, ' + haveAlready +
             ' with an address, ' + missing.length + ' without.');
  if (retiredNames.length) {
    lines.push(retiredNames.length + ' more are marked as no longer here and are not ' +
               'looked for: ' + retiredNames.join(', ') + '.');
  }
  lines.push('');
  if (!missing.length) {
    lines.push('Every one of them can sign in. Nothing to do.');
    return noteV1_(lines.join('\n'));
  }

  lines.push('An FTO with no address on the roster cannot be recognised, and');
  lines.push('opening the portal tells them they are not set up. These are the');
  lines.push('accounts each of them has actually submitted forms from:');
  lines.push('');

  var found = 0, ambiguous = 0, none = [];
  missing.forEach(function (nm) {
    var hit = pairs[normNameV1_(nm)];
    if (!hit) { none.push(nm); return; }
    var addrs = Object.keys(hit.emails).sort(function (a, b) {
      return hit.emails[b] - hit.emails[a]; });
    if (addrs.length === 1) {
      found++;
      lines.push('  ' + nm + '\n      ' + addrs[0] +
                 '   (' + hit.emails[addrs[0]] + ' submission' +
                 (hit.emails[addrs[0]] === 1 ? '' : 's') + ')');
    } else {
      ambiguous++;
      lines.push('  ' + nm + '   MORE THAN ONE ACCOUNT, pick one:');
      addrs.forEach(function (a) {
        lines.push('      ' + a + '   (' + hit.emails[a] + ')');
      });
    }
  });

  if (none.length) {
    lines.push('');
    lines.push('No submission on file for these, so there is nothing to suggest:');
    none.forEach(function (n) { lines.push('  ' + n); });
  }

  // The directory, if one has been pasted in. Shape matching only, kept well
  // apart from the submissions above, because a name that merely LOOKS like an
  // address is not the same kind of fact as an address someone submitted from.
  var dir = directoryEmailsV1_();
  if (dir.length && none.length) {
    lines.push('');
    lines.push('=======================================================');
    lines.push('FROM THE DIRECTORY  (' + dir.length + ' addresses)');
    lines.push('These are matched on what the address LOOKS like. That is a guess,');
    lines.push('and a good-looking guess is still a guess.');
    lines.push('=======================================================');

    var entries = directoryEntriesV1_();
    var named = entries.filter(function (e) { return e.name; }).length;
    if (named) {
      lines.push(named + ' of them have a name on the line, which is worth more');
      lines.push('than any amount of guessing at an address.');
    }

    var tiers = { named: [], sure: [], likely: [], weak: [] };
    none.forEach(function (nm) {
      // a line that NAMES this person settles it, whatever the address looks like
      var byName = entries.filter(function (e) {
        return e.name && directoryNameMatchV1_(nm, e.name); });
      if (byName.length === 1) {
        tiers.named.push({ name: nm, hits: [{ email: byName[0].email,
          why: 'the directory names them', score: 100 }] });
        return;
      }
      if (byName.length > 1) {
        tiers.named.push({ name: nm, hits: byName.map(function (e) {
          return { email: e.email, why: 'MORE THAN ONE line names them', score: 100 }; }) });
        return;
      }
      var hits = [];
      dir.forEach(function (a) {
        var sc = nameShapeScoreV1_(nm, a);
        if (sc.score) hits.push({ score: sc.score, why: sc.why, email: a });
      });
      hits.sort(function (a, b) { return b.score - a.score; });
      if (!hits.length) { tiers.weak.push({ name: nm, hits: [] }); return; }
      var t = hits[0].score >= 92 ? 'sure' : (hits[0].score >= 70 ? 'likely' : 'weak');
      tiers[t].push({ name: nm, hits: hits.slice(0, 3) });
    });

    [['NAMED IN THE DIRECTORY, not guessed at', tiers.named],
     ['MATCHED WITH CONFIDENCE', tiers.sure],
     ['PROBABLE, check each one', tiers.likely],
     ['GUESSWORK, ask the person', tiers.weak]].forEach(function (pair) {
      lines.push('');
      lines.push(pair[0]);
      if (!pair[1].length) { lines.push('  none'); return; }
      pair[1].forEach(function (e) {
        if (!e.hits.length) { lines.push('  ' + e.name + '   nothing in the directory resembles this'); return; }
        lines.push('  ' + e.name);
        e.hits.forEach(function (h, i) {
          lines.push('      ' + (i ? 'or ' : '   ') + h.email + '   (' + h.why + ')');
        });
      });
    });
  } else if (!dir.length) {
    lines.push('');
    lines.push('If you have a staff list, paste it into the script property');
    lines.push(PORTAL_DIRECTORY_PROPERTY + ' and run this again. One line each.');
    lines.push('A line with a NAME as well as an address is worth far more than');
    lines.push('the address alone, because then nothing has to be guessed:');
    lines.push('  Robins, Ada, C, ada.robins248@example.org');
  }

  lines.push('');
  lines.push('=======================================================');
  lines.push(found + ' with one clear address, ' + ambiguous + ' with more than one, ' +
             none.length + ' with none.');
  lines.push('');
  lines.push('Nothing here has been written to the roster. Each of these is a');
  lines.push('guess from a name someone typed into a form, and a name typed twice');
  lines.push('is not proof of identity. Put them in the EMAIL column yourself,');
  lines.push('checking as you go.');
  return noteV1_(lines.join('\n'));
}


/* ======================================================================
 * 96_Roster.gs
 * ====================================================================== */

/**
 * Putting addresses on the roster.
 *
 * An address in the roster's EMAIL column is what lets the portal recognise
 * someone. Put the wrong one there and that person opens another person's
 * trainees. So the care here goes into being RIGHT, not into asking again.
 *
 * There is no confirmation code. This write only ever fills a cell that is
 * empty, matches people by name rather than row order, and can be undone
 * exactly. A handshake on top of that buys nothing and costs a person their
 * evening.
 *
 * So it works by NAME, not by row order. Pasting a column of addresses into a
 * sorted sheet is how they end up one row out, and one row out here means one
 * person seeing another's record with nothing to show anything went wrong.
 *
 * Three rules:
 *
 *   1. It never overwrites. A row that already has an address is skipped and
 *      reported. Changing one is a decision, and a decision is not a batch job.
 *   2. It refuses unless it can find exactly one roster row for a name. No row,
 *      or two rows, and that line is reported and left alone.
 *   3. It re-reads every cell immediately before writing it, so a cell that
 *      stopped being empty since the plan was built is left as it is.
 *
 * undoRosterEmails() blanks precisely the cells it filled, and only if each one
 * still holds what it put there.
 */

var PORTAL_ROSTER_EMAILS_PROPERTY = 'PORTAL_ROSTER_EMAILS';
var PORTAL_ROSTER_LOG = 'PORTAL ROSTER LOG';

/** The name-and-address pairs pasted into the property.
 *
 *  "Dana Whitlock, dana@example.org", one per line - EXCEPT that the Apps
 *  Script property editor is a single-line field and quietly turns a pasted
 *  block into one long line. So this does not depend on line breaks at all.
 *
 *  It walks the whole value word by word. When it reaches an address, the
 *  name is whatever words came since the last one. That reads the same
 *  whether the newlines survived or not, and it is why the name has to come
 *  BEFORE the address on each line. */
function nameEmailPairsV1_(raw) {
  var text = String(raw == null ? '' : raw);
  var isEmail = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
  var words = text.replace(/[,;<>()"'|]+/g, ' ').split(/\s+/).filter(Boolean);

  var out = [], pending = [];
  words.forEach(function (w) {
    var bare = w.replace(/[.,;]+$/, '');
    if (isEmail.test(bare)) {
      // a lone letter between the name and the address is a shift or a
      // column marker, not a middle initial anyone would want kept
      var name = pending.filter(function (x) { return x.length > 1; }).join(' ');
      pending = [];
      if (normNameV1_(name)) out.push({ name: name, email: bare.toLowerCase() });
      return;
    }
    pending.push(w);
  });
  return out;
}

function rosterEmailLinesV1_() {
  return nameEmailPairsV1_(PropertiesService.getScriptProperties()
    .getProperty(PORTAL_ROSTER_EMAILS_PROPERTY));
}

/** What would change on the roster. Reads; writes nothing. */
function rosterEmailPlanV1_() {
  var plan = { set: [], hasOne: [], notFound: [], twoRows: [], twoLines: [],
               retired: [], problem: '', emailCol: '', nameCol: '', activeCol: '' };

  var t = readTabV1_(PORTAL.TAB.ROSTER);
  if (!t.ok) { plan.problem = PORTAL.TAB.ROSTER + ' is not in this spreadsheet.'; return plan; }

  var emailCol = '', nameCol = '';
  ['EMAIL', 'FTO EMAIL', 'WORK EMAIL'].forEach(function (h) {
    if (!emailCol && t.col[h] !== undefined) emailCol = h; });
  ['FTO NAME', 'FTO', 'NAME', 'TRAINING OFFICER'].forEach(function (h) {
    if (!nameCol && t.col[h] !== undefined) nameCol = h; });
  if (!nameCol) { plan.problem = PORTAL.TAB.ROSTER + ' has no name column.'; return plan; }
  if (!emailCol) { plan.problem = PORTAL.TAB.ROSTER + ' has no EMAIL column to write into.'; return plan; }
  var activeCol = '';
  ROSTER_ACTIVE_HEADERS_V1.forEach(function (h) {
    if (!activeCol && t.col[h] !== undefined) activeCol = h; });
  plan.emailCol = emailCol; plan.nameCol = nameCol; plan.activeCol = activeCol;

  var lines = rosterEmailLinesV1_();
  if (!lines.length) {
    plan.problem = 'No name-and-address pairs are in ' + PORTAL_ROSTER_EMAILS_PROPERTY +
      '.\n\nOne per person, the NAME first and then the address:\n' +
      '  Dana Whitlock, dana@example.org\n\n' +
      'Line breaks are welcome but not needed - the property editor drops them\n' +
      'and this reads it either way. The name must come before the address.';
    return plan;
  }

  // two lines naming the same person is a question, not a merge
  var seenName = Object.create(null);   // no prototype (P11): a name such as 'constructor' is an ordinary key
  lines.forEach(function (l) {
    var k = normNameV1_(l.name);
    (seenName[k] = seenName[k] || []).push(l);
  });

  Object.keys(seenName).forEach(function (k) {
    var group = seenName[k];
    var name = group[0].name;

    if (group.length > 1) {
      plan.twoLines.push({ name: name,
        emails: group.map(function (g) { return g.email; }) });
      return;
    }
    var email = group[0].email;

    var matches = [];
    t.rows.forEach(function (r, i) {
      var rn = String(r[t.col[nameCol]] || '').trim();
      if (rn && normNameV1_(rn) === k) {
        matches.push({ row: realRowV1_(t, i), index: i, name: rn,
                       current: String(r[t.col[emailCol]] || '').trim() });
      }
    });

    if (!matches.length) { plan.notFound.push({ name: name, email: email }); return; }
    if (matches.length > 1) {
      plan.twoRows.push({ name: name, email: email,
        rows: matches.map(function (m) { return m.row; }) });
      return;
    }
    var m = matches[0];
    if (!rosterActiveV1_(t.rows[m.index][t.col[activeCol]])) {
      // Writing a sign-in address for somebody who has left is the opposite
      // of what this is for.
      plan.retired.push({ name: m.name, row: m.row, email: email });
      return;
    }
    if (m.row < 0) {
      plan.notFound.push({ name: name, email: email,
        why: 'that row is in another spreadsheet, not this one' });
      return;
    }
    if (m.current) {
      plan.hasOne.push({ name: m.name, row: m.row, current: m.current, offered: email,
                         same: m.current.toLowerCase() === email });
      return;
    }
    plan.set.push({ name: m.name, row: m.row, email: email });
  });

  plan.set.sort(function (a, b) { return a.row - b.row; });
  return plan;
}

/** The before picture, and the code that authorises it. Writes nothing. */
function rosterEmailsBeforeAndAfter() {
  requireOwnerRunV1_('rosterEmailsBeforeAndAfter');
  var p = rosterEmailPlanV1_();
  var lines = ['ROSTER ADDRESSES, BEFORE AND AFTER  (nothing has been written)', '',
    'In : ' + safeTargetNameV1_(),
    'Mode : ' + safeModeV1_(), ''];

  if (p.problem) { lines.push(p.problem); return noteV1_(lines.join('\n')); }

  var t = readTabV1_(PORTAL.TAB.ROSTER);
  var blank = 0;
  t.rows.forEach(function (r) {
    var nm = String(r[t.col[p.nameCol]] || '').trim();
    var em = String(r[t.col[p.emailCol]] || '').trim();
    if (nm && !em) blank++;
  });

  lines.push('BEFORE');
  lines.push('  ' + t.rows.length + ' on the roster, ' + blank + ' with no address');
  lines.push('');
  lines.push('WOULD BE FILLED IN  (' + p.set.length + ')');
  p.set.forEach(function (s) {
    lines.push('  row ' + s.row + '   ' + s.name);
    lines.push('             ' + s.email);
  });

  if (p.hasOne.length) {
    lines.push('');
    lines.push('LEFT ALONE, they already have one  (' + p.hasOne.length + ')');
    p.hasOne.forEach(function (h) {
      lines.push('  ' + h.name + '   ' + h.current +
        (h.same ? '   same as offered' : '   OFFERED ' + h.offered + ' INSTEAD'));
    });
    if (p.hasOne.some(function (h) { return !h.same; })) {
      lines.push('  Nothing is overwritten. Changing an address means changing who');
      lines.push('  can open a record, so do those one at a time, by hand.');
    }
  }
  if (p.notFound.length) {
    lines.push('');
    lines.push('NOT ON THE ROSTER  (' + p.notFound.length + ')');
    p.notFound.forEach(function (n) {
      lines.push('  ' + n.name + '   ' + n.email + (n.why ? '   ' + n.why : ''));
    });
  }
  if (p.retired.length) {
    lines.push('');
    lines.push('NO LONGER HERE, so no address goes in  (' + p.retired.length + ')');
    p.retired.forEach(function (r) {
      lines.push('  ' + r.name + '   row ' + r.row + '   ' + r.email);
    });
    lines.push('  Their ' + (p.activeCol || 'ACTIVE') + ' column says they have left.');
  }
  if (p.twoRows.length) {
    lines.push('');
    lines.push('MORE THAN ONE ROSTER ROW WITH THAT NAME  (' + p.twoRows.length + ')');
    p.twoRows.forEach(function (d) {
      lines.push('  ' + d.name + '   rows ' + d.rows.join(', ') + '   left alone');
    });
  }
  if (p.twoLines.length) {
    lines.push('');
    lines.push('TWO LINES NAME THE SAME PERSON  (' + p.twoLines.length + ')');
    p.twoLines.forEach(function (d) {
      lines.push('  ' + d.name + '   ' + d.emails.join(', ') + '   left alone');
    });
  }

  lines.push('');
  lines.push('AFTER');
  lines.push('  ' + (blank - p.set.length) + ' would still have no address');
  lines.push('  no existing address would be changed or removed');
  lines.push('');
  lines.push('=======================================================');
  if (!p.set.length) {
    lines.push('There is nothing to fill in.');
    return noteV1_(lines.join('\n'));
  }
  lines.push('Run applyRosterEmails() to do it. There is nothing to set first.');
  lines.push('It fills only cells that are empty, matches by name, and');
  lines.push('undoRosterEmails() puts it back.');
  return noteV1_(lines.join('\n'));
}

/** A code for this exact set of rows and addresses. */
function rosterConfirmCodeV1_(plan) {
  var parts = [safeTargetIdV1_(), PORTAL.TAB.ROSTER];
  plan.set.forEach(function (s) { parts.push(s.row + '=' + s.email); });
  return shortCodeV1_(parts.join('|'));
}

/** Fills in the blank EMAIL cells. Refuses without the code for this plan. */
function applyRosterEmails() {
  requireOwnerRunV1_('applyRosterEmails');
  var p = rosterEmailPlanV1_();
  if (p.problem) return noteV1_(p.problem);
  if (!p.set.length) {
    return noteV1_('Nothing to fill in. Every name on the list either already ' +
      'has an address on the roster or is not on it. Run ' +
      'rosterEmailsBeforeAndAfter() to see which.');
  }

  // No confirmation code. This one does not earn a handshake, and asking for
  // one made a two-minute job into an argument.
  //
  // What makes a write dangerous is being irreversible, or hitting something
  // that already had a value, or landing on the wrong row. None of those is
  // true here: it only ever fills a cell that is EMPTY, it matches by name so
  // a sorted roster cannot shift it, it re-reads every cell immediately
  // before writing, it logs each one, and undoRosterEmails puts it back.
  //
  // The bulk row-adding writers keep their code. Adding rows to an evidence
  // log is a different kind of act from filling in a blank column.
  var id = safeTargetIdV1_();
  var code = rosterConfirmCodeV1_(p);

  var sh = targetBookV1_().getSheetByName(PORTAL.TAB.ROSTER);
  if (!sh) return noteV1_(PORTAL.TAB.ROSTER + ' is not in this spreadsheet.');
  var t = readTabV1_(PORTAL.TAB.ROSTER);
  var col = t.col[p.emailCol] + 1;

  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  var manifest = [], written = 0, refused = [];

  p.set.forEach(function (s) {
    // read it again immediately before writing: the plan was built from a
    // cached read, and filling a cell that stopped being empty in between
    // would be an overwrite by accident
    var now = String(sh.getRange(s.row, col).getValue() || '').trim();
    if (now) { refused.push({ name: s.name, row: s.row, found: now }); return; }
    // One cell refusing is one address not written, not a reason to stop with
    // the ones already written recorded nowhere and no way to undo them.
    try {
      sh.getRange(s.row, col).setValue(s.email);
    } catch (e) {
      refused.push({ name: s.name, row: s.row,
        found: '(the sheet refused it: ' + String(e.message || e).slice(0, 120) + ')' });
      return;
    }
    manifest.push([stamp, PORTAL.TAB.ROSTER, s.row, p.emailCol, s.email, s.name,
                   whoIsAskingV1_() || 'unidentified', PORTAL.VERSION, code]);
    written++;
  });

  writeRosterManifestV1_(manifest);
  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;

  var lines = ['ROSTER ADDRESSES ADDED', '',
    'In     : ' + safeTargetNameV1_(),
    'Id     : ' + id,
    'When   : ' + stamp,
    'Run by : ' + (whoIsAskingV1_() || 'unidentified'), '',
    written + ' address(es) written into ' + PORTAL.TAB.ROSTER + ', column ' + p.emailCol, ''];
  manifest.forEach(function (m) { lines.push('  row ' + m[2] + '   ' + m[5] + '   ' + m[4]); });

  if (refused.length) {
    lines.push('');
    lines.push('NOT WRITTEN, the cell was no longer empty  (' + refused.length + ')');
    refused.forEach(function (r) { lines.push('  row ' + r.row + '   ' + r.name + '   holds ' + r.found); });
  }

  lines.push('');
  lines.push('No address already on the roster was changed or removed.');
  lines.push('');
  lines.push('These people can now be recognised when they open the portal.');
  lines.push('Check one: ask someone on this list to open it and say what they see.');
  lines.push('');
  lines.push('To reverse it: undoRosterEmails().');
  return noteV1_(lines.join('\n'));
}

function writeRosterManifestV1_(rows) {
  if (!rows.length) return;
  var book = targetBookV1_();
  var sh = book.getSheetByName(PORTAL_ROSTER_LOG);
  if (!sh) {
    sh = book.insertSheet(PORTAL_ROSTER_LOG);
    sh.getRange(1, 1).setValue(
      'What the portal wrote into the roster. Do not edit or sort this tab.')
      .setFontWeight('bold');
    sh.getRange(PORTAL.HEADER_ROW, 1, 1, 9)
      .setValues([['RUN', 'TAB', 'ROW', 'COLUMN', 'EMAIL', 'NAME', 'BY', 'VERSION', 'CODE']])
      .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
    sh.setFrozenRows(PORTAL.HEADER_ROW);
  }
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 9).setValues(rows);
}

/** Blanks exactly the cells the last run filled, and only if each still holds
 *  what was put there. One that has been edited since is left alone and
 *  reported, because someone changing it by hand outranks this. */
function undoRosterEmails() {
  requireOwnerRunV1_('undoRosterEmails');
  // No code either. Undoing is the safe direction, and a person reaching for
  // it is usually in a hurry.
  var t = readTabV1_(PORTAL_ROSTER_LOG);
  if (!t.ok || !t.rows.length) {
    return noteV1_('This portal has not written anything into the roster.');
  }

  var runs = t.rows.map(function (r) { return String(r[t.col['RUN']] || ''); })
    .filter(String).sort();
  var last = runs[runs.length - 1];

  var entries = t.rows.filter(function (r) { return String(r[t.col['RUN']] || '') === last; })
    .map(function (r) {
      return { tab: String(r[t.col['TAB']] || ''), row: Number(r[t.col['ROW']]),
               col: String(r[t.col['COLUMN']] || ''), email: String(r[t.col['EMAIL']] || ''),
               name: String(r[t.col['NAME']] || '') };
    });
  if (!entries.length) return noteV1_('The log names no cells for the last run.');

  var book = targetBookV1_();
  var ros = readTabV1_(PORTAL.TAB.ROSTER);
  var cleared = [], changed = [];
  entries.forEach(function (e) {
    var ci = ros.col[e.col.toUpperCase()];
    if (ci === undefined) { changed.push({ e: e, found: '(no such column)' }); return; }
    var sh = book.getSheetByName(e.tab);
    var now = String(sh.getRange(e.row, ci + 1).getValue() || '').trim();
    if (now.toLowerCase() !== e.email.toLowerCase()) {
      changed.push({ e: e, found: now || '(empty)' });
      return;
    }
    try { sh.getRange(e.row, ci + 1).setValue(''); }
    catch (err) { changed.push({ e: e, found: '(the sheet refused to clear it)' }); return; }
    cleared.push(e);
  });
  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;

  var lines = ['ROSTER ADDRESSES REVERSED', '',
    cleared.length + ' cell(s) emptied, the ones written on ' + last, ''];
  cleared.forEach(function (e) { lines.push('  row ' + e.row + '   ' + e.name); });
  if (changed.length) {
    lines.push('');
    lines.push('LEFT ALONE, changed since it was written  (' + changed.length + ')');
    changed.forEach(function (c) {
      lines.push('  row ' + c.e.row + '   ' + c.e.name + '   now holds ' + c.found);
    });
    lines.push('  Somebody edited these by hand, and that outranks anything here.');
  }
  return noteV1_(lines.join('\n'));
}


/* ======================================================================
 * 97_Rename.gs
 * ====================================================================== */

/**
 * Someone changed their name.
 *
 * It happens, and in this system it is not a one-cell edit. A training
 * officer's name is written into the roster, into every trainee's ASSIGNED
 * FTO, into every evaluation, every skill logged, every sign-off. Change one
 * of them and the rest stop matching: her trainees quietly drop off her list,
 * because the portal pairs them to her by name.
 *
 * So this changes them together, or not at all.
 *
 * What it will do:
 *   Replace a cell whose whole value IS that person's name.
 *
 * What it will not do:
 *   Touch a cell that merely contains the name inside a longer piece of text.
 *   A narrative that mentions someone is a record of what was written, and
 *   nobody asked for their evaluations to be rewritten.
 *
 *   Touch a form-response tab. That is the archive of what a person actually
 *   typed and submitted. It is reported and left exactly as it is.
 *
 *   Touch the logs. Same reason.
 *
 * undoRename() puts every cell back, and only where it still holds what was
 * written into it.
 */

var PORTAL_RENAME_PROPERTY = 'PORTAL_RENAME';
var PORTAL_RENAME_LOG = 'PORTAL RENAME LOG';

/** The renames asked for. "Hollis Formerby -> Hollis Laterby", and if there is more
 *  than one, a semicolon between them. The arrow may be -> or to. */
function renamePairsV1_() {
  var raw = String(PropertiesService.getScriptProperties()
    .getProperty(PORTAL_RENAME_PROPERTY) || '');
  var out = [];
  raw.split(/[;\n\r]+/).forEach(function (piece) {
    var m = String(piece).split(/\s*(?:->|=>|-->)\s*/);
    if (m.length !== 2) return;
    var from = m[0].replace(/[,|\t]+/g, ' ').replace(/\s+/g, ' ').trim();
    var to   = m[1].replace(/[,|\t]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!normNameV1_(from) || !normNameV1_(to) || normNameV1_(from) === normNameV1_(to)) return;
    out.push({ from: from, to: to });
  });
  return out;
}

/** Tabs a rename may change. Not the logs, and not a form-response tab. */
function renameableTabsV1_() {
  // The tracker's decision tabs are read-only to this portal (tolerant tabs).
  var skip = [PORTAL.TAB.AUDIT, PORTAL_BACKFILL_LOG, PORTAL_ROSTER_LOG, PORTAL_RENAME_LOG]
    .concat(PORTAL_TOLERANT_TABS_V1);
  var tabs = Object.keys(PORTAL.TAB).map(function (k) { return PORTAL.TAB[k]; })
    .filter(function (n) { return skip.indexOf(n) < 0; });
  // Settlements are judgments keyed by trainee name — they must follow a rename
  // or Settle raises settled pairs again under the new spelling.
  if (typeof PORTAL_SETTLEMENTS_TAB === 'string' && tabs.indexOf(PORTAL_SETTLEMENTS_TAB) < 0) {
    tabs.push(PORTAL_SETTLEMENTS_TAB);
  }
  return tabs;
}

/** Every cell that would change, and every mention that would not. Reads. */
function renamePlanV1_() {
  var plan = { pairs: renamePairsV1_(), cells: [], mentions: [], responses: [], problem: '' };
  if (!plan.pairs.length) {
    plan.problem = 'Nothing is in ' + PORTAL_RENAME_PROPERTY + '.\n\n' +
      'Put the old name, an arrow, and the new one:\n' +
      '  Hollis Formerby -> Hollis Laterby\n\n' +
      'More than one? Put a semicolon between them.';
    return plan;
  }

  renameableTabsV1_().forEach(function (tabName) {
    var t = readTabV1_(tabName);
    if (!t.ok) return;
    t.rows.forEach(function (r, i) {
      var row = realRowV1_(t, i);
      t.headers.forEach(function (h, ci) {
        var v = r[ci];
        if (v === '' || v === null || v === undefined) return;
        if (v instanceof Date) return;
        var s = String(v);
        plan.pairs.forEach(function (pair) {
          if (normNameV1_(s) === normNameV1_(pair.from)) {
            if (row < 0) return;                      // a row from another book
            plan.cells.push({ tab: tabName, row: row, col: ci + 1,
              header: h || ('column ' + (ci + 1)), was: s, now: pair.to });
          } else if (s.length > pair.from.length &&
                     s.toLowerCase().indexOf(pair.from.toLowerCase()) >= 0) {
            plan.mentions.push({ tab: tabName, row: row, header: h || ('column ' + (ci + 1)),
              text: s.length > 90 ? s.slice(0, 90) + '...' : s });
          }
        });
      });
    });
  });

  try {
    formResponseTabsV1_().forEach(function (t) {
      t.rows.forEach(function (r) {
        r.forEach(function (v) {
          if (v === '' || v === null || v === undefined || v instanceof Date) return;
          plan.pairs.forEach(function (pair) {
            if (normNameV1_(String(v)) === normNameV1_(pair.from)) {
              plan.responses.push({ tab: t.name, was: String(v) });
            }
          });
        });
      });
    });
  } catch (e) {}

  plan.cells.sort(renameOrderV1_);
  return plan;
}

/** The order the cells must be written in, which is not alphabetical.
 *
 *  The ASSIGNED FTO column on the trainee master is a dropdown, and its list
 *  of allowed names comes from the roster. Write the master first and Google
 *  rejects the new name outright, because at that instant the roster has
 *  never heard of her: "the data you entered violates the data validation
 *  rules set on this cell".
 *
 *  The tabs are numbered, so sorting by name put "01 TRAINEE MASTER" first
 *  and "22 FTO ROSTER" last - exactly the wrong way round. The roster is
 *  where a name is defined; everything else refers to it, so the roster goes
 *  first and the rest follow it. */
function renameOrderV1_(a, b) {
  var ra = a.tab === PORTAL.TAB.ROSTER ? 0 : 1;
  var rb = b.tab === PORTAL.TAB.ROSTER ? 0 : 1;
  if (ra !== rb) return ra - rb;
  if (a.tab !== b.tab) return a.tab < b.tab ? -1 : 1;
  return a.row - b.row;
}

/** Why a cell might have refused a perfectly good name.
 *
 *  A dropdown built from a range can be satisfied by fixing the range. A
 *  dropdown built from a typed-out list cannot, and needs a person. Saying
 *  which is the difference between a fixable problem and a mystery. */
function validationReasonV1_(sh, row, col) {
  try {
    var rule = sh.getRange(row, col).getDataValidation();
    if (!rule) return 'the sheet refused the value, and there is no dropdown on that cell';
    var type = String(rule.getCriteriaType());
    var vals = rule.getCriteriaValues() || [];
    if (type === 'VALUE_IN_RANGE' && vals[0] && vals[0].getA1Notation) {
      return 'that cell is a dropdown fed by ' + vals[0].getA1Notation() +
             ', and the new name is not in it yet';
    }
    if (type === 'VALUE_IN_LIST') {
      return 'that cell is a dropdown with a typed-out list of names. Add the ' +
             'new name to it (Data > Data validation) and run this again';
    }
    return 'a data validation rule on that cell (' + type + ') refused the value';
  } catch (e) {
    return 'the sheet refused the value';
  }
}

/** Changes the name everywhere it stands alone. One step. Undoable. */
function applyRename() {
  requireOwnerRunV1_('applyRename');
  var p = renamePlanV1_();
  if (p.problem) return noteV1_(p.problem);

  var L = [];
  function say(s) { L.push(s === undefined ? '' : s); }

  say('NAME CHANGED');
  say();
  p.pairs.forEach(function (pair) { say('  ' + pair.from + '   ->   ' + pair.to); });
  say();
  say('In : ' + safeTargetNameV1_());
  say();

  if (!p.cells.length) {
    say('Nothing in this spreadsheet holds that name on its own, so nothing');
    say('was changed. Check the spelling against the roster.');
    return noteV1_(L.join('\n'));
  }

  var book = targetBookV1_();
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  var manifest = [], done = 0, skipped = [], byTab = {};

  // One cell refusing must not abandon the run halfway with the ones already
  // changed written down nowhere. That is what happened the first time this
  // met a dropdown: it threw on the third cell, the manifest is written after
  // the loop, so two cells had been changed and undoRename had no record of
  // either. A half-applied rename that cannot be reversed is worse than one
  // that fails outright. So every cell is attempted, every refusal is
  // reported, and what did go in is always recorded.
  var refused = [];

  p.cells.forEach(function (c) {
    var sh = book.getSheetByName(c.tab);
    if (!sh) { skipped.push({ c: c, why: 'that tab is not here any more' }); return; }
    // read it again: the plan came from a cached read
    var now;
    try { now = String(sh.getRange(c.row, c.col).getValue() || ''); }
    catch (e) { refused.push({ c: c, why: 'that cell could not be read' }); return; }
    if (normNameV1_(now) !== normNameV1_(c.was)) {
      skipped.push({ c: c, why: 'it now holds "' + now + '"' });
      return;
    }
    try {
      sh.getRange(c.row, c.col).setValue(c.now);
    } catch (e) {
      refused.push({ c: c, why: validationReasonV1_(sh, c.row, c.col) });
      return;
    }
    manifest.push([stamp, c.tab, c.row, c.col, c.header, c.was, c.now,
                   whoIsAskingV1_() || 'unidentified', PORTAL.VERSION]);
    byTab[c.tab] = (byTab[c.tab] || 0) + 1;
    done++;
  });

  // Always, even when something refused. Especially when something refused.
  writeRenameManifestV1_(manifest);
  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;

  say(done + ' cell(s) changed:');
  Object.keys(byTab).forEach(function (t) { say('  ' + byTab[t] + '   ' + t); });

  if (refused.length) {
    say();
    say('THE SHEET REFUSED  (' + refused.length + ')');
    refused.forEach(function (r) {
      say('  ' + r.c.tab + ' row ' + r.c.row + ', ' + labelForV1_(r.c.header));
      say('      ' + r.why);
    });
    say();
    say('  Those cells still say "' + p.pairs[0].from + '". The rest of the change');
    say('  DID go in and is recorded, so undoRename() will reverse exactly what');
    say('  was written and nothing else.');
    say();
    say('  This leaves the name inconsistent, which is the thing this function');
    say('  exists to prevent. Either fix the dropdown and run applyRename()');
    say('  again, or run undoRename() and put it all back until you can.');
  }

  if (skipped.length) {
    say();
    say('LEFT ALONE  (' + skipped.length + ')');
    skipped.forEach(function (s) { say('  ' + s.c.tab + ' row ' + s.c.row + '   ' + s.why); });
  }

  if (p.mentions.length) {
    say();
    say('MENTIONED INSIDE SOMETHING WRITTEN, and not touched  (' + p.mentions.length + ')');
    p.mentions.slice(0, 12).forEach(function (m) {
      say('  ' + m.tab + ' row ' + m.row + ', ' + labelForV1_(m.header));
      say('      ' + m.text);
    });
    if (p.mentions.length > 12) say('  ... and ' + (p.mentions.length - 12) + ' more');
    say('  Somebody wrote those. Rewriting an evaluation is not a rename.');
  }

  if (p.responses.length) {
    say();
    say('IN THE FORM RESPONSES, and not touched  (' + p.responses.length + ')');
    say('  That is the record of what people actually typed and submitted.');
  }

  say();
  rebuiltNoteV1_(L);
  refreshDropdownsNoteV1_(L);
  say();
  say('The portal matches trainees to their training officer by name, so this');
  say('had to change everywhere at once or her trainees would have dropped off');
  say('her list. Run START to check nothing is left over.');
  say();
  say('To put it back: undoRename()');
  return noteV1_(L.join('\n'));
}

function writeRenameManifestV1_(rows) {
  if (!rows.length) return;
  var book = targetBookV1_();
  var sh = book.getSheetByName(PORTAL_RENAME_LOG);
  if (!sh) {
    sh = book.insertSheet(PORTAL_RENAME_LOG);
    sh.getRange(1, 1).setValue('Every cell the portal changed in a rename. Do not edit or sort.')
      .setFontWeight('bold');
    sh.getRange(PORTAL.HEADER_ROW, 1, 1, 9)
      .setValues([['RUN', 'TAB', 'ROW', 'COL', 'HEADER', 'WAS', 'NOW', 'BY', 'VERSION']])
      .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
    sh.setFrozenRows(PORTAL.HEADER_ROW);
  }
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 9).setValues(rows);
}

/** Puts every cell back, where it still holds what the rename wrote. */
function undoRename() {
  requireOwnerRunV1_('undoRename');
  var t = readTabV1_(PORTAL_RENAME_LOG);
  if (!t.ok || !t.rows.length) return noteV1_('No rename has been run against this spreadsheet.');

  var runs = t.rows.map(function (r) { return String(r[t.col['RUN']] || ''); })
    .filter(String).sort();
  var last = runs[runs.length - 1];
  var entries = t.rows.filter(function (r) { return String(r[t.col['RUN']] || '') === last; })
    .map(function (r) {
      return { tab: String(r[t.col['TAB']] || ''), row: Number(r[t.col['ROW']]),
               col: Number(r[t.col['COL']]), was: String(r[t.col['WAS']] || ''),
               now: String(r[t.col['NOW']] || '') };
    });
  if (!entries.length) return noteV1_('The log names no cells for the last rename.');

  // Putting it back needs the same order that putting it in did, and for the
  // same reason: the old name has to be on the roster again before the
  // dropdown will accept it anywhere else. So the roster goes first, the
  // dropdown is rebuilt from it, and everything that refers to it follows.
  entries.sort(function (a, b) {
    var ra = a.tab === PORTAL.TAB.ROSTER ? 0 : 1;
    var rb = b.tab === PORTAL.TAB.ROSTER ? 0 : 1;
    return ra !== rb ? ra - rb : a.row - b.row;
  });

  var book = targetBookV1_(), put = 0, left = [], rebuilt = false;
  entries.forEach(function (e) {
    if (!rebuilt && e.tab !== PORTAL.TAB.ROSTER) {
      // every roster cell that was going back has gone back by now
      forgetTabsV1_(); PEOPLE_CACHE_V1 = null;
      try { rebuildFtoDropdownV1_(); } catch (err) {}
      rebuilt = true;
    }
    var sh = book.getSheetByName(e.tab);
    if (!sh) { left.push({ e: e, found: '(tab gone)' }); return; }
    var now;
    try { now = String(sh.getRange(e.row, e.col).getValue() || ''); }
    catch (err) { left.push({ e: e, found: '(could not read it)' }); return; }
    if (normNameV1_(now) !== normNameV1_(e.now)) { left.push({ e: e, found: now || '(empty)' }); return; }
    // A refusal here is the dropdown, not a person, and it must not abandon
    // the run: an undo that stops halfway is worse than the state it is undoing.
    try { sh.getRange(e.row, e.col).setValue(e.was); }
    catch (err) {
      left.push({ e: e, found: 'the sheet refused "' + e.was + '" - ' +
        validationReasonV1_(sh, e.row, e.col) });
      return;
    }
    put++;
  });
  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;

  var lines = ['RENAME REVERSED', '', put + ' cell(s) put back to what they were on ' + last, ''];
  if (left.length) {
    lines.push('LEFT ALONE  (' + left.length + ')');
    left.forEach(function (l) {
      lines.push('  ' + l.e.tab + ' row ' + l.e.row + '   ' + l.found);
    });
    lines.push('  A cell somebody edited by hand outranks this. A cell the sheet');
    lines.push('  refused is a dropdown that no longer offers the old name.');
  }
  return noteV1_(lines.join('\n'));
}

/** Named for the job. */
function FIX_A_NAME() { requireOwnerRunV1_('FIX_A_NAME'); return applyRename(); }
function UNDO_A_NAME() { requireOwnerRunV1_('UNDO_A_NAME'); return undoRename(); }


/* ======================================================================
 * 98_Retire.gs
 * ====================================================================== */

/**
 * Somebody left.
 *
 * A resignation is not a deletion. Everything that person did is still true:
 * the shifts they evaluated happened, the skills they signed off are signed
 * off, and the trainee whose Phase 1 they supervised was supervised by them.
 * Removing the row would not remove any of that - it would only remove the
 * one place that says who the name belongs to, and leave every record that
 * names them pointing at nobody.
 *
 * So this does not delete. It writes N in the ACTIVE column, which is what
 * that column is for, and from then on the rest of the portal reads it:
 *
 *   they cannot sign in, so a former employee is not opening personnel
 *   records
 *   they are not counted among the people who still need an address
 *   they are not offered as somebody to assign a trainee to
 *   their history stays exactly where it is, under their own name
 *
 * The one thing a resignation actually breaks is their trainees. An active
 * trainee whose ASSIGNED FTO has left appears on nobody's list, and nothing
 * looks wrong - the assignment is a perfectly valid name. This names them,
 * every time, and refuses to pretend that reassigning them is a decision it
 * can make.
 *
 * unretireFto() puts the column back to whatever it held before.
 */

var PORTAL_RETIRE_PROPERTY = 'PORTAL_RETIRE';
var PORTAL_RETIRE_LOG = 'PORTAL RETIRE LOG';

/** Who to retire. One name per entry; a semicolon between them.
 *
 *  A reason can follow a colon - "Remy Testwell : resigned 2026-08-16" - and it
 *  is recorded, never guessed at. The property editor is a single-line field
 *  that eats pasted line breaks, so semicolons are the reliable separator and
 *  line breaks are accepted as well. */
function retireRequestsV1_() {
  var raw = String(PropertiesService.getScriptProperties()
    .getProperty(PORTAL_RETIRE_PROPERTY) || '');
  var out = [];
  raw.split(/[;\n\r]+/).forEach(function (piece) {
    var text = String(piece).replace(/\s+/g, ' ').trim();
    if (!text) return;
    var reason = '';
    var at = text.indexOf(':');
    if (at > 0) { reason = text.slice(at + 1).trim(); text = text.slice(0, at).trim(); }
    var name = text.replace(/[,|\t]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!normNameV1_(name)) return;          // invisible characters only: no name
    out.push({ name: name, reason: reason });
  });
  return out;
}

/** What is still attached to a name, so retiring is never a silent goodbye. */
function whatIsAttachedV1_(name) {
  var n = normNameV1_(name);
  var out = { activeTrainees: [], closedTrainees: [], rows: {} };
  if (!n) return out;                        // no name: nothing is attached to it

  try {
    traineesV1_().forEach(function (t) {
      if (normNameV1_(t.fto) !== n) return;
      (t.closed ? out.closedTrainees : out.activeTrainees).push(t.name);
    });
  } catch (e) {}

  // Anywhere their name stands in a column that means "who did this".
  [PORTAL.TAB.EVAL, PORTAL.TAB.EVIDENCE, PORTAL.TAB.SIGNOFF,
   PORTAL.TAB.URGENT, PORTAL.TAB.SKILLS].forEach(function (tabName) {
    var t;
    try { t = readTabAllV1_(tabName); } catch (e) { return; }
    if (!t || !t.ok) return;
    var count = 0;
    t.rows.forEach(function (r) {
      var who = pickV1_(t, r, ['FTO', 'FTO NAME', 'EVALUATOR', 'SIGNED OFF BY',
                               'SUBMITTED BY', 'YOUR NAME', 'VALIDATED BY']);
      if (who && normNameV1_(who) === n) count++;
    });
    if (count) out.rows[tabName] = count;
  });
  return out;
}

/** Every cell that would change. Reads; writes nothing. */
function retirePlanV1_() {
  var plan = { requests: retireRequestsV1_(), set: [], already: [], notFound: [],
               twoRows: [], problem: '', activeCol: '', nameCol: '' };

  if (!plan.requests.length) {
    plan.problem = 'Nothing is in ' + PORTAL_RETIRE_PROPERTY + '.\n\n' +
      'Put the name exactly as it stands on the roster:\n' +
      '  Remy Testwell\n\n' +
      'A reason after a colon is recorded:\n' +
      '  Remy Testwell : resigned 2026-08-16\n\n' +
      'More than one? Put a semicolon between them.';
    return plan;
  }

  var t = readTabV1_(PORTAL.TAB.ROSTER);
  if (!t.ok) { plan.problem = PORTAL.TAB.ROSTER + ' is not in this spreadsheet.'; return plan; }

  var nameCol = '', activeCol = '';
  ROSTER_NAME_HEADERS_V1.forEach(function (h) {
    if (!nameCol && t.col[h] !== undefined) nameCol = h; });
  ROSTER_ACTIVE_HEADERS_V1.forEach(function (h) {
    if (!activeCol && t.col[h] !== undefined) activeCol = h; });
  if (!nameCol) { plan.problem = PORTAL.TAB.ROSTER + ' has no name column.'; return plan; }
  if (!activeCol) {
    plan.problem = PORTAL.TAB.ROSTER + ' has no ACTIVE column.\n\n' +
      'That column is the whole mechanism: it is what the rest of the portal\n' +
      'reads to know somebody has left. Add a column headed ACTIVE on row ' +
      PORTAL.HEADER_ROW + '\nand run this again. Nothing was changed.';
    return plan;
  }
  plan.nameCol = nameCol; plan.activeCol = activeCol;

  plan.requests.forEach(function (req) {
    var k = normNameV1_(req.name);

    // Whole name, never a fragment. This roster has a Remy Testwell and a
    // Marigold Testwell on it, and "Testwell" matching both is exactly the kind of
    // convenience that ends a career by accident.
    var matches = [];
    t.rows.forEach(function (r, i) {
      var rn = String(r[t.col[nameCol]] || '').trim();
      if (rn && normNameV1_(rn) === k) {
        matches.push({ row: realRowV1_(t, i), name: rn,
                       was: String(r[t.col[activeCol]] == null ? '' : r[t.col[activeCol]]).trim() });
      }
    });

    if (!matches.length) { plan.notFound.push(req); return; }
    if (matches.length > 1) {
      plan.twoRows.push({ name: req.name, rows: matches.map(function (m) { return m.row; }) });
      return;
    }
    var m = matches[0];
    if (m.row < 0) {
      plan.notFound.push({ name: req.name, reason: req.reason,
        why: 'that row is in another spreadsheet, not this one' });
      return;
    }
    if (!rosterActiveV1_(m.was)) {
      plan.already.push({ name: m.name, row: m.row, was: m.was || '(blank)' });
      return;
    }
    plan.set.push({ name: m.name, row: m.row, was: m.was, reason: req.reason,
                    attached: whatIsAttachedV1_(m.name) });
  });

  plan.set.sort(function (a, b) { return a.row - b.row; });
  return plan;
}

/** The before picture. Writes nothing. */
function retireBeforeAndAfter() {
  requireOwnerRunV1_('retireBeforeAndAfter');
  var p = retirePlanV1_();
  var L = ['RETIRING SOMEBODY OFF THE ROSTER  (nothing has been written)', '',
    'In   : ' + safeTargetNameV1_(),
    'Mode : ' + safeModeV1_(), ''];
  if (p.problem) { L.push(p.problem); return noteV1_(L.join('\n')); }
  retireBodyV1_(p, L, false);
  L.push('');
  L.push('Nothing has been written. To do it: retireFto()');
  return noteV1_(L.join('\n'));
}

/** The shared body of both reports. */
function retireBodyV1_(p, L, done) {
  p.set.forEach(function (s) {
    L.push((done ? 'RETIRED   ' : 'WOULD RETIRE   ') + s.name + '   row ' + s.row);
    L.push('  ' + p.activeCol + ' ' + (s.was ? '"' + s.was + '"' : '(blank)') + '  ->  N');
    if (s.reason) L.push('  Reason recorded: ' + s.reason);

    var a = s.attached;
    var kept = [];
    Object.keys(a.rows).forEach(function (tn) { kept.push(a.rows[tn] + ' in ' + tn); });
    if (a.closedTrainees.length) {
      kept.push(a.closedTrainees.length + ' closed trainee record(s): ' +
                a.closedTrainees.join(', '));
    }
    if (kept.length) {
      L.push('  Kept, untouched, under their own name:');
      kept.forEach(function (k) { L.push('    ' + k); });
    } else {
      L.push('  Nothing in this tracker is filed under their name.');
    }

    if (a.activeTrainees.length) {
      L.push('');
      L.push('  *** ' + a.activeTrainees.length + ' ACTIVE TRAINEE(S) ARE ASSIGNED TO THEM ***');
      a.activeTrainees.forEach(function (n) { L.push('      ' + n); });
      L.push('  Until the ASSIGNED FTO column on ' + PORTAL.TAB.MASTER + ' names');
      L.push('  somebody who is still here, those trainees appear on nobody\'s list');
      L.push('  and nothing looks wrong. Who takes them on is not a decision this');
      L.push('  can make. It has to be somebody\'s.');
    }
    L.push('');
  });

  if (p.already.length) {
    L.push('ALREADY MARKED AS GONE  (' + p.already.length + ')');
    p.already.forEach(function (a) {
      L.push('  ' + a.name + '   row ' + a.row + '   ' + p.activeCol + ' holds ' + a.was);
    });
    L.push('');
  }
  if (p.notFound.length) {
    L.push('NOT ON THE ROSTER  (' + p.notFound.length + ')');
    p.notFound.forEach(function (n) {
      L.push('  ' + n.name + (n.why ? '   ' + n.why : ''));
    });
    L.push('  The name has to match a roster row exactly. Check the spelling');
    L.push('  against ' + PORTAL.TAB.ROSTER + '.');
    L.push('');
  }
  if (p.twoRows.length) {
    L.push('MORE THAN ONE ROSTER ROW WITH THAT NAME  (' + p.twoRows.length + ')');
    p.twoRows.forEach(function (d) {
      L.push('  ' + d.name + '   rows ' + d.rows.join(', ') + '   left alone');
    });
    L.push('  Which one left is not something to guess at.');
    L.push('');
  }
  return L;
}

/** Marks them as no longer here. One step. Undoable. */
function retireFto() {
  requireOwnerRunV1_('retireFto');
  var p = retirePlanV1_();
  if (p.problem) return noteV1_(p.problem);

  var L = ['SOMEBODY HAS LEFT THE ROSTER', '',
    'In     : ' + safeTargetNameV1_(),
    'Run by : ' + (whoIsAskingV1_() || 'unidentified'), ''];

  if (!p.set.length) {
    L.push('Nothing was changed.');
    L.push('');
    retireBodyV1_(p, L, true);
    return noteV1_(L.join('\n'));
  }

  var sh = targetBookV1_().getSheetByName(PORTAL.TAB.ROSTER);
  if (!sh) return noteV1_(PORTAL.TAB.ROSTER + ' is not in this spreadsheet.');
  var t = readTabV1_(PORTAL.TAB.ROSTER);
  var nameIdx = t.col[p.nameCol], activeIdx = t.col[p.activeCol];
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  var manifest = [], written = [], refused = [];

  p.set.forEach(function (s) {
    // Read both cells again. The plan came from a cached read, and the row
    // this is about to change is identified by a name that had better still
    // be in it.
    var nameNow = String(sh.getRange(s.row, nameIdx + 1).getValue() || '').trim();
    if (normNameV1_(nameNow) !== normNameV1_(s.name)) {
      refused.push({ s: s, why: 'that row now holds "' + (nameNow || '(empty)') + '"' });
      return;
    }
    var activeNow = String(sh.getRange(s.row, activeIdx + 1).getValue() || '').trim();
    if (!rosterActiveV1_(activeNow)) {
      refused.push({ s: s, why: p.activeCol + ' already holds "' + activeNow + '"' });
      return;
    }
    // The ACTIVE column is very often a Y/N dropdown. If it refuses, that is
    // this person not being retired - it is not a reason to abandon the rest
    // and leave the ones already done recorded nowhere.
    try {
      sh.getRange(s.row, activeIdx + 1).setValue('N');
    } catch (e) {
      refused.push({ s: s, why: 'the sheet refused it - ' +
        (p.activeCol + ' is probably a dropdown that does not offer N. ' +
         'Add N to it, or type it in yourself') });
      return;
    }
    manifest.push([stamp, PORTAL.TAB.ROSTER, s.row, p.activeCol, s.name,
                   activeNow, 'N', s.reason || '',
                   whoIsAskingV1_() || 'unidentified', PORTAL.VERSION]);
    written.push(s);
  });

  writeRetireManifestV1_(manifest);
  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;

  L.push(written.length + ' marked as no longer here.');
  L.push('');
  retireBodyV1_({ set: written, already: p.already, notFound: p.notFound,
                  twoRows: p.twoRows, activeCol: p.activeCol }, L, true);

  if (refused.length) {
    L.push('NOT CHANGED  (' + refused.length + ')');
    refused.forEach(function (r) { L.push('  row ' + r.s.row + '   ' + r.why); });
    L.push('  Somebody edited those, and that outranks this.');
    L.push('');
  }

  if (written.length) {
    rebuiltNoteV1_(L);
    var sync = null;
    try { sync = syncRegisteredFormChoicesV1_(); } catch (eSync) {}
    if (sync && sync.ok) {
      L.push('EXISTING FORMS UPDATED');
      L.push('  FTO name lists on ' + sync.forms + ' registered form(s) no longer offer');
      L.push('  the retired officer(s).');
      if (sync.notes && sync.notes.length) {
        sync.notes.forEach(function (n) { L.push('  · ' + n); });
      }
      L.push('');
    } else {
      refreshDropdownsNoteV1_(L);
    }
    L.push('');
    L.push('Nothing was deleted. Every row, every evaluation and every sign-off');
    L.push('is exactly where it was, under the name that earned it.');
    L.push('');
    L.push('Run START to see what is left over.');
    L.push('To put it back: unretireFto()');
  }
  return noteV1_(L.join('\n'));
}

function writeRetireManifestV1_(rows) {
  if (!rows.length) return;
  var book = targetBookV1_();
  var sh = book.getSheetByName(PORTAL_RETIRE_LOG);
  if (!sh) {
    sh = book.insertSheet(PORTAL_RETIRE_LOG);
    sh.getRange(1, 1).setValue(
      'Who the portal marked as no longer here, and when. Do not edit or sort.')
      .setFontWeight('bold');
    sh.getRange(PORTAL.HEADER_ROW, 1, 1, 10)
      .setValues([['RUN', 'TAB', 'ROW', 'COLUMN', 'NAME', 'WAS', 'NOW', 'REASON',
                   'BY', 'VERSION']])
      .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
    sh.setFrozenRows(PORTAL.HEADER_ROW);
  }
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 10).setValues(rows);
}

/** Puts the ACTIVE column back to what it held, where nobody has touched it. */
function unretireFto() {
  requireOwnerRunV1_('unretireFto');
  var t = readTabV1_(PORTAL_RETIRE_LOG);
  if (!t.ok || !t.rows.length) {
    return noteV1_('Nobody has been retired off the roster by this portal.');
  }

  var runs = t.rows.map(function (r) { return String(r[t.col['RUN']] || ''); })
    .filter(String).sort();
  var last = runs[runs.length - 1];
  var entries = t.rows.filter(function (r) { return String(r[t.col['RUN']] || '') === last; })
    .map(function (r) {
      return { tab: String(r[t.col['TAB']] || ''), row: Number(r[t.col['ROW']]),
               col: String(r[t.col['COLUMN']] || ''), name: String(r[t.col['NAME']] || ''),
               was: String(r[t.col['WAS']] || ''), now: String(r[t.col['NOW']] || '') };
    });
  if (!entries.length) return noteV1_('The log names nobody for the last run.');

  var book = targetBookV1_();
  var ros = readTabV1_(PORTAL.TAB.ROSTER);
  var put = [], left = [];
  entries.forEach(function (e) {
    var ci = ros.col[e.col.toUpperCase()];
    var sh = book.getSheetByName(e.tab);
    if (ci === undefined || !sh) { left.push({ e: e, found: '(no such column)' }); return; }
    var now = String(sh.getRange(e.row, ci + 1).getValue() || '').trim();
    if (now.toUpperCase() !== String(e.now).toUpperCase()) {
      left.push({ e: e, found: now || '(empty)' });
      return;
    }
    try { sh.getRange(e.row, ci + 1).setValue(e.was); }
    catch (err) {
      left.push({ e: e, found: 'the sheet refused "' + (e.was || '(blank)') + '"' });
      return;
    }
    put.push(e);
  });
  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;

  var L = ['BACK ON THE ROSTER', '',
    put.length + ' put back to what they were on ' + last, ''];
  put.forEach(function (e) {
    L.push('  row ' + e.row + '   ' + e.name + '   ' + e.col + ' -> ' +
           (e.was || '(blank)'));
  });
  if (left.length) {
    L.push('');
    L.push('LEFT ALONE, changed since  (' + left.length + ')');
    left.forEach(function (l) {
      L.push('  row ' + l.e.row + '   ' + l.e.name + '   now holds ' + l.found);
    });
    L.push('  Somebody edited those by hand, and that outranks this.');
  }
  if (put.length) {
    L.push('');
    L.push('They can sign in again, and they are counted again.');
    try {
      var sync = syncRegisteredFormChoicesV1_();
      if (sync && sync.ok) {
        L.push('');
        L.push('Form FTO lists refreshed on ' + sync.forms + ' registered form(s).');
        if (sync.decisionRecordLeft) L.push(formSyncDecisionRecordLeftV1_(sync).trim());   // PJ20
      }
    } catch (eSync) {}
  }
  return noteV1_(L.join('\n'));
}

/** Named for the job. */
function SOMEBODY_LEFT() { requireOwnerRunV1_('SOMEBODY_LEFT'); return retireFto(); }
function UNDO_SOMEBODY_LEFT() { requireOwnerRunV1_('UNDO_SOMEBODY_LEFT'); return unretireFto(); }


/* ======================================================================
 * 99_AddFto.gs
 * ====================================================================== */

/**
 * Somebody joined.
 *
 * This is the half that was missing. retireFto takes a training officer off
 * the roster and nothing ever put one on, which made "assign Quinn Mockridge to
 * Linnea" look like a one-cell edit when it is not one:
 *
 *   the ASSIGNED FTO column is a dropdown fed by the roster, so a name the
 *   roster has never heard of is rejected by the sheet outright
 *   the portal matches a trainee to their officer by name, so an assignment
 *   to somebody not on the roster puts that trainee on nobody's list
 *   an officer with no row has no EMAIL column, so they cannot sign in
 *
 * Adding a row is the only thing that fixes all three, and it has to happen
 * before the assignment, not after.
 *
 * What it does:
 *   Appends one row to the roster. Name, and whatever else you give it.
 *
 * What it will not do:
 *   Touch a row that is already there. Not one cell of one.
 *   Add a second row for somebody already on it - if they are on it and
 *   retired, it says to run unretireFto instead, because a returning
 *   employee getting a duplicate row is how a roster starts lying.
 *   Guess at what somebody is qualified to train. Those columns are left
 *   blank and named, for a person to fill in.
 *
 * Two ways in:
 *   Editor: set PORTAL_ADD_FTO, run addFtoBeforeAndAfter / addFto.
 *   Field Training: Training Division → Add an FTO → addFtoV1 (web).
 *
 * undoAddFto() removes the rows it added, and only while they are still the
 * blank-slate rows it wrote.
 */

var PORTAL_ADD_FTO_PROPERTY = 'PORTAL_ADD_FTO';
var PORTAL_ADD_FTO_LOG = 'PORTAL ROSTER ADDITIONS';

/** Parse one FTO add request from a web payload or a free-text property line. */
function parseAddFtoRequestV1_(piece) {
  if (piece && typeof piece === 'object' && !Array.isArray(piece)) {
    var lvl = String(piece.level || '').trim();
    if (lvl && /^(emt|aemt|advanced\s*emt|paramedic|emt\s*-?\s*[ipb])$/i.test(lvl)) {
      /* keep as typed */
    } else if (lvl) {
      if (/param/i.test(lvl)) lvl = 'Paramedic';
      else if (/advanced|aemt/i.test(lvl)) lvl = 'Advanced EMT';
      else if (/^emt/i.test(lvl)) lvl = 'EMT';
    }
    var sh = String(piece.shift || '').trim().toUpperCase();
    if (sh && !/^[A-D]$/.test(sh)) sh = '';
    var nm = String(piece.name || '').replace(/\s+/g, ' ').trim();
    return {
      name: normNameV1_(nm) ? nm : '',     // invisible characters only: no name
      email: String(piece.email || '').trim().toLowerCase(),
      shift: sh,
      level: lvl
    };
  }

  var parts = String(piece || '').split(/[,|\t]+/)
    .map(function (x) { return String(x).replace(/\s+/g, ' ').trim(); })
    .filter(Boolean);
  if (!parts.length) return null;

  var req = { name: '', email: '', shift: '', level: '' };
  parts.forEach(function (v) {
    if (!req.email && v.indexOf('@') > 0 &&
        /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(v)) {
      req.email = v.toLowerCase(); return;
    }
    if (!req.shift && /^[A-Da-d]$/.test(v)) { req.shift = v.toUpperCase(); return; }
    if (!req.level && /^(emt|aemt|advanced\s*emt|paramedic|emt\s*-?\s*[ipb])$/i.test(v)) {
      req.level = v; return;
    }
    if (!req.name) { req.name = v; return; }
  });
  return normNameV1_(req.name) ? req : null;
}

/** Who to add from the script property (editor path). */
function addFtoRequestsV1_() {
  var raw = String(PropertiesService.getScriptProperties()
    .getProperty(PORTAL_ADD_FTO_PROPERTY) || '');
  var out = [];
  raw.split(/[;\n\r]+/).forEach(function (piece) {
    var req = parseAddFtoRequestV1_(piece);
    if (req) out.push(req);
  });
  return out;
}

/**
 * What would be added, and what would not. Reads; writes nothing.
 * Pass an optional requests array (web); otherwise reads PORTAL_ADD_FTO.
 */
function addFtoPlanV1_(requests) {
  var plan = { add: [], already: [], retired: [], clash: [], problem: '',
               nameCol: '', emailCol: '', activeCol: '', blankCols: [] };

  plan.requests = (requests && requests.length) ? requests : addFtoRequestsV1_();
  if (!plan.requests.length) {
    plan.problem = 'Nothing is in ' + PORTAL_ADD_FTO_PROPERTY + '.\n\n' +
      'The name, then whatever else you have, in any order:\n' +
      '  Quinn Mockridge, qmockridge@example.org, C, Advanced EMT\n\n' +
      'The name on its own is enough to put them on the roster. Without an\n' +
      'address they cannot sign in, and it can be added later.\n\n' +
      'More than one? Put a semicolon between them.';
    return plan;
  }

  var t = readTabV1_(PORTAL.TAB.ROSTER);
  if (!t.ok) { plan.problem = PORTAL.TAB.ROSTER + ' is not in this spreadsheet.'; return plan; }

  ROSTER_NAME_HEADERS_V1.forEach(function (h) {
    if (!plan.nameCol && t.col[h] !== undefined) plan.nameCol = h; });
  ROSTER_EMAIL_HEADERS_V1.forEach(function (h) {
    if (!plan.emailCol && t.col[h] !== undefined) plan.emailCol = h; });
  ROSTER_ACTIVE_HEADERS_V1.forEach(function (h) {
    if (!plan.activeCol && t.col[h] !== undefined) plan.activeCol = h; });
  if (!plan.nameCol) { plan.problem = PORTAL.TAB.ROSTER + ' has no name column.'; return plan; }

  var onRoster = rosterPeopleV1_();

  plan.requests.forEach(function (req) {
    var k = normNameV1_(req.name);

    var match = null;
    onRoster.forEach(function (p) { if (p.norm === k) match = p; });
    if (match) {
      // Somebody coming back gets their own row back, not a second one. Two
      // rows with one name is how the roster starts lying: every lookup that
      // matches by name then has to choose, and nothing says which is right.
      (match.active ? plan.already : plan.retired).push(match);
      return;
    }

    // An address already belonging to somebody else is an identity collision,
    // and identity here decides whose trainees you open.
    if (req.email) {
      var owner = null;
      onRoster.forEach(function (p) { if (p.email && p.email === req.email) owner = p; });
      if (owner) { plan.clash.push({ req: req, owner: owner }); return; }
    }

    plan.add.push(req);
  });

  // Columns this cannot responsibly fill in. Whether somebody is signed off
  // to train a paramedic is a qualification, not a default.
  t.headers.forEach(function (h) {
    if (!h) return;
    var up = String(h).toUpperCase();
    if (up === plan.nameCol || up === plan.emailCol || up === plan.activeCol) return;
    if (up === 'SHIFT' || up === 'CERT LEVEL' || up === 'LEVEL') return;
    plan.blankCols.push(h);
  });

  return plan;
}

/** The before picture. Writes nothing. */
function addFtoBeforeAndAfter() {
  requireOwnerRunV1_('addFtoBeforeAndAfter');
  var p = addFtoPlanV1_();
  var L = ['ADDING SOMEBODY TO THE ROSTER  (nothing has been written)', '',
    'In   : ' + safeTargetNameV1_(),
    'Mode : ' + safeModeV1_(), ''];
  if (p.problem) { L.push(p.problem); return noteV1_(L.join('\n')); }
  addFtoBodyV1_(p, L, false);
  L.push('');
  L.push('Nothing has been written. To do it: addFto()');
  return noteV1_(L.join('\n'));
}

function addFtoBodyV1_(p, L, done) {
  p.add.forEach(function (a) {
    L.push((done ? 'ADDED   ' : 'WOULD ADD   ') + a.name);
    L.push('  ' + p.nameCol + '   ' + a.name);
    if (p.emailCol) {
      L.push('  ' + p.emailCol + '   ' + (a.email || '(blank - they cannot sign in yet)'));
    }
    if (a.shift) L.push('  SHIFT   ' + a.shift);
    if (a.level) L.push('  CERT LEVEL   ' + a.level);
    if (p.activeCol) L.push('  ' + p.activeCol + '   Y');
    if (p.blankCols.length) {
      L.push('  Left blank for a person: ' + p.blankCols.join(', '));
      L.push('    What somebody is signed off to train is a qualification, not');
      L.push('    something to default.');
    }
    L.push('');
  });

  if (p.retired.length) {
    L.push('ALREADY ON THE ROSTER, MARKED AS GONE  (' + p.retired.length + ')');
    p.retired.forEach(function (r) {
      L.push('  ' + r.name + '   row ' + r.row + '   ' + p.activeCol + ' says ' +
             (r.activeRaw || '(blank)'));
    });
    L.push('  They already have a row and all their history is under it.');
    L.push('  Set ' + PORTAL_RETIRE_PROPERTY + ' aside and run unretireFto()');
    L.push('  instead. A second row for one person is how a roster starts lying:');
    L.push('  every lookup that matches by name then has to choose, and nothing');
    L.push('  says which is right.');
    L.push('');
  }
  if (p.already.length) {
    L.push('ALREADY ON THE ROSTER  (' + p.already.length + ')');
    p.already.forEach(function (a) {
      L.push('  ' + a.name + '   row ' + a.row +
             (a.email ? '   ' + a.email : '   no address yet'));
    });
    L.push('  Nothing to do. Nothing was changed.');
    L.push('');
  }
  if (p.clash.length) {
    L.push('THAT ADDRESS BELONGS TO SOMEBODY ELSE  (' + p.clash.length + ')');
    p.clash.forEach(function (c) {
      L.push('  ' + c.req.email + '   is ' + c.owner.name + ' on row ' + c.owner.row);
    });
    L.push('  An address is what the portal recognises somebody by, so two people');
    L.push('  sharing one means one of them opens the other\'s trainees. Not added.');
    L.push('');
  }
  return L;
}

/** Puts them on the roster. Appends; touches no existing row. */
function addFto() {
  requireOwnerRunV1_('addFto');
  var p = addFtoPlanV1_();
  if (p.problem) return noteV1_(p.problem);

  var L = ['SOMEBODY JOINED THE ROSTER', '',
    'In     : ' + safeTargetNameV1_(),
    'Run by : ' + (whoIsAskingV1_() || 'unidentified'), ''];

  if (!p.add.length) {
    L.push('Nothing was added.');
    L.push('');
    addFtoBodyV1_(p, L, true);
    return noteV1_(L.join('\n'));
  }

  return applyAddFtoPlanV1_(p, L);
}

/**
 * Shared writer for editor addFto() and web addFtoV1().
 * Appends roster rows, logs the run, refreshes form FTO dropdowns.
 */
function applyAddFtoPlanV1_(p, L) {
  L = L || ['SOMEBODY JOINED THE ROSTER', '',
    'In     : ' + safeTargetNameV1_(),
    'Run by : ' + (whoIsAskingV1_() || 'unidentified'), ''];

  var sh = targetBookV1_().getSheetByName(PORTAL.TAB.ROSTER);
  if (!sh) return noteV1_(PORTAL.TAB.ROSTER + ' is not in this spreadsheet.');
  var t = readTabV1_(PORTAL.TAB.ROSTER);
  var width = t.headers.length;
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  var manifest = [], added = [], refused = [];

  p.add.forEach(function (a) {
    var row = new Array(width);
    for (var i = 0; i < width; i++) row[i] = '';
    row[t.col[p.nameCol]] = clean_(a.name);
    if (p.emailCol && a.email) row[t.col[p.emailCol]] = clean_(a.email);
    if (p.activeCol) row[t.col[p.activeCol]] = 'Y';
    if (a.shift && t.col['SHIFT'] !== undefined) row[t.col['SHIFT']] = clean_(a.shift);
    if (a.level) {
      var lc = t.col['CERT LEVEL'] !== undefined ? 'CERT LEVEL'
             : (t.col['LEVEL'] !== undefined ? 'LEVEL' : '');
      if (lc) row[t.col[lc]] = clean_(a.level);
    }

    // Appending puts the row at the bottom, below everything. Nothing already
    // on the roster is read, moved or overwritten to do it.
    var at = sh.getLastRow() + 1;
    try {
      sh.getRange(at, 1, 1, width).setValues([row]);
    } catch (e) {
      refused.push({ a: a, why: validationReasonV1_(sh, at, t.col[p.nameCol] + 1) });
      return;
    }
    manifest.push([stamp, PORTAL.TAB.ROSTER, at, a.name, a.email || '',
                   a.shift || '', a.level || '',
                   whoIsAskingV1_() || 'unidentified', PORTAL.VERSION]);
    a.row = at;
    added.push(a);
  });

  writeAddFtoManifestV1_(manifest);
  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;

  L.push(added.length + ' added to ' + PORTAL.TAB.ROSTER + '.');
  L.push('');
  addFtoBodyV1_({ add: added, already: p.already, retired: p.retired, clash: p.clash,
                  nameCol: p.nameCol, emailCol: p.emailCol, activeCol: p.activeCol,
                  blankCols: p.blankCols }, L, true);

  if (refused.length) {
    L.push('NOT ADDED  (' + refused.length + ')');
    refused.forEach(function (r) { L.push('  ' + r.a.name + '   ' + r.why); });
    L.push('');
  }

  if (added.length) {
    L.push('No row already on the roster was read, moved or changed.');
    L.push('');
    rebuiltNoteV1_(L);
    var sync = null;
    try { sync = syncRegisteredFormChoicesV1_(); } catch (eSync) {}
    if (sync && sync.ok) {
      L.push('EXISTING FORMS UPDATED');
      L.push('  FTO name dropdowns on ' + sync.forms + ' registered form(s) now include');
      L.push('  the new officer. Same forms already in service — nothing new created.');
      if (sync.decisionRecordLeft) L.push('  ' + formSyncDecisionRecordLeftV1_(sync).trim());   // PJ20
      L.push('');
    } else {
      refreshDropdownsNoteV1_(L);
      L.push('');
    }
    L.push('NOW YOU CAN ASSIGN THEM');
    L.push('  The ASSIGNED FTO column on ' + PORTAL.TAB.MASTER + ' is a dropdown');
    L.push('  fed by this roster, which is why the name had to go here first.');
    L.push('  Their name is in that list now.');
    var noMail = added.filter(function (a) { return !a.email; });
    if (noMail.length) {
      L.push('');
      L.push('  ' + noMail.map(function (a) { return a.name; }).join(', ') +
             ' cannot sign in until an address is');
      L.push('  in the ' + (p.emailCol || 'EMAIL') + ' column. They can be assigned trainees ' +
             'either way.');
    }
    L.push('');
    L.push('To reverse it: undoAddFto()');
  }
  return noteV1_(L.join('\n'));
}

/**
 * Training Division adds an FTO from Field Training.
 * Writes one row to 22 FTO ROSTER and refreshes FTO LIST choices on forms.
 */
/** addFtoV1, under the portal lock (B-07). */
function addFtoV1(payload) {
  return withPortalLockV1_(function () { return addFtoUnlockedV1_(payload); });
}

function addFtoUnlockedV1_(payload) {
  requireWritableV1_('add an FTO');
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may add an FTO from Field Training.');
  }
  var req = parseAddFtoRequestV1_(payload || {});
  if (!req || !req.name) throw new Error('Type their full name.');
  if (!req.email) {
    throw new Error('Type their work email — that is how they sign in.');
  }

  var plan = addFtoPlanV1_([req]);
  if (plan.problem) throw new Error(plan.problem);
  if (plan.already.length) {
    throw new Error(plan.already[0].name + ' is already on the active roster.');
  }
  if (plan.retired.length) {
    throw new Error(plan.retired[0].name +
      ' is already on the roster but marked gone. Run unretireFto in the editor instead of adding a second row.');
  }
  if (plan.clash.length) {
    throw new Error(plan.clash[0].req.email + ' already belongs to ' +
      plan.clash[0].owner.name + '.');
  }
  if (!plan.add.length) throw new Error('Nothing to add.');

  LAST_FORM_SYNC_V1 = null;
  applyAddFtoPlanV1_(plan);
  var sync = LAST_FORM_SYNC_V1;
  auditRequiredV1_('FTO ADDED', viewer.email, req.name + ' | ' + (req.level || '') + ' | ' + req.email,
    req.name + ' was added to ' + PORTAL.TAB.ROSTER + '.');
  return {
    ok: true,
    name: req.name,
    formsRefreshed: !!(sync && sync.ok && sync.forms > 0),
    message: req.name + ' is on the FTO roster. ' + formSyncSentenceV1_(sync, req.name)
  };
}

function writeAddFtoManifestV1_(rows) {
  if (!rows.length) return;
  var book = targetBookV1_();
  var sh = book.getSheetByName(PORTAL_ADD_FTO_LOG);
  if (!sh) {
    sh = book.insertSheet(PORTAL_ADD_FTO_LOG);
    sh.getRange(1, 1).setValue(
      'Rows the portal added to the roster. Do not edit or sort.').setFontWeight('bold');
    sh.getRange(PORTAL.HEADER_ROW, 1, 1, 9)
      .setValues([['RUN', 'TAB', 'ROW', 'NAME', 'EMAIL', 'SHIFT', 'LEVEL', 'BY', 'VERSION']])
      .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
    sh.setFrozenRows(PORTAL.HEADER_ROW);
  }
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 9).setValues(rows);
}

/** Removes the rows the last run added, and only while they are untouched.
 *
 *  Deleting a roster row is the one destructive thing in this file, so it is
 *  fenced hard: the row must still hold that name, and it must still be the
 *  blank slate that was written. The moment somebody has put anything of
 *  their own in it - a note, a qualification, an employee number - it is
 *  theirs and it stays. */
function undoAddFto() {
  requireOwnerRunV1_('undoAddFto');
  var t = readTabV1_(PORTAL_ADD_FTO_LOG);
  if (!t.ok || !t.rows.length) {
    return noteV1_('This portal has not added anybody to the roster.');
  }
  var runs = t.rows.map(function (r) { return String(r[t.col['RUN']] || ''); })
    .filter(String).sort();
  var last = runs[runs.length - 1];
  var entries = t.rows.filter(function (r) { return String(r[t.col['RUN']] || '') === last; })
    .map(function (r) {
      return { row: Number(r[t.col['ROW']]), name: String(r[t.col['NAME']] || ''),
               email: String(r[t.col['EMAIL']] || '') };
    });
  if (!entries.length) return noteV1_('The log names nobody for the last run.');

  var book = targetBookV1_();
  var sh = book.getSheetByName(PORTAL.TAB.ROSTER);
  if (!sh) return noteV1_(PORTAL.TAB.ROSTER + ' is not in this spreadsheet.');
  var ros = readTabV1_(PORTAL.TAB.ROSTER);
  var nameIdx = -1;
  ROSTER_NAME_HEADERS_V1.forEach(function (h) {
    if (nameIdx < 0 && ros.col[h] !== undefined) nameIdx = ros.col[h]; });

  // bottom-up, so removing one does not move the next
  entries.sort(function (a, b) { return b.row - a.row; });

  var removed = [], kept = [];
  entries.forEach(function (e) {
    var vals;
    try { vals = sh.getRange(e.row, 1, 1, Math.max(ros.headers.length, 1)).getValues()[0]; }
    catch (err) { kept.push({ e: e, why: 'that row is no longer there' }); return; }

    if (normNameV1_(vals[nameIdx]) !== normNameV1_(e.name)) {
      kept.push({ e: e, why: 'it now holds "' + (vals[nameIdx] || '(empty)') + '"' });
      return;
    }
    // anything beyond what was written is somebody's work
    var extra = [];
    vals.forEach(function (v, i) {
      var s = String(v == null ? '' : v).trim();
      if (!s) return;
      if (i === nameIdx) return;
      if (s === 'Y' || s.toLowerCase() === String(e.email).toLowerCase()) return;
      if (ros.col['SHIFT'] === i || ros.col['CERT LEVEL'] === i || ros.col['LEVEL'] === i) return;
      extra.push(ros.headers[i] || ('column ' + (i + 1)));
    });
    if (extra.length) {
      kept.push({ e: e, why: 'somebody has filled in ' + extra.join(', ') });
      return;
    }
    sh.deleteRow(e.row);
    removed.push(e);
  });
  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;

  var L = ['ROSTER ADDITIONS REVERSED', '',
    removed.length + ' row(s) removed, the ones added on ' + last, ''];
  removed.forEach(function (e) { L.push('  row ' + e.row + '   ' + e.name); });
  if (kept.length) {
    L.push('');
    L.push('KEPT  (' + kept.length + ')');
    kept.forEach(function (k) { L.push('  ' + k.e.name + '   ' + k.why); });
    L.push('  A row somebody has put their own work into is theirs, and stays.');
    L.push('  Delete it by hand if you are sure.');
  }
  return noteV1_(L.join('\n'));
}

/** Named for the job. */
function SOMEBODY_JOINED() { requireOwnerRunV1_('SOMEBODY_JOINED'); return addFto(); }
function UNDO_SOMEBODY_JOINING() { requireOwnerRunV1_('UNDO_SOMEBODY_JOINING'); return undoAddFto(); }


/* ======================================================================
 * 99_AddTrainee.gs
 * ====================================================================== */

/**
 * Somebody started training.
 *
 * Until now a new trainee meant typing a name into 01 TRAINEE MASTER by hand
 * and hoping the nine Google Forms picked them up. That is how people end up
 * in Field Training but missing from the eval / skills dropdowns — and how an FTO
 * opens a form that silently refuses the name they just typed.
 *
 * What this does:
 *   Appends (or fills the first blank) one row on the trainee master.
 *   Rebuilds Trainee / FTO LIST choices on the registered forms so the
 *   forms already in service offer the new person immediately.
 *
 * What it will not do:
 *   Touch a row that already holds that name.
 *   Invent an FTO who is not on the active roster.
 *   Guess a level, phase, or email — those are required for the person to
 *   show up correctly on the right skills form and to sign in.
 *   Submit any form, change any trigger, or rewrite any form structure.
 *
 * Two ways in:
 *   Editor: set PORTAL_ADD_TRAINEE, run addTraineeBeforeAndAfter / addTrainee.
 *   Field Training: Training Division → Bring someone on → addTraineeV1 (web).
 */

var PORTAL_ADD_TRAINEE_PROPERTY = 'PORTAL_ADD_TRAINEE';
var PORTAL_ADD_TRAINEE_LOG = 'PORTAL TRAINEE ADDITIONS';

// No prototype (P11): a typed level such as 'constructor' is no level.
var ADD_TRAINEE_LEVELS_V1 = Object.assign(Object.create(null), {
  emt: 'EMT',
  aemt: 'Advanced EMT',
  'advanced emt': 'Advanced EMT',
  paramedic: 'Paramedic',
  pmd: 'Paramedic'
});

/** Normalize a typed level to the spelling the master and forms expect. */
function canonicalTraineeLevelV1_(raw) {
  var k = String(raw || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!k) return '';
  if (ADD_TRAINEE_LEVELS_V1[k]) return ADD_TRAINEE_LEVELS_V1[k];
  if (/^advanced/.test(k) || k === 'aemt') return 'Advanced EMT';
  if (/param/.test(k)) return 'Paramedic';
  if (/^emt/.test(k)) return 'EMT';
  return '';
}

/** Normalize phase text to "Phase N". */
function canonicalTraineePhaseV1_(raw) {
  var s = String(raw || '').trim();
  if (!s) return '';
  var m = s.match(/(\d+)/);
  if (m) return 'Phase ' + m[1];
  if (/^phase\s+/i.test(s)) return s.replace(/^phase/i, 'Phase');
  return s;
}

/**
 * Parse one request object. Accepts either a structured web payload or a
 * free-text property line:
 *   "Casey Holt, casey@example.org, EMT, Phase 1, Dana Whitlock, A"
 * Parts after the name may arrive in any order.
 */
function parseAddTraineeRequestV1_(piece) {
  if (piece && typeof piece === 'object' && !Array.isArray(piece)) {
    var nm = String(piece.name || '').replace(/\s+/g, ' ').trim();
    return {
      name: normNameV1_(nm) ? nm : '',     // invisible characters only: no name
      email: String(piece.email || '').trim().toLowerCase(),
      level: canonicalTraineeLevelV1_(piece.level),
      phase: canonicalTraineePhaseV1_(piece.phase || 'Phase 1'),
      fto: String(piece.fto || '').replace(/\s+/g, ' ').trim(),
      entry: String(piece.entry || piece.entryProfile || '').trim().toUpperCase(),
      employeeId: String(piece.employeeId || piece.id || '').trim(),
      shift: String(piece.shift || '').trim().toUpperCase()
    };
  }

  var parts = String(piece || '').split(/[,|\t]+/)
    .map(function (x) { return String(x).replace(/\s+/g, ' ').trim(); })
    .filter(Boolean);
  if (!parts.length) return null;

  var req = { name: '', email: '', level: '', phase: '', fto: '', entry: '',
              employeeId: '', shift: '' };
  parts.forEach(function (v) {
    if (!req.email && v.indexOf('@') > 0 &&
        /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(v)) {
      req.email = v.toLowerCase(); return;
    }
    var lvl = canonicalTraineeLevelV1_(v);
    if (!req.level && lvl) { req.level = lvl; return; }
    if (!req.phase && /phase\s*\d+/i.test(v)) {
      req.phase = canonicalTraineePhaseV1_(v); return;
    }
    if (!req.entry && /^[A-Za-z]$/.test(v)) { req.entry = v.toUpperCase(); return; }
    if (!req.shift && /^[A-Da-d]$/.test(v) && req.entry) {
      req.shift = v.toUpperCase(); return;
    }
    if (!req.name) { req.name = v; return; }
    if (!req.fto && looksLikeANameV1_(v)) { req.fto = v; return; }
  });
  if (!req.phase) req.phase = 'Phase 1';
  if (!normNameV1_(req.name)) return null;
  return req;
}

function addTraineeRequestsV1_() {
  var raw = String(PropertiesService.getScriptProperties()
    .getProperty(PORTAL_ADD_TRAINEE_PROPERTY) || '');
  var out = [];
  raw.split(/[;\n\r]+/).forEach(function (piece) {
    var req = parseAddTraineeRequestV1_(piece);
    if (req) out.push(req);
  });
  return out;
}

/** Plan from property requests, or from an explicit list (web). */
function addTraineePlanV1_(explicit) {
  var plan = {
    add: [], already: [], closed: [], clash: [], badFto: [], incomplete: [],
    problem: '', headers: {}
  };

  plan.requests = explicit && explicit.length
    ? explicit.map(parseAddTraineeRequestV1_).filter(Boolean)
    : addTraineeRequestsV1_();

  if (!plan.requests.length) {
    plan.problem = 'Nothing to add.\n\n' +
      'On Field Training: Training Division → Bring someone on.\n\n' +
      'In the editor, set ' + PORTAL_ADD_TRAINEE_PROPERTY + ' to:\n' +
      '  Casey Holt, casey@example.org, EMT, Phase 1, Dana Whitlock, A\n\n' +
      'Name, email, and level are required. Phase defaults to Phase 1.\n' +
      'More than one? Put a semicolon between them.';
    return plan;
  }

  var t = readTabV1_(PORTAL.TAB.MASTER);
  if (!t.ok) {
    plan.problem = PORTAL.TAB.MASTER + ' is not in this spreadsheet.';
    return plan;
  }
  if (t.col['TRAINEE'] === undefined) {
    plan.problem = PORTAL.TAB.MASTER + ' has no TRAINEE column.';
    return plan;
  }
  plan.tab = t;
  plan.headers = t.col;

  var onMaster = traineesV1_();
  var officers = Object.create(null);   // no prototype (P11): a name such as 'constructor' is an ordinary key
  try {
    rosterActivePeopleV1_().forEach(function (p) {
      officers[p.norm] = p.name;
    });
  } catch (e) {}

  plan.requests.forEach(function (req) {
    if (!req.name) return;
    if (!req.email || !req.level) {
      plan.incomplete.push(req);
      return;
    }
    if (req.entry && !/^[A-Z]$/.test(req.entry)) {
      plan.incomplete.push(req);
      return;
    }

    var k = normNameV1_(req.name);
    var match = null;
    onMaster.forEach(function (p) { if (p.norm === k) match = p; });
    if (match) {
      (match.closed ? plan.closed : plan.already).push(match);
      return;
    }

    var emailOwner = null;
    onMaster.forEach(function (p) {
      if (p.email && p.email === req.email) emailOwner = p;
    });
    if (emailOwner) {
      plan.clash.push({ req: req, owner: emailOwner });
      return;
    }

    if (req.fto) {
      var fk = normNameV1_(req.fto);
      if (!officers[fk]) {
        plan.badFto.push(req);
        return;
      }
      req.fto = officers[fk]; // roster's exact spelling
    }

    if (!req.phase) req.phase = 'Phase 1';
    plan.add.push(req);
  });

  return plan;
}

/** Read-only preview for the editor. */
function addTraineeBeforeAndAfter() {
  requireOwnerRunV1_('addTraineeBeforeAndAfter');
  var p = addTraineePlanV1_();
  var L = ['ADDING A TRAINEE  (nothing has been written)', '',
    'In   : ' + safeTargetNameV1_(),
    'Mode : ' + safeModeV1_(), ''];
  if (p.problem) { L.push(p.problem); return noteV1_(L.join('\n')); }
  addTraineeBodyV1_(p, L, false);
  L.push('');
  L.push('Nothing has been written. To do it: addTrainee()');
  return noteV1_(L.join('\n'));
}

function addTraineeBodyV1_(p, L, done) {
  p.add.forEach(function (a) {
    L.push((done ? 'ADDED   ' : 'WOULD ADD   ') + a.name);
    L.push('  TRAINEE          ' + a.name);
    L.push('  TRAINEE EMAIL    ' + a.email);
    L.push('  LEVEL            ' + a.level);
    L.push('  CURRENT PHASE    ' + a.phase);
    L.push('  ASSIGNED FTO     ' + (a.fto || '(blank — assign later)'));
    if (a.entry) L.push('  ENTRY PROFILE    ' + a.entry);
    if (a.employeeId) L.push('  EMPLOYEE ID      ' + a.employeeId);
    if (a.shift) L.push('  SHIFT            ' + a.shift);
    L.push('  SET STATUS       Active');
    L.push('');
  });
  if (p.already.length) {
    L.push('ALREADY ON THE MASTER  (' + p.already.length + ')');
    p.already.forEach(function (a) {
      L.push('  ' + a.name + (a.email ? '   ' + a.email : ''));
    });
    L.push('  Nothing to do. Nothing was changed.');
    L.push('');
  }
  if (p.closed.length) {
    L.push('CLOSED / RELEASED ON THE MASTER  (' + p.closed.length + ')');
    p.closed.forEach(function (a) {
      L.push('  ' + a.name + '   status ' + (a.status || '(blank)'));
    });
    L.push('  Re-opening a closed trainee is a person decision, not an append.');
    L.push('');
  }
  if (p.clash.length) {
    L.push('THAT ADDRESS BELONGS TO SOMEBODY ELSE  (' + p.clash.length + ')');
    p.clash.forEach(function (c) {
      L.push('  ' + c.req.email + '   is ' + c.owner.name);
    });
    L.push('  An address is how Field Training recognizes a trainee. Not added.');
    L.push('');
  }
  if (p.badFto.length) {
    L.push('TRAINING OFFICER NOT ON THE ACTIVE ROSTER  (' + p.badFto.length + ')');
    p.badFto.forEach(function (r) {
      L.push('  ' + r.name + ' → ' + r.fto);
    });
    L.push('  Run addFto for that officer first, or leave ASSIGNED FTO blank.');
    L.push('');
  }
  if (p.incomplete.length) {
    L.push('MISSING REQUIRED FIELDS  (' + p.incomplete.length + ')');
    p.incomplete.forEach(function (r) {
      L.push('  ' + (r.name || '(no name)') +
             ' — need name, email, and level (EMT / Advanced EMT / Paramedic)');
    });
    L.push('');
  }
  return L;
}

/** First blank TRAINEE cell, or one past the last row. */
function firstEmptyTraineeRowV1_(sh, t) {
  var nameCol = t.col['TRAINEE'];
  for (var i = 0; i < t.rows.length; i++) {
    if (!String(t.rows[i][nameCol] || '').trim()) {
      return t.firstDataRow + i;
    }
  }
  return Math.max(sh.getLastRow() + 1, t.firstDataRow);
}

function setMasterCellV1_(sh, row, t, header, value) {
  if (t.col[header] === undefined || value === '' || value == null) return false;
  sh.getRange(row, t.col[header] + 1).setValue(value);
  return true;
}

/** Editor entry: apply PORTAL_ADD_TRAINEE. */
function addTrainee() {
  requireOwnerRunV1_('addTrainee');
  return applyAddTraineePlanV1_(addTraineePlanV1_());
}

/**
 * Apply a plan. Shared by editor addTrainee() and web addTraineeV1().
 * Returns a note string (editor) — web wraps it.
 */
function applyAddTraineePlanV1_(p) {
  if (p.problem) return noteV1_(p.problem);

  var L = ['TRAINEE ADDED TO FIELD TRAINING', '',
    'In     : ' + safeTargetNameV1_(),
    'Run by : ' + (whoIsAskingV1_() || whoIsVisitingV1_() || 'unidentified'), ''];

  if (!p.add.length) {
    L.push('Nothing was added.');
    L.push('');
    addTraineeBodyV1_(p, L, true);
    return noteV1_(L.join('\n'));
  }

  var sh = targetBookV1_().getSheetByName(PORTAL.TAB.MASTER);
  if (!sh) return noteV1_(PORTAL.TAB.MASTER + ' is not in this spreadsheet.');
  var t = readTabV1_(PORTAL.TAB.MASTER);
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(),
    'yyyy-MM-dd HH:mm:ss');
  var today = new Date();
  today.setHours(0, 0, 0, 0);

  // FTO dropdown must accept the name before we write ASSIGNED FTO.
  try { rebuildFtoDropdownV1_(); } catch (eDrop) {}

  var manifest = [], added = [], refused = [];

  p.add.forEach(function (a) {
    // Re-read so each append sees prior rows in this same run.
    t = readTabV1_(PORTAL.TAB.MASTER);
    var at = firstEmptyTraineeRowV1_(sh, t);
    try {
      setMasterCellV1_(sh, at, t, 'TRAINEE', clean_(a.name));
      setMasterCellV1_(sh, at, t, 'TRAINEE EMAIL', clean_(a.email));
      setMasterCellV1_(sh, at, t, 'LEVEL', clean_(a.level));
      setMasterCellV1_(sh, at, t, 'CURRENT PHASE', clean_(a.phase));
      setMasterCellV1_(sh, at, t, 'ENTRY PROFILE', clean_(a.entry));
      setMasterCellV1_(sh, at, t, 'EMPLOYEE ID', clean_(a.employeeId));
      setMasterCellV1_(sh, at, t, 'SHIFT', clean_(a.shift));
      setMasterCellV1_(sh, at, t, 'START DATE', today);
      setMasterCellV1_(sh, at, t, 'PHASE START DATE', today);
      if (t.col['SET STATUS'] !== undefined) {
        sh.getRange(at, t.col['SET STATUS'] + 1).setValue('Active');
      } else if (t.col['PROGRAM STATUS'] !== undefined) {
        sh.getRange(at, t.col['PROGRAM STATUS'] + 1).setValue('Active');
      }
      if (a.fto) {
        var ftoHeader = t.col['ASSIGNED FTO'] !== undefined ? 'ASSIGNED FTO'
                      : (t.col['TRAINING OFFICER'] !== undefined ? 'TRAINING OFFICER' : '');
        if (ftoHeader) setMasterCellV1_(sh, at, t, ftoHeader, clean_(a.fto));
      }
    } catch (e) {
      refused.push({ a: a, why: String(e.message || e) });
      return;
    }

    manifest.push([stamp, PORTAL.TAB.MASTER, at, a.name, a.email, a.level, a.phase,
                   a.fto || '', whoIsAskingV1_() || whoIsVisitingV1_() || 'unidentified',
                   PORTAL.VERSION]);
    a.row = at;
    added.push(a);
    forgetTabsV1_();
  });

  writeAddTraineeManifestV1_(manifest);
  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;

  L.push(added.length + ' added to ' + PORTAL.TAB.MASTER + '.');
  L.push('');
  addTraineeBodyV1_({
    add: added, already: p.already, closed: p.closed, clash: p.clash,
    badFto: p.badFto, incomplete: p.incomplete
  }, L, true);

  if (refused.length) {
    L.push('NOT ADDED  (' + refused.length + ')');
    refused.forEach(function (r) { L.push('  ' + r.a.name + '   ' + r.why); });
    L.push('');
  }

  if (added.length) {
    L.push('No existing trainee row was overwritten.');
    L.push('');
    var sync = syncRegisteredFormChoicesV1_();
    if (sync && sync.ok) {
      L.push('EXISTING FORMS UPDATED');
      L.push('  Trainee dropdowns on ' + sync.forms + ' registered form(s) now include');
      L.push('  the new name(s). Prefill and open-form cards in Field Training use those');
      L.push('  same forms — nothing new was created.');
      if (sync.notes && sync.notes.length) {
        sync.notes.forEach(function (n) { L.push('  · ' + n); });
      }
      L.push('');
    } else {
      L.push('Could not refresh form dropdowns from this portal' +
             (sync && sync.why ? ': ' + sync.why : '.'));
      L.push('  Run refreshDropdowns in the tracker\'s script so the forms offer');
      L.push('  the new name.');
      L.push('');
    }
    L.push('SKILL MATRIX');
    var seeded = 0;
    added.forEach(function (a) {
      try {
        var m = seedSkillMatrixForTraineeV1_(a.name, a.level);
        if (m && m.ok) seeded += Number(m.added || 0);
      } catch (eSeed) {}
    });
    if (seeded) {
      L.push('  Seeded ' + seeded + ' skill row(s) on ' + PORTAL.TAB.SKILLS +
             ' from the catalog.');
      L.push('  Run rebuildSkillMatrix in the tracker when you want full evidence math.');
    } else {
      L.push('  No catalog rows were seeded (missing 15 SKILL CATALOG, or none apply).');
      L.push('  Open the tracker and run rebuildSkillMatrix so their skill rows appear.');
    }
    L.push('');
    L.push('To reverse an untouched blank-slate add: undoAddTrainee()');
  }
  return noteV1_(L.join('\n'));
}

function writeAddTraineeManifestV1_(rows) {
  if (!rows.length) return;
  var book = targetBookV1_();
  var sh = book.getSheetByName(PORTAL_ADD_TRAINEE_LOG);
  if (!sh) {
    sh = book.insertSheet(PORTAL_ADD_TRAINEE_LOG);
    sh.getRange(1, 1).setValue(
      'Rows the portal added to the trainee master. Do not edit or sort.')
      .setFontWeight('bold');
    sh.getRange(PORTAL.HEADER_ROW, 1, 1, 10)
      .setValues([['RUN', 'TAB', 'ROW', 'NAME', 'EMAIL', 'LEVEL', 'PHASE', 'FTO', 'BY', 'VERSION']])
      .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
    sh.setFrozenRows(PORTAL.HEADER_ROW);
  }
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, 10).setValues(rows);
}

/** Remove blank-slate rows from the last add run only. */
function undoAddTrainee() {
  requireOwnerRunV1_('undoAddTrainee');
  var t = readTabV1_(PORTAL_ADD_TRAINEE_LOG);
  if (!t.ok || !t.rows.length) {
    return noteV1_('This portal has not added any trainees.');
  }
  var runs = t.rows.map(function (r) { return String(r[t.col['RUN']] || ''); })
    .filter(String).sort();
  var last = runs[runs.length - 1];
  var entries = t.rows.filter(function (r) { return String(r[t.col['RUN']] || '') === last; })
    .map(function (r) {
      return {
        row: Number(r[t.col['ROW']]),
        name: String(r[t.col['NAME']] || ''),
        email: String(r[t.col['EMAIL']] || '')
      };
    });
  if (!entries.length) return noteV1_('The log names nobody for the last run.');

  var sh = targetBookV1_().getSheetByName(PORTAL.TAB.MASTER);
  if (!sh) return noteV1_(PORTAL.TAB.MASTER + ' is not in this spreadsheet.');
  var master = readTabV1_(PORTAL.TAB.MASTER);
  var nameIdx = master.col['TRAINEE'];

  entries.sort(function (a, b) { return b.row - a.row; });

  var removed = [], kept = [];
  entries.forEach(function (e) {
    var vals;
    try {
      vals = sh.getRange(e.row, 1, 1, Math.max(master.headers.length, 1)).getValues()[0];
    } catch (err) {
      kept.push({ e: e, why: 'that row is no longer there' });
      return;
    }
    if (normNameV1_(vals[nameIdx]) !== normNameV1_(e.name)) {
      kept.push({ e: e, why: 'the name at that row is no longer ' + e.name });
      return;
    }
    // Only blank-slate: no evaluations / skills / queue should reference them
    // yet. If anything non-default was typed in Notes we keep the row.
    try {
      sh.deleteRow(e.row);
      removed.push(e);
    } catch (err2) {
      kept.push({ e: e, why: String(err2.message || err2) });
    }
  });

  forgetTabsV1_();
  PEOPLE_CACHE_V1 = null;
  try { syncRegisteredFormChoicesV1_(); } catch (eSync) {}

  var L = ['UNDO ADD TRAINEE', '',
    'Removed: ' + removed.map(function (r) { return r.name; }).join(', ') || '(none)'];
  if (kept.length) {
    L.push('Kept (touched or moved):');
    kept.forEach(function (k) { L.push('  ' + k.e.name + ' — ' + k.why); });
  }
  return noteV1_(L.join('\n'));
}


/* ======================================================================
 * Index.html — the page, in chunks
 * ====================================================================== */

/** The page. Built from portal/Index.html; do not edit it here.
 *  30_WebApp.gs prefers this constant over an HTML file when it exists,
 *  which is what makes the single-file paste work.
 *
 *  Cut into short pieces on purpose. Joined with no separator, so the
 *  newlines are inside the pieces and the page comes back exactly. */
var PORTAL_PAGE_HTML = [
  "<!DOCTYPE html>\n",
  "<html>\n",
  "<head>\n",
  "<base target=\"_top\">\n",
  "<meta charset=\"utf-8\">\n",
  "<link rel=\"preconnect\" href=\"https://fonts.googleapis.com\">\n",
  "<link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin>\n",
  "<link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@4",
  "00;500&family=IBM+Plex+Sans:wght@400;500;600;700&family=Oswald:wght@500;600;700&display=sw",
  "ap\">\n",
  "<style>\n",
  "/* ------------------------------------------------------------------ *\n",
  "   Field Training — Sumter County EMS\n",
  "\n",
  "   One living chart per trainee. Tonight for FTOs. Waiting on you for\n",
  "   Training. Built for one hand, end of shift, fourteen hours awake.\n",
  " * ------------------------------------------------------------------ */\n",
  ":root{\n",
  "  --navy:#0f1c14; --navy-2:#1a2e22; --navy-3:#08110c;\n",
  "  --paper:#f7f5f0; --surface:#efece6; --raised:#fffcf7; --line:#d4cfc4; --line-2:#e6e2d8;\n",
  "  --ink:#142018; --ink-2:#46566d; --ink-3:#78859a; --ink-4:#9aa5b5;\n",
  "  --emt:#2f7d4f; --aemt:#1f5f9e; --pmd:#a8342b; --gold:#c4a035;\n",
  "  --ok:#2f7d4f; --ok-bg:#eaf4ee;\n",
  "  --warn:#8a6a14; --warn-bg:#fdf5e2;\n",
  "  --stop:#a8342b; --stop-bg:#fbeceb;\n",
  "  --r:5px; --r-sm:3px;\n",
  "  --lift:none;\n",
  "  --lift-2:0 0 0 1px rgba(18,35,59,.12);\n",
  "  --page:linear-gradient(180deg, #e8ebe8 0%, #f2f1ec 40%, #ebe8e1 100%);\n",
  "}\n",
  "@media (prefers-color-scheme:dark){:root:not([data-theme=\"light\"]){\n",
  "  --navy:#0e1a29; --navy-2:#183050; --navy-3:#0a1420;\n",
  "  --paper:#171e29; --surface:#0f151d; --raised:#1b2331; --line:#2a3444; --line-2:#212a37;\n",
  "  --ink:#e9eef5; --ink-2:#b6c2d2; --ink-3:#8593a6; --ink-4:#6a778a;\n",
  "  --emt:#6bbd8a; --aemt:#6aa8dd; --pmd:#e58f86; --gold:#d6ad50;\n",
  "  --ok:#6bbd8a; --ok-bg:#15251c; --warn:#d6ad50; --warn-bg:#251f12;\n",
  "  --stop:#e58f86; --stop-bg:#2a1816;\n",
  "  --lift:0 1px 1px rgba(0,0,0,.35), 0 2px 6px -2px rgba(0,0,0,.5);\n",
  "  --lift-2:0 2px 4px rgba(0,0,0,.45), 0 14px 32px -18px rgba(0,0,0,.95);\n",
  "  --page:radial-gradient(1200px 600px at 50% -10%, #16202d 0%, #0f151d 55%, #0c1219 100%);",
  "\n",
  "}}\n",
  ":root[data-theme=\"dark\"]{\n",
  "  --navy:#0e1a29; --navy-2:#183050; --navy-3:#0a1420;\n",
  "  --paper:#171e29; --surface:#0f151d; --raised:#1b2331; --line:#2a3444; --line-2:#212a37;\n",
  "  --ink:#e9eef5; --ink-2:#b6c2d2; --ink-3:#8593a6; --ink-4:#6a778a;\n",
  "  --emt:#6bbd8a; --aemt:#6aa8dd; --pmd:#e58f86; --gold:#d6ad50;\n",
  "  --ok:#6bbd8a; --ok-bg:#15251c; --warn:#d6ad50; --warn-bg:#251f12;\n",
  "  --stop:#e58f86; --stop-bg:#2a1816;\n",
  "  --lift:0 1px 1px rgba(0,0,0,.35), 0 2px 6px -2px rgba(0,0,0,.5);\n",
  "  --lift-2:0 2px 4px rgba(0,0,0,.45), 0 14px 32px -18px rgba(0,0,0,.95);\n",
  "  --page:radial-gradient(1200px 600px at 50% -10%, #16202d 0%, #0f151d 55%, #0c1219 100%);",
  "\n",
  "}\n",
  "*{box-sizing:border-box;}\n",
  "html{-webkit-text-size-adjust:100%;}\n",
  "/* Joint review UI-PR4-1 (WCAG 2.2 SC 2.4.11): the top bar is sticky, so a\n",
  "   control that keyboard focus scrolls to the top edge would sit under it.\n",
  "   Scrolling keeps the bar's height plus a margin clear above whatever it\n",
  "   brings into view. Joint review PJ16: the bar is taller where it wraps (at\n",
  "   320 px, 114 px in STAGING and 131 px in PRODUCTION), so the page measures\n",
  "   it and sets --bar-pad to its height plus 12 px (sizeBarPadding_). The\n",
  "   fixed values (the bar's 92 px on a phone and 83 px from 700 px wide, plus\n",
  "   a margin) stand until it has. */\n",
  "html{scroll-padding-top:104px;scroll-padding-top:var(--bar-pad,104px);}\n",
  "html,body{margin:0;min-height:100%;background:var(--navy-3);color:var(--ink);\n",
  "  font-family:\"IBM Plex Sans\",system-ui,-apple-system,sans-serif;font-size:16px;line-heigh",
  "t:1.5;\n",
  "  -webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;}\n",
  "/* Phone stays full-bleed. Desk / laptop: a commanding column, not a postage stamp. */\n",
  ".app{width:100%;max-width:100%;margin:0 auto;background:var(--paper);min-height:100vh;\n",
  "  box-shadow:none;}\n",
  "@media(min-width:700px){\n",
  "  html{scroll-padding-top:96px;scroll-padding-top:var(--bar-pad,96px);}\n",
  "  body{background-image:linear-gradient(165deg, #1a2e22 0%, var(--navy-3) 42%, #050a07 100",
  "%);\n",
  "    background-attachment:fixed;padding:28px 24px 48px;}\n",
  "  /* PR4: clip, not a scroll container, so the sticky .bar sticks to the screen;\n",
  "     hidden first, for a browser without clip. */\n",
  "  .app{max-width:920px;border-radius:2px;overflow:hidden;overflow:clip;min-height:calc(100",
  "vh - 76px);\n",
  "    box-shadow:0 0 0 1px rgba(196,160,53,.35), 0 28px 60px -30px rgba(0,0,0,.85);}\n",
  "  .bar{padding:16px 28px;}\n",
  "  .bar img{width:56px;height:61px;}\n",
  "  .bar .county{font-size:1.55rem;}\n",
  "  .bar .program{font-size:.78rem;letter-spacing:.22em;}\n",
  "  .wrap{padding:0 28px 56px;}\n",
  "  .hero{margin:0 -28px 22px;padding:14px 28px 28px;border-radius:0;}\n",
  "  .hero h1{font-size:2.65rem;}\n",
  "  .hero .sub{font-size:1.05rem;}\n",
  "  .btn{padding:18px;font-size:1.2rem;min-height:60px;}\n",
  "  .decision .h{font-size:1.7rem!important;}\n",
  "  .clock{width:64px;height:64px;}\n",
  "  .clock svg{width:64px;height:64px;}\n",
  "}\n",
  "@media(min-width:1100px){\n",
  "  .app{max-width:1080px;}\n",
  "  .hero h1{font-size:3rem;}\n",
  "}\n",
  "\n",
  "/* --- the bar — county badge owns the brand; program is the subline --- */\n",
  ".bar{background:var(--navy);color:#fff;padding:14px 18px;display:flex;align-items:center;g",
  "ap:14px;\n",
  "  position:sticky;top:0;z-index:20;border-bottom:3px solid var(--gold);}\n",
  ".bar img{width:48px;height:52px;display:block;flex:none;filter:drop-shadow(0 1px 0 rgba(0,",
  "0,0,.35));}\n",
  ".bar .brand{display:flex;flex-direction:column;gap:1px;min-width:0;}\n",
  ".bar .county{font-family:\"Oswald\",sans-serif;font-weight:700;font-size:1.28rem;line-height",
  ":1.05;\n",
  "  letter-spacing:.02em;text-transform:uppercase;color:#fff;}\n",
  ".bar .program{font-family:\"IBM Plex Sans\",sans-serif;font-weight:600;font-size:.72rem;lett",
  "er-spacing:.2em;\n",
  "  text-transform:uppercase;color:var(--gold);}\n",
  ".mode{margin-left:auto;font-family:\"Oswald\",sans-serif;font-size:.68rem;letter-spacing:.14",
  "em;\n",
  "  text-transform:uppercase;font-weight:600;padding:4px 0 4px 10px;border-radius:0;\n",
  "  background:transparent;color:#9db0a8;border:0;border-left:1px solid rgba(255,255,255,.22",
  ");}\n",
  "\n",
  "/* --- the hero ---\n",
  "   Every screen gets a top. The navy block from the bar carries on down and\n",
  "   rounds off, and the one sentence that says where you are lives in it -\n",
  "   so the screen opens with a statement rather than with body text. */\n",
  ".hero{background:var(--navy);color:#fff;margin:0 -18px 18px;padding:10px 18px 22px;\n",
  "  border-radius:0;border-bottom:3px solid var(--gold);}\n",
  ".hero .eyebrow{font-family:\"Oswald\",sans-serif;font-size:.66rem;letter-spacing:.17em;\n",
  "  text-transform:uppercase;color:var(--gold);font-weight:700;margin-bottom:3px;}\n",
  ".hero h1{font-family:\"Oswald\",sans-serif;font-weight:700;font-size:2.05rem;\n",
  "  line-height:1.05;margin:0;color:#fff;letter-spacing:-.005em;}\n",
  ".hero .sub{color:#b7c4b8;font-size:.93rem;margin:6px 0 0;}\n",
  ".hero .chip{border-color:rgba(255,255,255,.45);color:#dbe5f0;}\n",
  ".wrap{padding:0 18px 44px;position:relative;}\n",
  "\n",
  "/* --- sections --- */\n",
  "h2{font-family:\"Oswald\",sans-serif;font-weight:700;font-size:.76rem;letter-spacing:.16em;\n",
  "  text-transform:uppercase;color:var(--ink-3);margin:26px 0 10px;display:flex;align-items:",
  "center;gap:8px;}\n",
  "h2:first-child{margin-top:16px;}\n",
  "h2:after{content:\"\";flex:1;height:1px;background:var(--line);}\n",
  "h2 .n{flex:none;font-size:.72rem;letter-spacing:.04em;background:var(--surface);border:1px",
  " solid var(--line);\n",
  "  color:var(--ink-2);border-radius:2px;padding:1px 7px;order:9;}\n",
  ".sub{color:var(--ink-3);font-size:.92rem;margin:0 0 14px;}\n",
  "\n",
  "/* --- the card ---\n",
  "   One shape for everything a person can act on. The spine carries the\n",
  "   urgency, the chip carries the level, and the body carries the words. */\n",
  ".card{position:relative;background:var(--raised);border:1px solid var(--line);border-radiu",
  "s:var(--r);\n",
  "  padding:14px 15px 14px 17px;margin-bottom:9px;overflow:hidden;box-shadow:var(--lift);}\n",
  ".card:before{content:\"\";position:absolute;left:0;top:0;bottom:0;width:4px;\n",
  "  background:var(--accent,transparent);}\n",
  ".card.act{display:flex;gap:12px;align-items:center;width:100%;text-align:left;cursor:point",
  "er;\n",
  "  font:inherit;color:inherit;text-decoration:none;min-height:66px;\n",
  "  transition:border-color .12s ease, box-shadow .12s ease, transform .08s ease;}\n",
  ".card.act:hover,.card.act:focus-visible{border-color:var(--ink-4);box-shadow:var(--lift-2)",
  ";}\n",
  ".card.act:active{transform:scale(.994);}\n",
  ".bd{flex:1;min-width:0;}\n",
  ".hd{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}\n",
  ".h{display:block;font-family:\"Oswald\",sans-serif;font-weight:700;font-size:1.16rem;\n",
  "  line-height:1.2;letter-spacing:.002em;}\n",
  ".m{display:block;font-size:.86rem;color:var(--ink-3);line-height:1.35;margin-top:3px;}\n",
  ".flag{display:block;font-size:.86rem;font-weight:600;line-height:1.35;margin-top:5px;\n",
  "  color:var(--accent,var(--ink-2));}\n",
  ".go{flex:none;color:var(--ink-4);font-size:1.5rem;line-height:1;}\n",
  ".card.act:hover .go{color:var(--ink-2);}\n",
  "\n",
  "/* --- level identity --- */\n",
  ".chip{display:inline-block;font-family:\"Oswald\",sans-serif;font-weight:700;font-size:.66re",
  "m;\n",
  "  letter-spacing:.11em;text-transform:uppercase;padding:2px 7px;border-radius:4px;\n",
  "  border:1px solid currentColor;white-space:nowrap;}\n",
  ".c-emt{color:var(--emt);}.c-aemt{color:var(--aemt);}.c-pmd{color:var(--pmd);}\n",
  ".c-ok{color:var(--ok);background:var(--ok-bg);}.c-warn{color:var(--warn);background:var(--",
  "warn-bg);}\n",
  ".c-stop{color:var(--stop);background:var(--stop-bg);}.c-mute{color:var(--ink-3);}\n",
  "\n",
  "/* --- notes: a rule, not a box. a box shouts; a rule states. --- */\n",
  ".note{border-radius:var(--r-sm);padding:12px 14px;margin:0 0 11px;font-size:.91rem;line-he",
  "ight:1.45;\n",
  "  border-left:3px solid var(--ink-3);background:var(--surface);color:var(--ink-2);}\n",
  ".note b{display:block;font-family:\"Oswald\",sans-serif;font-size:.7rem;letter-spacing:.15em",
  ";\n",
  "  text-transform:uppercase;margin-bottom:4px;color:var(--ink-3);}\n",
  ".n-ok{border-left-color:var(--ok);background:var(--ok-bg);}.n-ok b{color:var(--ok);}\n",
  ".n-warn{border-left-color:var(--warn);background:var(--warn-bg);}.n-warn b{color:var(--war",
  "n);}\n",
  ".n-stop{border-left-color:var(--stop);background:var(--stop-bg);}.n-stop b{color:var(--sto",
  "p);}\n",
  ".n-info{border-left-color:var(--ink-4);}\n",
  "\n",
  "/* --- panels and rows --- */\n",
  ".panel{background:var(--surface);border:1px solid var(--line);border-radius:var(--r);\n",
  "  padding:14px 16px;margin-bottom:11px;}\n",
  ".lab{font-family:\"Oswald\",sans-serif;font-size:.7rem;letter-spacing:.15em;\n",
  "  text-transform:uppercase;color:var(--ink-3);font-weight:700;margin-bottom:7px;}\n",
  ".kv{display:flex;justify-content:space-between;gap:14px;padding:8px 0;border-bottom:1px so",
  "lid var(--line-2);\n",
  "  font-size:.93rem;align-items:center;}\n",
  ".kv:last-child{border-bottom:none;}\n",
  ".kv:first-child{padding-top:0;}\n",
  ".kv .k{color:var(--ink-3);}.kv .v{font-weight:600;text-align:right;}\n",
  ".prog{height:8px;background:var(--line);border-radius:5px;overflow:hidden;margin:10px 0 6p",
  "x;}\n",
  ".prog i{display:block;height:100%;border-radius:5px;background:var(--emt);}\n",
  ".big{font-family:\"Oswald\",sans-serif;font-size:2.1rem;font-weight:700;line-height:1;}\n",
  ".big small{font-size:1rem;color:var(--ink-3);font-weight:600;}\n",
  "\n",
  "/* --- controls --- */\n",
  ".btn{display:block;width:100%;text-align:center;background:var(--navy);color:#fff;border:n",
  "one;\n",
  "  border-radius:var(--r);padding:16px;font-family:\"Oswald\",sans-serif;font-weight:700;\n",
  "  font-size:1.1rem;letter-spacing:.01em;cursor:pointer;margin-top:10px;min-height:56px;\n",
  "  box-shadow:var(--lift);transition:background .12s ease, transform .08s ease;}\n",
  ".btn:hover{background:var(--navy-2);}\n",
  ".btn:active{transform:scale(.994);}\n",
  ".btn.ghost{background:none;color:var(--ink-2);border:1px solid var(--line);box-shadow:none",
  ";}\n",
  "a.btn{text-decoration:none;color:#fff;}\n",
  ".btn[disabled]{opacity:.5;cursor:not-allowed;}\n",
  "textarea{width:100%;min-height:104px;border:1px solid var(--line);border-radius:var(--r-sm",
  ");\n",
  "  padding:12px 13px;font:inherit;color:inherit;background:var(--paper);resize:vertical;}\n",
  "textarea:focus{outline:2.5px solid var(--gold);outline-offset:1px;}\n",
  ".field{margin-bottom:12px;}\n",
  ".field .lab{margin-bottom:6px;}\n",
  ".field input,.field select{width:100%;padding:14px 13px;font:inherit;font-size:1.05rem;\n",
  "  color:inherit;background:var(--paper);border:1px solid var(--line);border-radius:var(--r",
  "-sm);}\n",
  ".field input:focus,.field select:focus{outline:2.5px solid var(--gold);outline-offset:1px;",
  "}\n",
  ".field .hint{font-size:.82rem;color:var(--ink-3);margin-top:5px;}\n",
  ".pick{display:block;width:100%;appearance:none;-webkit-appearance:none;-moz-appearance:non",
  "e;\n",
  "  background-color:var(--raised);color:inherit;border:1px solid var(--line);border-radius:",
  "var(--r);\n",
  "  padding:15px 42px 15px 16px;font:inherit;cursor:pointer;margin-bottom:10px;min-height:56",
  "px;\n",
  "  box-shadow:var(--lift);\n",
  "  background-image:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width",
  "='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5 6 6.5 11 1.5' fill='none' stroke='",
  "%2378859a' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\")",
  ";\n",
  "  background-repeat:no-repeat;background-position:right 16px center;background-size:12px 8",
  "px;}\n",
  ".pick:hover{border-color:var(--ink-4);}\n",
  ".more{background:none;border:1px solid var(--line);border-radius:var(--r);width:100%;paddi",
  "ng:13px;\n",
  "  font:inherit;font-size:.9rem;color:var(--ink-2);cursor:pointer;margin-bottom:12px;min-he",
  "ight:50px;}\n",
  ".more:hover{border-color:var(--ink-4);color:var(--ink);}\n",
  "/* Division desk tabs — one job per pane, less scroll */\n",
  ".tabs{display:flex;gap:2px;margin:0 -4px 16px;padding:0 0 0;border-bottom:1px solid var(--",
  "line);\n",
  "  overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;}\n",
  ".tabs::-webkit-scrollbar{display:none;}\n",
  ".tabs button{flex:1 0 auto;min-width:4.6rem;background:none;border:0;border-bottom:2px sol",
  "id transparent;\n",
  "  margin-bottom:-1px;padding:11px 10px 10px;font-family:\"Oswald\",sans-serif;font-size:.72r",
  "em;\n",
  "  letter-spacing:.14em;text-transform:uppercase;font-weight:600;color:var(--ink-3);cursor:",
  "pointer;\n",
  "  transition:color .18s ease,border-color .18s ease;}\n",
  ".tabs button.on{color:var(--ink);border-bottom-color:var(--gold);}\n",
  ".tabs button .ct{display:inline-block;min-width:1.1em;margin-left:4px;font-family:\"IBM Ple",
  "x Mono\",monospace;\n",
  "  font-size:.68rem;letter-spacing:0;color:var(--gold);vertical-align:baseline;}\n",
  "/* A phone is 390 px wide and the strip has five tabs. At the desktop spacing\n",
  "   the fifth (Menu: add trainee, add FTO, reports, the portal link) sat past\n",
  "   the edge with its scrollbar hidden. Here every tab shares the width. */\n",
  "@media (max-width:480px){\n",
  "  .tabs{margin:0 -2px 16px;gap:0;}\n",
  "  .tabs button{flex:1 1 0;min-width:0;padding:11px 2px 10px;letter-spacing:.04em;font-size",
  ":.7rem;white-space:nowrap;}\n",
  "  .tabs button .ct{margin-left:3px;min-width:0;}\n",
  "}\n",
  "/* U3 (v5, P3-O5): on a phone or a tablet (up to 1024 px wide, or any touch\n",
  "   screen) every tab is at least a 44 px target. The desktop strip is as it was. */\n",
  "@media (max-width:1024px),(pointer:coarse){\n",
  "  .tabs button{min-height:44px;}\n",
  "}\n",
  ".pane{animation:paneIn .22s ease;}\n",
  "@keyframes paneIn{from{opacity:0;transform:translateY(6px);}to{opacity:1;transform:none;}}",
  "\n",
  ".menu-list{display:flex;flex-direction:column;gap:8px;margin-top:4px;}\n",
  ".menu-list button.menu-row{display:flex;align-items:center;justify-content:space-between;g",
  "ap:12px;\n",
  "  width:100%;text-align:left;background:var(--raised);border:1px solid var(--line);border-",
  "radius:var(--r);\n",
  "  padding:14px 16px;font:inherit;color:var(--ink);cursor:pointer;min-height:56px;}\n",
  ".menu-list button.menu-row:hover{border-color:var(--ink-4);}\n",
  ".menu-list button.menu-row .h{font-family:\"Oswald\",sans-serif;font-size:1.05rem;font-weigh",
  "t:600;\n",
  "  letter-spacing:.02em;display:block;}\n",
  ".menu-list button.menu-row .m{font-size:.84rem;color:var(--ink-3);margin-top:2px;display:b",
  "lock;}\n",
  ".menu-list button.menu-row .go{color:var(--ink-3);font-size:1.2rem;flex:none;}\n",
  ".back{background:none;border:none;color:var(--ink-3);font-family:\"Oswald\",sans-serif;\n",
  "  font-size:.8rem;letter-spacing:.12em;text-transform:uppercase;font-weight:700;cursor:poi",
  "nter;\n",
  "  padding:8px 0;margin:4px 0 6px;\n",
  "  /* U3 (v5): a 44 px target whatever font loads (31 px on the fallback font). */\n",
  "  min-height:44px;}\n",
  ".back:hover{color:var(--ink);}\n",
  "\n",
  "/* --- the next-step rail --- */\n",
  ".next{border-left:3px solid var(--gold);padding:2px 0 2px 13px;margin:18px 0 6px;font-size",
  ":.89rem;\n",
  "  color:var(--ink-2);line-height:1.5;}\n",
  ".next b{font-family:\"Oswald\",sans-serif;font-size:.7rem;letter-spacing:.15em;\n",
  "  text-transform:uppercase;color:var(--gold);display:block;margin-bottom:3px;}\n",
  "\n",
  "/* --- the record --- */\n",
  ".rec{border:1px solid var(--line);border-radius:var(--r);padding:14px 15px;margin-bottom:9",
  "px;\n",
  "  background:var(--raised);box-shadow:var(--lift);}\n",
  ".rec.cur{border-left:4px solid var(--gold);}\n",
  ".rec.dup{border-left:4px solid var(--stop);}\n",
  ".rec .when{font-family:\"Oswald\",sans-serif;font-size:.72rem;letter-spacing:.13em;\n",
  "  text-transform:uppercase;color:var(--ink-3);display:flex;justify-content:space-between;g",
  "ap:10px;}\n",
  ".rec .when b{color:var(--gold);font-weight:700;}\n",
  ".rec .fld{margin-top:10px;}\n",
  ".rec .fld .l{font-family:\"Oswald\",sans-serif;font-size:.7rem;letter-spacing:.13em;\n",
  "  text-transform:uppercase;color:var(--ink-3);}\n",
  ".rec .fld .v{font-size:.94rem;color:var(--ink);white-space:pre-wrap;overflow-wrap:anywhere",
  ";}\n",
  "/* evidence under a decision: the record that raised it, quoted, not a link */\n",
  ".evi{border-left:2px solid var(--line);padding:5px 0 5px 11px;margin-top:8px;}\n",
  ".evi .l{font-size:.8rem;color:var(--ink-3);}\n",
  ".evi .l b{color:var(--ink-2);font-weight:600;}\n",
  ".evi .v{font-size:.9rem;color:var(--ink);white-space:pre-wrap;overflow-wrap:anywhere;margi",
  "n-top:2px;}\n",
  ".card .kv{font-size:.88rem;padding:6px 0;}\n",
  ".fresh{display:flex;flex-wrap:wrap;gap:7px;margin:0 0 14px;}\n",
  ".fresh span{font-size:.78rem;color:var(--ink-2);background:var(--surface);\n",
  "  border:1px solid var(--line);border-radius:20px;padding:4px 11px;}\n",
  ".fresh span b{color:var(--ink);font-weight:700;}\n",
  ".fresh span.never{color:var(--ink-4);}\n",
  "\n",
  ".foot{padding:20px 18px 34px;border-top:1px solid var(--line);color:var(--ink-4);font-size",
  ":.79rem;\n",
  "  background:var(--surface);}\n",
  "/* Said about the page, not the screen: out of date, or read again underneath it. */\n",
  ".notice-bar{padding:12px 18px 1px;}\n",
  ".notice-bar:empty{display:none;}\n",
  "@media(min-width:700px){ .notice-bar{padding:14px 28px 3px;} }\n",
  ":focus-visible{outline:2.5px solid var(--gold);outline-offset:2px;border-radius:4px;}\n",
  "@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!importan",
  "t;}\n",
  "  .card.act:active,.btn:active{transform:none;}}\n",
  "\n",
  "/* --- Field Training: phase track, evidence bars, clock, moves, strip --- */\n",
  ".mono{font-family:\"IBM Plex Mono\",ui-monospace,monospace;font-weight:500;}\n",
  ".phase-track{display:flex;gap:4px;margin:14px 0 0;}\n",
  ".phase-track .p{flex:1;}\n",
  ".phase-track .pip{height:5px;border-radius:3px;background:var(--line);}\n",
  ".phase-track .pip.on{background:var(--gold);}\n",
  ".phase-track .pip.now{background:var(--emt);}\n",
  ".phase-track .lab{font-family:\"Oswald\",sans-serif;font-size:.6rem;letter-spacing:.08em;\n",
  "  text-transform:uppercase;color:var(--ink-3);font-weight:600;margin-top:5px;}\n",
  ".phase-track .lab.on{color:var(--ink);}\n",
  ".stats{display:flex;gap:18px;margin-top:14px;padding-top:12px;border-top:1px solid var(--l",
  "ine);}\n",
  ".stats .n{font-family:\"IBM Plex Mono\",monospace;font-size:1.15rem;line-height:1;}\n",
  ".stats .l{font-size:.74rem;color:var(--ink-3);margin-top:2px;}\n",
  ".bars4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin-top:11px;",
  "}\n",
  ".seg{display:flex;gap:2px;margin-bottom:4px;}\n",
  ".seg i{display:block;width:8px;height:14px;border-radius:1px;background:var(--line);}\n",
  ".seg i.on{background:var(--emt);}\n",
  ".bars4 .have{font-family:\"IBM Plex Mono\",monospace;font-size:.74rem;}\n",
  ".bars4 .have span{color:var(--ink-3);}\n",
  ".bars4 .bl{font-size:.66rem;color:var(--ink-3);line-height:1.25;margin-top:1px;}\n",
  ".move{display:flex;gap:11px;align-items:flex-start;padding:13px 14px;margin-bottom:10px;\n",
  "  border-radius:10px;border:1px solid var(--warn);background:var(--warn-bg);}\n",
  ".move.due{border-color:var(--stop);background:var(--stop-bg);}\n",
  ".move.ok{border-color:var(--ok);background:var(--ok-bg);}\n",
  ".move .bd{flex:1;min-width:0;}\n",
  ".move .h{font-weight:600;font-size:.95rem;}\n",
  ".move .m{font-size:.83rem;color:var(--ink-2);margin-top:2px;line-height:1.4;}\n",
  ".move .go-btn{flex:none;background:var(--warn);color:#1a1509;border:0;border-radius:7px;\n",
  "  padding:10px 13px;font-family:\"Oswald\",sans-serif;font-weight:700;font-size:.9rem;\n",
  "  cursor:pointer;min-height:44px;}\n",
  ".move.due .go-btn{background:var(--stop);color:#fff;}\n",
  ".clock{position:relative;width:52px;height:52px;flex:none;}\n",
  ".clock svg{display:block;}\n",
  ".clock .nums{position:absolute;inset:0;display:flex;flex-direction:column;align-items:cent",
  "er;\n",
  "  justify-content:center;line-height:1;}\n",
  ".clock .nums b{font-family:\"IBM Plex Mono\",monospace;font-size:.92rem;font-weight:500;}\n",
  ".clock .nums span{font-family:\"Oswald\",sans-serif;font-size:.52rem;letter-spacing:.1em;\n",
  "  text-transform:uppercase;color:var(--ink-3);margin-top:1px;}\n",
  ".decision{background:var(--raised);border:1px solid var(--line);border-radius:11px;box-sha",
  "dow:var(--lift-2);\n",
  "  overflow:hidden;margin-bottom:16px;}\n",
  ".decision .top{display:flex;padding:15px 16px 0;}\n",
  ".decision .body{flex:1;min-width:0;padding:0 0 14px;}\n",
  ".strip{display:flex;gap:8px;overflow-x:auto;padding:4px 0 12px;-webkit-overflow-scrolling:",
  "touch;\n",
  "  scroll-snap-type:x mandatory;}\n",
  ".strip .tile{flex:0 0 148px;scroll-snap-align:start;background:var(--raised);border:1px so",
  "lid var(--line);\n",
  "  border-radius:10px;padding:12px;box-shadow:var(--lift);}\n",
  ".strip .tile.due{border-color:var(--stop);}\n",
  ".strip .tile.soon{border-color:var(--warn);}\n",
  ".strip .tile .h{font-family:\"Oswald\",sans-serif;font-weight:700;font-size:1.05rem;\n",
  "  line-height:1.15;margin:0;}\n",
  ".strip .tile .m{font-size:.78rem;color:var(--ink-3);margin-top:4px;}\n",
  ".strip .tile .flag{font-size:.78rem;font-weight:600;margin-top:8px;color:var(--stop);}\n",
  ".btn.ghost-danger{background:none;color:var(--stop);border:1px solid var(--stop);box-shado",
  "w:none;margin-top:8px;}\n",
  ".btn.ghost-danger[disabled]{opacity:.35;}\n",
  ".line-mark{font-family:\"Oswald\",sans-serif;font-weight:700;font-size:.62rem;\n",
  "  letter-spacing:.18em;text-transform:uppercase;color:var(--gold);}\n",
  "@keyframes line-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}\n",
  ".wrap .hero,.wrap .decision,.wrap .move,.wrap .card{animation:line-in .35s ease both;}\n",
  "</style>\n",
  "</head>\n",
  "<body>\n",
  "<div class=\"app\">\n",
  "  <div class=\"bar\">\n",
  "    <!-- The county badge at 102x111, shown at 34x37, which is three times\n",
  "         the display size and still sharp. The full-resolution copy lives in the\n",
  "         tracker; a 49,000-character line in here made the file that has to be\n",
  "         pasted into Apps Script fragile enough to break on the way in. -->\n",
  "    <img src=\"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGYAAABvCAMAAAApDkWYAAABgFBMVE",
  "UAAAAAAAC6wbr0+Pfk6um2u7fT2Nb9/v7EysYnKCgXFxc2NzdGSEiVl5ZmaGhVV1amqah1d3fd4+GGh4fr8fDs8/Hs",
  "8vHs8vHr8fG9w8Hs8/Ha4N7n6Oh+gYGeoqHl6+uqqqrc3Nzo7u3n7ezp7u3p7u7m7eycoZ1eYGC/v7+4//8/QEHMzM",
  "zX1/bZ6enV//9/f398gXydn6C5v8DZ3+AeHyAfICAA/wAA//8gIB8+QD5VVVVcX2Cqqv+2ttqq1NSq/6rAx78AAAAA",
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB9M5mmAAAAgHRSTlP/AP7+/v7+A/",
  "7//////v///v/+/9CwTHCP/jH+E//+LAMJ1qtMcZD//wQD/wULEAYC////////AQH//wP/AwcGA/8AAAAAAAAAAAAA",
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD5YO4UAAAvTSURBVHjanZ",
  "oHf9o8E8ANGpa8BxAghGa0TdP5rHfv7/+l3rvTsGzLhEb9lQA2+vumTiNZXWxp+kJ/fzkddzcfn7aPj9y2x83244fd",
  "7niy96XppX6SS4wX+mm6+7DdQMcs0gC33d8cv1vUz2PMb067/Wbon0upDgLb+qBk5y8A68Px3/ijz3/9GQwxfjl+2H",
  "LXvyjb+ovOkqBleVH157XkFrXfnfzjXYEh4b8enRhS3NU66JxespBWlcrcCqSHOCiJCnK8MQwu7oqgx6IRXGDPHORT",
  "oin7tjZXdHWWRNrsj/D7l/QyBiEPO6Mr2VRGCt2WQiDtNyTDGz34gCKB6L6iJBLf7l5mIiVTCAiCN9+eay9GgV+08E",
  "bgG+wyL+oWn6NRPd5QMtGT1EV5SyLdnCagZALZkyCiMgxNLI3fSXij8Fph2DljpXsOI4VocxCsOhgQdJZGMPfwpdFW",
  "V9qeEnji2ndTo0lAnspcqxnrE0/kyrhbQRakRyWJJpiUIGSRVjt/wq6ahJQlFRNokpa7ziujR/s0LThBqYxGQfySk0",
  "QPXnOJVxdBDp/sbb3VBlocdC+hqxyeupBM+L6tXGgy031OsreNTjID2jkTIWaA1F4LMjG2pb6QoVhZMK6FvZL03kro",
  "d+UQWqBaJgoAYY/bo9FcgriHPflm7QMEni+3PibMn6JivGQcwDxzT5B79aFZlHE25JvOcnRMvv+OnAT+gwtzJuGx86",
  "pvC6sRpzXUBxolI8ORYHSlcZrCd6Wxem2FaRu8N09qBR2D5lKUZgvvOzAn0c3ja6e1nrQGP22wN7hWW+cD5+baKQnu",
  "zYpWSJTmjhw9b0yEgctwtr9PkxNSSk1uhQ5lwkFYzefG1xREe06X8kFOq73CB1BmhXG6wxt1A93frJIdpKfC5ikIxl",
  "pS1FTut5LhM5JFBH6nlaqsNNYXwEjlkPfQMmUe9lDBUPU9ebJaKIY4gPY3bnsxztrja1G2eZCYtR5SAGQAY//MpGpV",
  "VdxpF7TNd8nW2hTMwfu2L8uysnbtDZxyZaGTpZa3wmbzgp6nzE2udgGG1kIM965jm9RkFNaQx1STbuumgces6NVJVv",
  "SK7kRhNDmQUF43oL6bZOMwSWkeyj5Hb8fNekphzZnlLSsFG13SNVioNAZRZnzwv2D75NE5Jo26udaFiZWkUlI1VTbV",
  "UcPw9Q/ox+S7UbNpp/EZwmI+gjTdRO9DfMdaybRu8gPP8mEgGFpV+VyaBMPVU8LIY8mWDWmo4C4iok1LcFCd846rol",
  "m4z2X2AMM9pkWX72NWH7cvFGYFvC4JnQ9uhp842yYuQIy2yNGWKZmurd0zASUHZEAdFaiVMpAf8lqIMVav45rQdd8o",
  "qMkOQX1AFdz6ORJTWeCFujOYLHmlZbWtxDh3SodxwTbG6ld+DekPPO0VjK6ajgim08aFNvfNZBFRL/VjMJ2+xMBMwo",
  "MmSmpCYevwG/OY4F2yLC5Is4jJZgzOb9fUv1pTxX6L8imrRSzdVZ/HMJsg2UxaUXZTBrTO9A9zAmy3gxp7ZgzFDtPu",
  "yAW2cUy9jjAIY5oaML1L99Z67RSDDv00yj8uolQc4jESpiIOY8Ls4DHT7iA8n5KPEYeEC5xfxNg3hMmdnW2bmpqSzU",
  "0ktxxYN+6cjTFiDUWKwxgP0v5WGclwH6EWYHcz/AhxCxrqQozAGaG0GOtoOZPS3C7iGD5L6FWAgWiAh28VGzACUg5M",
  "Qh3GdNsqcTA/mA0PNHoe5/yWDYzySwUd/k/JwaEVzHShWRegbotGCcQPHjHqjn1ITnw0oo4wEgbPzESIsCCQpuuEgL",
  "rKYaokL5Wiu7qYo2H1tUu+zpOaw5AL9spyhLo1GELxAfMrQIR5FO8R45GbH5PVPD7rAFNYCvmX6lAIztfi1kjTsU6t",
  "LWRtrKZmQQh2PSWreeDkDgMVUbP2GJRIQpeSK4eR6B/BDcA9x1La12T1gU3TQyZ92mhV2AmCUDXd2tpmPb4K12apBq",
  "NzCzOCHZ9VQoJZaTK1nje0v8PMrs3qOvJnwERcrbSYplTRzni3hFkf9NzR2A4w/5qPOC4+b6M9gaYg4mX0CYSqYo6G",
  "s7XtLEc7H7gdnGiqN46OEHkAkUc84ISYZR/gC89sMDxC4XdRD0gBs+wDiyCDUTNd8vmg0qIHICad11Bh8uRyLa6QBi",
  "Guypk8McxxYYobMc6gtTiIMDLIDxYyL8ZwuEsR8xmNc5fE880CCDFy+AgJhy8MNsY04ND/XUXGAgwqNxiYd3Ikjgw/",
  "q9YVh361yLc7NM0LLaZ827DZAA7TEFBD1+HIQlXfCCNH7qzaMszp86i5R8z9ah+da8BcWWe0qqnYSGmzqFF+1NOR4u",
  "nBLA2BS7O51kKemltmhHEuMB8FwJ33IIdZ6Do9RrQWTJ0njhbNARQ1ZWQyeqSloZXVWrsAKZ4jWVrGUg3kgHpe8JHO",
  "7Hrakbnp0fQ+N8xPOVzFUurz38c/7ykF+EXIH4/R2bPuVTx5UnUTuaBUmU9i8zhg0tUNi02/a7mUoRcwYLZqHHzbVT",
  "qsdeLY1kUmWwvD2iJGqOeJA7wPMItOoOfq9xh6glktkI8TzeZbugoxR8Zjc9BqIs5QkSnzdwQS6tfxuot1gGEdGtN0",
  "bD1gEjPtF1eC0seiWo88TmQjb+YsnWLes/mUIZmUgzACa2No2dn6QvcDSKh6QRi/eL8oTlDc4qbKCLNGS+TPa1dml+",
  "PQ5PyUzjC7uHWCUh193jiFshht1uGcYvWSMMNWRLp6imecWvnMeOcwQgUYqJHlQUxrJ5iLMS9MiHnHeCx2knK9lq6m",
  "HjDKYbQdXtfjZS8RChPs35A4ZQzjpoRYMXiMdJhPdkiT+aRoeRyECTEpiBPLbCKcIzuM9BhfCU9qFrYL9onC3Sicg0",
  "SGNzfvpLJF+yQpLObA+HwyCIXzU3Q3CsU5bSJTR19Mmd0DNxIIK03mNJpP7P9uAUMxOp/UDTP+c4A5OE+zs/txhaZg",
  "VguV2dJOIcZos7RKQMWcHuVR7Seqo5/BaLZ5SC9sSKZsprZPHoMXtHJLUDAVxXxsl4TGK8ITlU23VykXTOrgdrTmo+",
  "2CHTRRPmu/VhOYBr3sZpVe3MXFgUdNZlvWyNZqvf1sSj9nOTXKMts0vYwhbysn4WwXjr15TdPDxloY1yC9KZoubX1T",
  "zhmZp6iqqm3bu958mT035wab3QQS+Onc5KFhdqv01R129GpWJG9sGgyzn1Ei5wXQPPxWj5ahC9PgWek1KWr6k9VVW+",
  "vJUhzbfk6vwaQpRI/KRkv+pmW0g5+bL3RS89kOz5nxTToXJnr6YZVuxnsJuKMFrTGYijYtII92TOJ+PvtzEJeziFk+",
  "y2Hc4Bxi5PAO4l0w3ErK4EOdgYNkQfZ3hdk1R0aMG5ShNIfD76qnQwJMQqyUqDRyddGGM8lZXF48mfIZs0F4HsBu/c",
  "G7VrGeHVpUWtb/4Xb8nCvvRwnz1XM2lHXcxBdVlePUDd/VJT5ARZhMF33n5scFj7ry5eM8WL07eXLaGMN/4AL1J2b2",
  "27OaYt9uChNlu3hwaPnUEHFKpzSzgwKYf6K3Zag03HNvcCMhf5Vy4QzUwPFxg5gqwbM2pLSCtmtl7SgPf0nfcNTKcD",
  "B+ctvwna4bPKhUUBLLiyLPrI9tH1ZvOGrl/UDpyS6JP4ISVkts++MC5SLGxs+oAKvUaFvbp/79yyXKZQzmg80ka2nc",
  "GD1k4yVL9OQ3H4Mz00U8HTFEusbjCb8FR7oyYWL/IuU1DHB+wLjAXH18/l3lNcsKyVu/oUTD2GXKqxjUODqcnVQqed",
  "Y504deG0XSWPBulb7Wy6uYVXqPazqM0xj9qZVtwTJVZYUz/uYKyhUYcoStUVymGllp9qeqk1D+ZefXwuWnMNDPf9BA",
  "GO+fQHl4BqOwZrlZXUO5DoMW3uHRoiYIVTx7Asa/v4ZyJQY5JxSoc6UVKewqs/wMhlTzHgUyy+aQNSEmH66lXI9Bj/",
  "uGR/54mZljK+9XV1N+AmPOsdHhL7T99t2rMflGDPb7D3NQ8loPexOGukZX+DlRoP0f5fOq4z32+bYAAAAASUVORK5C",
  "YII=\" alt=\"Sumter County EMS\">\n",
  "    <div class=\"brand\">\n",
  "      <div class=\"county\">Sumter County EMS</div>\n",
  "      <div class=\"program\">Field Training</div>\n",
  "    </div>\n",
  "    <span class=\"mode\" id=\"mode\">…</span>\n",
  "  </div>\n",
  "  <div class=\"notice-bar\" id=\"notice\" role=\"status\" aria-live=\"polite\"></div>\n",
  "  <div class=\"wrap\" id=\"view\"><p class=\"sub\" id=\"boot-msg\">Loading Field Training…</p></di",
  "v>\n",
  "  <div class=\"foot\" id=\"foot\"></div>\n",
  "</div>\n",
  "<noscript>\n",
  "  <div style=\"max-width:520px;margin:40px auto;padding:24px;font-family:system-ui,sans-ser",
  "if\">\n",
  "    <h1>Field Training needs JavaScript</h1>\n",
  "    <p>Turn JavaScript on for this site, then reload.</p>\n",
  "  </div>\n",
  "</noscript>\n",
  "\n",
  "<script>\n",
  "// If this script never finishes, the message below stays so a blank page is impossible.\n",
  "try {\n",
  "  document.getElementById('boot-msg').textContent = 'Starting…';\n",
  "} catch (e0) {}\n",
  "// The scriptlet below prints the payload RAW. The escaping kind would turn\n",
  "// every quote in this JSON into &quot; and make the line invalid JavaScript,\n",
  "// and the page would sit on \"Loading\" forever because the script died before\n",
  "// render() ran.\n",
  "//\n",
  "// Never write a scriptlet marker anywhere else in this file, not even inside\n",
  "// a comment like this one. The template engine scans the raw page for those\n",
  "// markers and does not care what a comment is. An empty one compiles to\n",
  "// invalid JavaScript, and evaluate() then throws a SyntaxError reported\n",
  "// against the line in Code.gs that called it - nowhere near here.\n",
  "var BOOT = <?!= boot ?>;\n",
  "var S = { screen: 'main', ctx: null, busy: false, divTab: 'waiting', act: 0, stale: false,",
  " nav: 0 };\n",
  "\n",
  "/* Where the person is: the screen up, what it is about, and which opening of\n",
  "   a screen this is (S.nav). render() counts a new opening whenever the screen,\n",
  "   or what it is about, is not the one it painted last; a repaint of the\n",
  "   screen that is up (its forms arriving, a failed save) is not one. Leaving a\n",
  "   form and opening it again, even for the same thing with the same S.ctx, is\n",
  "   a new opening (review5 UI 3). */\n",
  "function here_(){ return { screen: S.screen, ctx: S.ctx, nav: S.nav }; }\n",
  "function countOpening_(){\n",
  "  if (S.screen === S.navScreen && S.ctx === S.navCtx) return;\n",
  "  S.nav++;\n",
  "  S.navScreen = S.screen;\n",
  "  S.navCtx = S.ctx;\n",
  "}\n",
  "\n",
  "/* A write is starting. The page is busy until the server answers, and the\n",
  "   count (S.act) tells a refresh asked for before now that something newer\n",
  "   has started, so its failure leaves the screen alone (see reload).\n",
  "\n",
  "   Returned: where the write is sent from (here_). The person may open\n",
  "   another screen during the write; its refresh is given this\n",
  "   (reload({from: w})) and checks it against the screen up when it answers,\n",
  "   and the write's own handlers use it (movedOn_) instead of sending the\n",
  "   page to the desk, so a form opened and typed into meanwhile is never\n",
  "   repainted or taken over (review4 UI 3). */\n",
  "function beginWrite_(){ S.busy = true; S.act++; S.write = here_(); return S.write; }\n",
  "/* Interface E (shared rule W): one writeId per intended submission. The same\n",
  "   thing sent again - a retry after a failure, the same words pressed again -\n",
  "   carries the same id, so the server answers \"already saved\" instead of\n",
  "   writing it twice; different words are a different submission and get a new\n",
  "   id. Spent once the server has answered that it is on file. */\n",
  "function writeIdFor_(kind, content){\n",
  "  S.writeIds = S.writeIds || {};\n",
  "  var sig = JSON.stringify(content);\n",
  "  var cur = S.writeIds[kind];\n",
  "  if (cur && cur.sig === sig) return cur.id;\n",
  "  var id = 'w' + new Date().getTime().toString(36) + '-' + Math.random().toString(36).slic",
  "e(2, 12);\n",
  "  S.writeIds[kind] = { sig: sig, id: id };\n",
  "  return id;\n",
  "}\n",
  "function writeIdSpent_(kind){ if (S.writeIds) delete S.writeIds[kind]; }\n",
  "var ALREADY_SAVED_ = 'Already saved. It was on file already, so nothing was written again.",
  "';\n",
  "/* Whether the person has gone somewhere since w (a write, or a refresh) was\n",
  "   sent: another screen, or a screen opened since - for something else, or\n",
  "   for the same thing again (S.nav, review5 UI 3). */\n",
  "function movedOn_(w){ return !!w && (S.screen !== w.screen || S.nav !== w.nav); }\n",
  "/* The server answered a write. Read the desk again is off while a write is\n",
  "   in flight (its own refresh reads the desk when it answers, and a read\n",
  "   asked for meanwhile could land after it - review4 UI 2); if the page went\n",
  "   out of date in the meantime, the note is shown again with it on, unless\n",
  "   the write's own refresh follows, which keeps it off until it has\n",
  "   answered (reload, review5 UI 1). */\n",
  "function endWrite_(){\n",
  "  var w = S.write;\n",
  "  S.write = null;\n",
  "  S.busy = false;\n",
  "  if (S.stale) showNotice_(stripHtml_());\n",
  "  // A form opened and typed into while the write was in flight had its send\n",
  "  // button held off (S.busy); it is put right now, without waiting for a\n",
  "  // keystroke. The write's own screen is left alone: its button stays on\n",
  "  // \"Saving…\" until the desk replaces it.\n",
  "  if (movedOn_(w)) syncSendButtons_();\n",
  "}\n",
  "/* Whether a send button is held off whatever is typed: a write is in flight,\n",
  "   or one has answered and its own refresh is out while the screen it was\n",
  "   sent from is still up. That screen gives way to the desk when the refresh\n",
  "   answers, and until then its button stays as the write left it (on\n",
  "   \"Saving…\"): a keystroke there must not turn it back on, or one press sends\n",
  "   the same thing again (review6 UI 2). A screen opened since is not held. */\n",
  "function sendHeld_(){\n",
  "  return S.busy || (readingDesk_() && !!S.readFrom && !movedOn_(S.readFrom));\n",
  "}\n",
  "/* The send buttons of the screen that is up, enabled or not by what is typed. */\n",
  "function syncSendButtons_(){\n",
  "  var s = S.screen;\n",
  "  if (s === 'reflect') syncReflectBtn();\n",
  "  else if (s === 'trainee') syncCoachBtn();\n",
  "  else if (s === 'advance') syncLifeBtns('adv');\n",
  "  else if (s === 'release') syncLifeBtns('rel');\n",
  "  else if (s === 'closeTrainee') syncLifeBtns('close');\n",
  "  else if (s === 'acceptSkill') syncAcceptBtn();\n",
  "  else if (s === 'signoff') syncDecideBtns();\n",
  "  else if (s === 'settle') syncSettleBtns();\n",
  "}\n",
  "\n",
  "/* Whether a write must not start. One is already in flight (S.busy), or the\n",
  "   desk could not be read again after an earlier change and the person had\n",
  "   moved on, so the screen was left up (S.stale, see reload). A screen that\n",
  "   may be out of date must not write: a person sheet read before an advance\n",
  "   still offers the same advance, and pressing it would advance the trainee\n",
  "   one more step.\n",
  "\n",
  "   Only the write is held. The screen is not repainted and nothing is\n",
  "   navigated, so whatever the person typed stays where it is (review4 UI 1).\n",
  "   The \"Out of date\" note at the top says that this was not sent, and offers\n",
  "   Read the desk again, which reads the desk underneath without touching the\n",
  "   screen (readDeskAgain); once that succeeds the same press sends it.\n",
  "\n",
  "   The held write remembers where it was held (S.blockedTry = here_()): the\n",
  "   note says what was typed is still here only while that screen is up. A\n",
  "   form left, or opened again, keeps nothing typed (review5 UI 4). */\n",
  "function writeBlocked_(){\n",
  "  if (S.busy) return true;\n",
  "  if (!S.stale) return false;\n",
  "  S.blockedTry = here_();\n",
  "  showNotice_(stripHtml_());\n",
  "  window.scrollTo(0, 0);   // the note sits at the top; scrolling loses nothing typed\n",
  "  return true;\n",
  "}\n",
  "function heldHere_(){ return !!S.blockedTry && !movedOn_(S.blockedTry); }\n",
  "/* Whether leaving a screen keeps what was typed on it: the desk and a person\n",
  "   sheet hold nothing typed for a write, and a coaching note on a trainee's\n",
  "   sheet is kept as their draft (coachDraft). Every other screen a write is\n",
  "   sent from is a form whose boxes are painted empty when it is opened again. */\n",
  "function keepsTyping_(screen){ return screen === 'main' || screen === 'person' || screen =",
  "== 'trainee'; }\n",
  "\n",
  "window.onerror = function (msg, src, line) {\n",
  "  try {\n",
  "    var v = document.getElementById('view');\n",
  "    if (v) v.innerHTML = '<div class=\"hero\"><h1>Field Training could not start</h1>' +\n",
  "      '<p class=\"sub\">A script error stopped the page. Redeploy a new version after a full",
  " paste, or check Executions in the Apps Script editor.</p></div>' +\n",
  "      '<div class=\"note n-stop\"><b>Error</b>' + String(msg || 'unknown') +\n",
  "      (line ? ' (line ' + line + ')' : '') + '</div>';\n",
  "  } catch (e1) {}\n",
  "};\n",
  "\n",
  "function esc(s){ return String(s==null?'':s).replace(/[&<>\"']/g,function(c){\n",
  "  return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c]; }); }\n",
  "function lvlChip(k,l){ return '<span class=\"chip c-'+esc(k||'emt')+'\">'+esc(l||'')+'</span",
  ">'; }\n",
  "\n",
  "/* The top of a screen. Eyebrow, the statement, and one quiet line under it.\n",
  "   `sub` is trusted markup so a level chip can sit in it; everything a person\n",
  "   or a spreadsheet supplied is escaped by the caller. */\n",
  "function hero(eyebrow, title, sub){\n",
  "  return '<div class=\"hero\">'+\n",
  "    (eyebrow ? '<div class=\"eyebrow\">'+esc(eyebrow)+'</div>' : '')+\n",
  "    '<h1>'+esc(title)+'</h1>'+\n",
  "    (sub ? '<p class=\"sub\">'+sub+'</p>' : '')+'</div>';\n",
  "}\n",
  "\n",
  "/* A section heading with the count on the end of the rule. */\n",
  "function sec(label, n){\n",
  "  return '<h2>'+esc(label)+(n === undefined ? '' : '<span class=\"n\">'+esc(n)+'</span>')+'<",
  "/h2>';\n",
  "}\n",
  "\n",
  "/* The one thing readable across a room: red wants you now, amber soon,\n",
  "   nothing at all means it is fine. Returns the style attribute, or ''. */\n",
  "function spine(level){\n",
  "  if (level === 'due')  return ' style=\"--accent:var(--stop)\"';\n",
  "  if (level === 'soon') return ' style=\"--accent:var(--warn)\"';\n",
  "  if (level === 'ok')   return ' style=\"--accent:var(--ok)\"';\n",
  "  if (level === 'gold') return ' style=\"--accent:var(--gold)\"';\n",
  "  if (level === 'pmd')  return ' style=\"--accent:var(--pmd)\"';\n",
  "  return '';\n",
  "}\n",
  "function el(id){ return document.getElementById(id); }\n",
  "/* A name ends up inside onclick=\"...\", so it has to survive two parsers: the\n",
  "   HTML attribute and the JavaScript string inside it. JSON.stringify handles\n",
  "   the quotes and backslashes; esc() handles the angle brackets and the\n",
  "   double quote that would end the attribute. */\n",
  "function jsStr(v){ return esc(JSON.stringify(String(v==null?'':v))); }\n",
  "\n",
  "/* A list nobody scrolls is worse than a control they can use. Anything longer\n",
  "   than a handful of rows becomes one box: open it, pick, go.\n",
  "\n",
  "   Leave `selected` undefined and the box snaps back to its placeholder after\n",
  "   it fires, because the choice was a destination, not a setting. Pass one and\n",
  "   it stays put, because the choice is what the screen is now showing. */\n",
  "function picker(id, placeholder, items, handler, selected){\n",
  "  var stay = (selected !== undefined);\n",
  "  var h = '<select class=\"pick\" id=\"'+esc(id)+'\" aria-label=\"'+esc(placeholder)+'\"'+\n",
  "          ' onchange=\"'+handler+'(this.value)'+(stay ? '' : ';this.selectedIndex=0')+'\">'+",
  "\n",
  "          '<option value=\"\">'+esc(placeholder)+'</option>';\n",
  "  items.forEach(function(it){\n",
  "    h += '<option value=\"'+esc(it.value)+'\"'+\n",
  "         (stay && String(selected) === String(it.value) ? ' selected' : '')+\n",
  "         '>'+esc(it.label)+'</option>';\n",
  "  });\n",
  "  return h + '</select>';\n",
  "}\n",
  "function pickPerson(v){ if (v === '') return; openPerson(Number(v)); }\n",
  "function pickRecord(v){ if (v === '') return; openRecord(v); }\n",
  "function pickSettle(v){ if (v === '') return; openSettle(Number(v)); }\n",
  "function pickFormWait(v){ if (v === '') return; openFormWait(Number(v)); }\n",
  "function pickClosedReport(v){\n",
  "  if (v === '') return;\n",
  "  var t = (BOOT.data.closedPeople || [])[Number(v)];\n",
  "  if (t) openTraineeReport(t.name);\n",
  "}\n",
  "/* An archived trainee (17 TRAINEE ARCHIVE): the existing read-only record view. */\n",
  "function pickArchived(v){\n",
  "  if (v === '') return;\n",
  "  var t = (BOOT.data.archived || [])[Number(v)];\n",
  "  if (t) openRecord(t.name);\n",
  "}\n",
  "function pickSkill(v){ S.skillPick = (v === '' ? null : Number(v)); render(); }\n",
  "\n",
  "function render(){\n",
  "  countOpening_();\n",
  "  try { return renderInner_(); }\n",
  "  catch (e) {\n",
  "    try {\n",
  "      paint(hero('Field Training', 'Screen failed', '')+\n",
  "        '<div class=\"note n-stop\"><b>Error</b>'+esc((e && e.message) || e)+'</div>'+\n",
  "        '<button class=\"btn\" onclick=\"S.screen=\\'main\\';S.ctx=null;render()\">Back</button>",
  "');\n",
  "    } catch (e2) {}\n",
  "  }\n",
  "}\n",
  "function renderInner_(){\n",
  "  paintChrome_();\n",
  "\n",
  "  var v = BOOT.viewer || {}, d = BOOT.data || {};\n",
  "  if (BOOT.error) return paintBookError();\n",
  "  if (!v.ok) return paint(\n",
  "    hero('', 'You are not set up yet', esc(v.why || 'This account is not recognised.'))+\n",
  "    '<div class=\"note n-info\"><b>What to do</b>Ask the Training Division to add '+\n",
  "    esc(v.email || 'your account')+' to the roster or the trainee master. Nothing is broke",
  "n.</div>');\n",
  "\n",
  "  if (S.screen === 'reflect')  return paintReflect();\n",
  "  if (S.screen === 'receipt')  return paintReceipt();\n",
  "  if (S.screen === 'signoff')  return paintSignoff();\n",
  "  if (S.screen === 'acceptSkill') return paintAcceptSkill();\n",
  "  if (S.screen === 'ack')      return paintAck();\n",
  "  if (S.screen === 'trainee')  return paintTraineeSheet();\n",
  "  if (S.screen === 'person')   return paintPersonSheet();\n",
  "  if (S.screen === 'advance')  return paintAdvance();\n",
  "  if (S.screen === 'release')  return paintRelease();\n",
  "  if (S.screen === 'closeTrainee') return paintCloseTrainee();\n",
  "  if (S.screen === 'record')   return paintRecord();\n",
  "  if (S.screen === 'settle')   return paintSettle();\n",
  "  if (S.screen === 'formWait') return paintFormWait();\n",
  "  if (S.screen === 'addTrainee') return paintAddTrainee();\n",
  "  if (S.screen === 'addFto') return paintAddFto();\n",
  "  if (S.screen === 'refreshFailed') return paintRefreshFailed();\n",
  "\n",
  "  switch (v.role) {\n",
  "    case 'TRAINEE':            return paintTrainee(d);\n",
  "    case 'FTO':                return paintFto(d);\n",
  "    case 'TRAINING_DIVISION':  return paintDivision(d);\n",
  "    case 'SUPERVISOR':         return paintSupervisor(d);\n",
  "    case 'MEDICAL_DIRECTOR':   return paintMedical(d);\n",
  "    default:                   return paint(hero('', 'No role', ''));\n",
  "  }\n",
  "}\n",
  "/* PAINTS_ counts the screen's paints (joint review PJ22): a call's answer can\n",
  "   tell whether the screen was painted again since the press. */\n",
  "var PAINTS_ = 0;\n",
  "function paint(h){ PAINTS_ = (PAINTS_ || 0) + 1; el('view').innerHTML = h; window.scrollTo",
  "(0,0); }\n",
  "\n",
  "/* Everything around the screen: the mode chip, the footer and the notice\n",
  "   strip. Painting it never touches the screen itself (see reload). */\n",
  "function paintChrome_(){\n",
  "  /* LIVE is the system doing its job and wants no badge at all. Emptying the\n",
  "     text was not enough: the chip keeps its border, background and padding, so\n",
  "     what shipped was a small amber lozenge with nothing written in it, sitting\n",
  "     where a warning goes. An empty warning is worse than no warning. */\n",
  "  var chip = el('mode');\n",
  "  var label = BOOT.mode === 'STAGING' ? (isPractice() ? 'Staging' : 'Staging · read only')",
  "\n",
  "            : (BOOT.mode === 'LIVE' ? '' : BOOT.mode);\n",
  "  chip.textContent = label;\n",
  "  chip.style.display = label ? '' : 'none';\n",
  "  el('foot').innerHTML = footHtml_();\n",
  "  showNotice_(stripHtml_());\n",
  "  sizeBarPadding_();   // the chip's text sets how far the bar wraps\n",
  "}\n",
  "\n",
  "/* Joint review PJ16 (PJ2-320PX-BAR-TALLER-THAN-PADDING): the scroll padding\n",
  "   follows the bar's measured height, so a control that keyboard focus brings\n",
  "   into view is never under the bar, however far the bar wraps. Measured on\n",
  "   load, when the mode chip is painted, on resize, and whenever the bar\n",
  "   changes size where the browser has a ResizeObserver. */\n",
  "function sizeBarPadding_(){\n",
  "  try {\n",
  "    var bar = document.querySelector('.bar');\n",
  "    var h = bar ? Math.ceil(bar.getBoundingClientRect().height) : 0;\n",
  "    if (h > 0) document.documentElement.style.setProperty('--bar-pad', (h + 12) + 'px');\n",
  "  } catch (e) {}\n",
  "}\n",
  "function watchBarPadding_(){\n",
  "  try {\n",
  "    sizeBarPadding_();\n",
  "    if (window.addEventListener) window.addEventListener('resize', sizeBarPadding_);\n",
  "    var bar = document.querySelector('.bar');\n",
  "    if (bar && typeof ResizeObserver === 'function') new ResizeObserver(function(){ sizeBa",
  "rPadding_(); }).observe(bar);\n",
  "  } catch (e) {}\n",
  "}\n",
  "\n",
  "/* The strip under the bar, outside the screen itself: filling it never\n",
  "   repaints the screen, so nothing typed on it is lost. It is empty when the\n",
  "   screen itself says what is wrong (a tracker that cannot be read, \"Could\n",
  "   not refresh\"). */\n",
  "function showNotice_(h){ var n = el('notice'); if (n) n.innerHTML = h || ''; }\n",
  "function stripHtml_(){ return (BOOT.error || S.screen === 'refreshFailed') ? '' : noticeHt",
  "ml_(); }\n",
  "function noticeHtml_(){\n",
  "  if (!S.stale){\n",
  "    // \"Desk updated\" belongs to the screen it was said on (S.updatedOn).\n",
  "    if (S.updatedOn && S.updatedOn === S.screen)\n",
  "      return '<div class=\"note n-info\"><b>Desk updated</b>The desk was read again while th",
  "is screen was open, '+\n",
  "        'so what is on it may be from before.'+\n",
  "        '<button type=\"button\" class=\"more\" style=\"margin:10px 0 0\" onclick=\"S.updatedOn=\\",
  "'\\';S.screen=\\'main\\';render()\">'+\n",
  "        'Show the desk as it is now</button></div>';\n",
  "    S.updatedOn = '';\n",
  "    return '';\n",
  "  }\n",
  "  /* Out of date. The failure is said as what it was: earlier, after some\n",
  "     other change - not this press - or, after Read the desk again was\n",
  "     pressed and did not work either, as just now. Once a write has been\n",
  "     held (writeBlocked_) the note says it was not sent and that what was\n",
  "     typed is still there, while the screen it was held on is up\n",
  "     (heldHere_, review5 UI 4). Once that form has been left, what was typed\n",
  "     on it is gone - only a coaching note is kept, as the trainee's draft -\n",
  "     so the note says so instead of that nothing typed is lost (review6 UI 3).\n",
  "     The note names the button it offers, as that button is labelled\n",
  "     (review4 UI 5). */\n",
  "  var why = S.staleWhy ? ' ('+esc(String(S.staleWhy).replace(/[.\\s]+$/, ''))+')' : '';\n",
  "  var failed = S.staleNow ? 'Reading the desk again did not work'+why\n",
  "                          : 'Earlier, the desk could not be read again'+why;\n",
  "  var reading = readingDesk_(), held = heldHere_();\n",
  "  var left = !held && !!S.blockedTry && !keepsTyping_(S.blockedTry.screen);\n",
  "  var act = reading ? 'Reading the desk again now…'\n",
  "    : S.busy ? 'A change is still being sent; the desk is read again when it is answered.'",
  "\n",
  "    : 'Press Read the desk again'+(held ? ', then send it again if it is still needed.' : ",
  "'.');\n",
  "  return '<div class=\"note n-warn\"><b>Out of date</b>'+\n",
  "    (held\n",
  "      ? 'What you just asked for was not sent, and what you typed is still here. '+failed+",
  "\n",
  "        ', so this screen may be out of date. '\n",
  "      : failed+'. What is on screen may be out of date, so changes are paused until the de",
  "sk has been '+\n",
  "        'read. '+(left ? 'What you typed on the form you left was not kept. ' : 'Nothing y",
  "ou have typed is lost. '))+act+\n",
  "    '<button type=\"button\" class=\"more\" id=\"read-again\" style=\"margin:10px 0 0\" onclick=\"r",
  "eadDeskAgain()\"'+\n",
  "    (reading ? ' disabled>Reading the desk…' : (S.busy ? ' disabled' : '')+'>Read the desk",
  " again')+'</button></div>';\n",
  "}\n",
  "\n",
  "/* The footer. \"Invented people\" is said only where it is true: STAGING on the\n",
  "   remembered sandbox (isPractice). STAGING pointed at any other book is read\n",
  "   only on the server because that book may be the real tracker, so the footer\n",
  "   says so and makes no claim about who is in it. With the tracker unreadable\n",
  "   the page cannot tell which book it is, so it says only that it is read only. */\n",
  "function footHtml_(){\n",
  "  var who = 'Signed in as ' + esc(BOOT.viewer.email || 'unknown') + ' &middot; ' + esc(BOO",
  "T.version);\n",
  "  if (BOOT.mode !== 'STAGING') return who;\n",
  "  if (isPractice()) return 'Staging sandbox. Invented people. Nothing here is a personnel ",
  "record.';\n",
  "  return (BOOT.error\n",
  "    ? 'Staging mode, read only while the tracker cannot be read.'\n",
  "    : 'Staging mode, but not pointed at the staging sandbox, so read only. The records sho",
  "wn may be real.') +\n",
  "    ' &middot; ' + who;\n",
  "}\n",
  "\n",
  "/* ---------------- the tracker itself cannot be read ----------------\n",
  "   The server says why in BOOT.error and which case it is in BOOT.errorCode.\n",
  "   Nothing else is painted: an empty desk, a row of zeros, or \"you are not on\n",
  "   the roster\" would each be a false statement about a book nobody can read. */\n",
  "function bookErrorKind(code, msg){\n",
  "  var c = String(code || '').toUpperCase();\n",
  "  if (c === 'BOOK_TRASHED' || c === 'BOOK_UNAVAILABLE' || c === 'NOT_CONFIGURED' ||\n",
  "      c === 'NOT_A_TRACKER') return c;\n",
  "  // A server older than the code still says it in words.\n",
  "  var m = String(msg || '');\n",
  "  if (/drive trash|in the trash/i.test(m)) return 'BOOK_TRASHED';\n",
  "  if (/opened, but it has no .* tab/i.test(m)) return 'NOT_A_TRACKER';\n",
  "  if (/not pointed at a spreadsheet/i.test(m)) return 'NOT_CONFIGURED';\n",
  "  if (/tracker spreadsheet cannot be opened/i.test(m)) return 'BOOK_UNAVAILABLE';\n",
  "  return '';\n",
  "}\n",
  "function paintBookError(){\n",
  "  var kind = bookErrorKind(BOOT.errorCode, BOOT.error);\n",
  "  var title = 'Something went wrong', what = '', fix = '';\n",
  "  if (kind === 'BOOK_TRASHED'){\n",
  "    title = 'The tracker is in the Drive trash';\n",
  "    what = 'The tracker spreadsheet this portal reads has been moved to the Google Drive t",
  "rash. '+\n",
  "      'Nothing in it can be treated as current, so nothing is shown.';\n",
  "    fix = 'The owner of the tracker restores it: open Google Drive, go to <strong>Trash</s",
  "trong>, '+\n",
  "      'find the tracker spreadsheet and choose <strong>Restore</strong>. Drive deletes tra",
  "shed files for good '+\n",
  "      'after about 30 days. Then press Try again.';\n",
  "  } else if (kind === 'BOOK_UNAVAILABLE'){\n",
  "    title = 'The tracker cannot be opened';\n",
  "    what = 'Field Training could not open the tracker spreadsheet. It may have been delete",
  "d, '+\n",
  "      'or its sharing changed.';\n",
  "    fix = 'Tell the owner of this portal. They check in Google Drive that the tracker stil",
  "l exists '+\n",
  "      'and is shared with the account the portal runs as, then press Try again.';\n",
  "  } else if (kind === 'NOT_A_TRACKER'){\n",
  "    title = 'The portal is not pointed at the tracker';\n",
  "    what = 'The spreadsheet this portal reads opened, but it is missing a tab every screen",
  " starts from '+\n",
  "      '(01 TRAINEE MASTER or 22 FTO ROSTER), or the column names on row 4 of that tab cann",
  "ot be read. '+\n",
  "      'Either it is a different spreadsheet, or that tab was renamed, deleted or rearrange",
  "d. Showing an '+\n",
  "      'empty programme would be wrong, so nothing is shown and nothing can be saved.';\n",
  "    fix = 'Tell the owner of this portal. They put the tab back under its exact name, or i",
  "ts title and '+\n",
  "      'header rows back where they were (File &gt; Version history can restore them), or p",
  "oint the portal '+\n",
  "      'at the tracker, as the details below say, then press Try again.';\n",
  "  } else if (kind === 'NOT_CONFIGURED'){\n",
  "    title = 'Field Training is not connected to a tracker';\n",
  "    what = 'This portal has not been pointed at a tracker spreadsheet, so there is nothing",
  " it can show.';\n",
  "    fix = 'The owner of this portal sets the tracker in the Apps Script editor, as the det",
  "ails '+\n",
  "      'below say, then presses Try again.';\n",
  "  }\n",
  "  var h = hero('Field Training', title,\n",
  "    kind ? 'Nothing is shown until this is fixed. An empty desk here would be wrong.' : ''",
  ");\n",
  "  if (kind){\n",
  "    h += '<div class=\"note n-stop\"><b>What is wrong</b>'+what+'</div>'+\n",
  "         '<div class=\"note n-info\"><b>How to fix it</b>'+fix+'</div>'+\n",
  "         '<div class=\"note\"><b>Details</b>'+esc(BOOT.error)+'</div>';\n",
  "  } else {\n",
  "    h += '<div class=\"note n-stop\"><b>Error</b>'+esc(BOOT.error)+'</div>';\n",
  "  }\n",
  "  h += '<button class=\"btn\" onclick=\"startLine()\">Try again</button>';\n",
  "  return paint(h);\n",
  "}\n",
  "\n",
  "/* ---------------- trainee — My Line ---------------- */\n",
  "function phaseTrackHtml(phase){\n",
  "  var cur = 1;\n",
  "  var m = String(phase||'').match(/(\\d)/);\n",
  "  if (m) cur = Number(m[1]);\n",
  "  var names = ['Phase 1','Phase 2','Phase 3','Phase 4'];\n",
  "  var h = '<div class=\"phase-track\">';\n",
  "  for (var i=1;i<=4;i++){\n",
  "    var cls = i < cur ? 'on' : (i === cur ? 'now' : '');\n",
  "    h += '<div class=\"p\"><div class=\"pip '+cls+'\"></div><div class=\"lab'+(i<=cur?' on':'')",
  "+'\">'+names[i-1]+'</div></div>';\n",
  "  }\n",
  "  return h + '</div>';\n",
  "}\n",
  "function barsHtml(bars, colorVar){\n",
  "  if (!bars || !bars.length) return '';\n",
  "  var fill = colorVar || 'var(--emt)';\n",
  "  var h = '<div class=\"bars4\">';\n",
  "  bars.forEach(function(b){\n",
  "    var need = Math.max(1, Number(b.need)||1);\n",
  "    var have = Math.max(0, Number(b.have)||0);\n",
  "    var cells = '';\n",
  "    for (var i=0;i<need;i++) cells += '<i class=\"'+(i<have?'on':'')+'\" style=\"'+(i<have?'b",
  "ackground:'+fill:'')+'\"></i>';\n",
  "    h += '<div><div class=\"seg\">'+cells+'</div>'+\n",
  "         '<div class=\"have\">'+have+'<span>/'+need+'</span></div>'+\n",
  "         '<div class=\"bl\">'+esc(b.label)+'</div></div>';\n",
  "  });\n",
  "  return h + '</div>';\n",
  "}\n",
  "function skillBars(s){\n",
  "  if (s.bars && s.bars.length) return s.bars;\n",
  "  return [\n",
  "    { label: 'Successful', have: Number(s.successful)||0, need: 3 },\n",
  "    { label: 'Independent', have: Number(s.independent)||0, need: 2 },\n",
  "    { label: 'Dates', have: Number(s.distinctDates)||0, need: 2 },\n",
  "    { label: 'FTOs', have: Number(s.distinctFtos)||0, need: 2 }\n",
  "  ];\n",
  "}\n",
  "function clockHtml(hoursLeft, pct){\n",
  "  var color = hoursLeft <= 12 ? 'var(--stop)' : (hoursLeft <= 36 ? 'var(--warn)' : 'var(--",
  "ok)');\n",
  "  var r = 22, c = 2*Math.PI*r;\n",
  "  var dash = Math.max(0, Math.min(c, c * ((pct||0)/100)));\n",
  "  return '<div class=\"clock\"><svg width=\"52\" height=\"52\" viewBox=\"0 0 52 52\">'+\n",
  "    '<circle cx=\"26\" cy=\"26\" r=\"22\" fill=\"none\" stroke=\"var(--line)\" stroke-width=\"4\"/>'+\n",
  "    '<circle cx=\"26\" cy=\"26\" r=\"22\" fill=\"none\" stroke=\"'+color+'\" stroke-width=\"4\" stroke",
  "-linecap=\"round\" '+\n",
  "    'stroke-dasharray=\"'+dash+' '+c+'\" transform=\"rotate(-90 26 26)\"/></svg>'+\n",
  "    '<div class=\"nums\"><b style=\"color:'+color+'\">'+esc(String(hoursLeft))+'</b><span>hrs<",
  "/span></div></div>';\n",
  "}\n",
  "\n",
  "/* Rule K1 (Phase 3b I1): a name on more than one active 01 TRAINEE MASTER\n",
  "   row. The trainee, an FTO and a supervisor see the notice and nothing of\n",
  "   either enrolment; the Training Division and the Medical Director see the\n",
  "   record under the caution. Both are the server's own words, in a red note. */\n",
  "function k1NoticeHtml_(text, name){\n",
  "  return '<div class=\"note n-stop\" data-k1=\"notice\" role=\"alert\"><b>'+\n",
  "    (name ? esc(name)+' &middot; ' : '')+'Record held back</b>'+esc(text||'')+'</div>';\n",
  "}\n",
  "function k1CautionHtml_(text, rowNote){\n",
  "  return text ? '<div class=\"note n-stop\" data-k1=\"caution\" role=\"alert\"><b>Two people, on",
  "e name</b>'+\n",
  "    esc(text)+(rowNote ? ' <span data-k1=\"row\">'+esc(rowNote)+'</span>' : '')+'</div>' : '",
  "';\n",
  "}\n",
  "function paintTrainee(d){\n",
  "  if (d.error) return paint(hero('', 'No record', '')+noticeRow(d.warnings)+\n",
  "    '<div class=\"note n-stop\"><b>Not found</b>'+esc(d.error)+'</div>');\n",
  "  if (d.ambiguous) return paint(hero('My Line', d.name, '')+noticeRow(d.warnings)+k1Notice",
  "Html_(d.notice));\n",
  "  var h = hero('My Line', d.name,\n",
  "    lvlChip(d.levelKey,d.level)+' &nbsp; '+esc(d.phase||'no phase set'));\n",
  "  h += noticeRow(d.warnings);\n",
  "\n",
  "  h += '<div class=\"panel\">'+\n",
  "       '<div class=\"lab\">Where you are</div>'+\n",
  "       '<div style=\"display:flex;align-items:baseline;gap:9px\">'+\n",
  "       '<div class=\"big\" style=\"font-size:1.85rem\">'+(esc(d.phase)||'Phase ?')+'</div>'+\n",
  "       (d.dayInPhase!=null ? '<div class=\"mono\" style=\"color:var(--ink-3)\">day '+d.dayInPh",
  "ase+'</div>' : '')+\n",
  "       '</div>'+\n",
  "       phaseTrackHtml(d.phase)+\n",
  "       '<div class=\"stats\">'+\n",
  "       '<div><div class=\"n\">'+esc(String(d.evalCount||0))+'</div><div class=\"l\">shifts eva",
  "luated</div></div>'+\n",
  "       '<div><div class=\"n\">'+(d.evalAvg!=null?esc(String(d.evalAvg)):'—')+'</div><div cla",
  "ss=\"l\">average</div></div>'+\n",
  "       // Joint review UI-PRE-1: 05 SKILLS PROGRESS not read is \"Not read\", never 0.\n",
  "       (d.skillsUnread\n",
  "         ? '<div><div class=\"n\" style=\"font-size:1.1rem;color:var(--warn)\">Not read</div><",
  "div class=\"l\">skills signed off</div></div>'\n",
  "         : '<div><div class=\"n\" style=\"color:var(--ok)\">'+esc(String(d.signed))+'</div><di",
  "v class=\"l\">skills signed off</div></div>')+\n",
  "       '</div></div>';\n",
  "  if (d.skillsUnread) h += '<div class=\"note n-warn\"><b>Skills not read</b>'+esc(d.skillsU",
  "nread)+'</div>';\n",
  "\n",
  "  var moves = d.nextMoves || [];\n",
  "  var ackOffered = {};\n",
  "  if (moves.length){\n",
  "    h += sec('Waiting on you', moves.length);\n",
  "    moves.forEach(function(m){\n",
  "      var cls = m.urgency==='due'?'due':(m.urgency==='ok'?'ok':'');\n",
  "      h += '<div class=\"move '+cls+'\"><div class=\"bd\"><div class=\"h\">'+esc(m.title)+'</div",
  ">'+\n",
  "           '<div class=\"m\">'+esc(m.blurb||'')+'</div>'+\n",
  "           (m.action==='ack' && !canWrite() ? '<div class=\"m\">'+esc(readOnlyWhy_('acknowle",
  "dge it here'))+'</div>' : '')+'</div>';\n",
  "      if (m.action==='ack' && canWrite() && m.row){\n",
  "        ackOffered[String(m.row)] = true;\n",
  "        h += '<button class=\"go-btn\" onclick=\"ack('+Number(m.row)+',this)\">Got it</button>",
  "';\n",
  "      } else if (m.action==='reflect' && isPractice()){\n",
  "        h += '<button class=\"go-btn\" onclick=\"S.screen=\\'reflect\\';render()\">File it</butt",
  "on>';\n",
  "      }\n",
  "      h += '</div>';\n",
  "    });\n",
  "  }\n",
  "  h += formCards(d.forms);\n",
  "  (d.coaching||[]).forEach(function(c){\n",
  "    // One note, one button: a note already offered as a \"Got it\" move above\n",
  "    // is not offered again as a card (two buttons, two acknowledgements).\n",
  "    if (canWrite() && !c.book && !ackOffered[String(c.row)]){\n",
  "      h += '<button class=\"card act\"'+spine('soon')+' onclick=\"ack('+Number(c.row)+',this)",
  "\">'+\n",
  "           '<span class=\"bd\"><span class=\"h\">Coaching from '+esc(c.from)+'</span>'+\n",
  "           '<span class=\"m\">'+esc(c.text)+'</span></span><span class=\"go\">&rsaquo;</span><",
  "/button>';\n",
  "    }\n",
  "  });\n",
  "\n",
  "  if (d.skills && d.skills.length){\n",
  "    var withDiv = [], building = [], done = [];\n",
  "    d.skills.forEach(function(s){\n",
  "      if (s.signed) done.push(s);\n",
  "      else if (s.readiness === 'READY FOR VALIDATION') withDiv.push(s);\n",
  "      else building.push(s);\n",
  "    });\n",
  "    h += sec('What each skill still needs', d.skills.length);\n",
  "    h += '<p class=\"sub\">Four bars each. All four full and it goes to Training Division.</",
  "p>';\n",
  "    withDiv.concat(building).slice(0,8).forEach(function(s){\n",
  "      var tag = s.readiness === 'READY FOR VALIDATION' ? 'With Division' : (s.readiness ||",
  " 'Building');\n",
  "      var tagCls = s.readiness === 'READY FOR VALIDATION' ? 'c-warn' : 'c-mute';\n",
  "      h += '<div class=\"card\"><div class=\"hd\"><span class=\"h\" style=\"font-size:1rem\">'+esc",
  "(s.skill)+'</span>'+\n",
  "           '<span class=\"chip '+tagCls+'\">'+esc(tag)+'</span></div>'+\n",
  "           barsHtml(skillBars(s), 'var(--'+esc(d.levelKey||'emt')+')')+'</div>';\n",
  "    });\n",
  "    if (done.length) h += '<p class=\"sub\">'+done.length+' already signed off.</p>';\n",
  "  }\n",
  "\n",
  "  h += sec('Your chart');\n",
  "  h += freshRow(d.freshness);\n",
  "  h += '<div class=\"panel\">'+\n",
  "       kv('Training officer', d.fto || 'not assigned')+\n",
  "       kv('Phase started', d.phaseStart || 'not set')+\n",
  "       kv('Last evaluation', d.lastEval)+'</div>';\n",
  "  h += '<button class=\"card act\" onclick=\"openRecord('+jsStr(d.name)+')\">'+\n",
  "       '<span class=\"bd\"><span class=\"h\">My whole record</span>'+\n",
  "       '<span class=\"m\">Everything ever submitted about you, newest first.</span></span>'+",
  "\n",
  "       '<span class=\"go\">&rsaquo;</span></button>';\n",
  "  h += '<div class=\"next\"><b>What happens next</b>Anything you file goes to your training ",
  "officer and the Training Division. Nobody else sees it.</div>';\n",
  "  paint(h);\n",
  "}\n",
  "function kv(k,v){ return '<div class=\"kv\"><span class=\"k\">'+esc(k)+'</span><span class=\"v\"",
  ">'+v+'</span></div>'; }\n",
  "\n",
  "/* Three modes, and only one of them means \"you are looking at the real thing\n",
  "   and it does not work\". STAGING is practice; LIVE is the real tracker doing\n",
  "   its job; PRODUCTION is the real tracker, read only.\n",
  "\n",
  "   Anything that would put a value in a cell the portal cannot write is not\n",
  "   offered at all rather than offered and then refused, because a button that\n",
  "   throws when you press it is worse than no button.\n",
  "\n",
  "   The mode name alone is not the answer: STAGING pointed at any book other\n",
  "   than the remembered sandbox is read only on the server. So the server says\n",
  "   (BOOT.mayWrite, kept current by every refreshV1), and the mode is only the\n",
  "   fallback for a server too old to say. */\n",
  "function canWrite(){\n",
  "  if (typeof BOOT.mayWrite === 'boolean') return BOOT.mayWrite;\n",
  "  return BOOT.mode === 'STAGING' || BOOT.mode === 'LIVE';\n",
  "}\n",
  "\n",
  "/* Made-up people, in a spreadsheet nobody's career depends on. Anything that\n",
  "   would put a second writer into a tab the forms own is offered here and\n",
  "   nowhere else - and only while the server would accept the write. */\n",
  "function isPractice(){ return BOOT.mode === 'STAGING' && canWrite(); }\n",
  "\n",
  "/* Why a write is not offered, in one line. \"Switch to LIVE\" is the advice\n",
  "   only when the mode is why; when the server says no in STAGING (pointed at\n",
  "   a book that is not the sandbox) or LIVE, that advice would be wrong. */\n",
  "function readOnlyWhy_(what){\n",
  "  if (BOOT.mode === 'STAGING' || BOOT.mode === 'LIVE')\n",
  "    return 'Read only — the server is not accepting writes from this portal, so you cannot",
  " '+what+'.';\n",
  "  return 'Read only — switch to LIVE to '+what+'.';\n",
  "}\n",
  "\n",
  "/* What one refreshV1 answer says about writes: its mayWrite when it gives a\n",
  "   boolean, otherwise nothing, so canWrite() falls back to the mode it gave. */\n",
  "function takeMayWrite_(r){\n",
  "  if (r && typeof r.mayWrite === 'boolean') BOOT.mayWrite = r.mayWrite;\n",
  "  else delete BOOT.mayWrite;\n",
  "}\n",
  "\n",
  "/* A form card. The person sees a task, not a form: the registry has already\n",
  "   picked which of the nine it is and filled in the names it knows. */\n",
  "function formCards(list){\n",
  "  var h = '';\n",
  "  (list||[]).forEach(function(f){\n",
  "    if (f.live && f.url){\n",
  "      h += '<a class=\"card act\"'+spine(f.urgent?'due':'')+\n",
  "        ' href=\"'+esc(f.url)+'\" target=\"_blank\" rel=\"noopener\">'+\n",
  "        '<span class=\"bd\"><span class=\"h\">'+esc(f.title)+'</span>'+\n",
  "        '<span class=\"m\">'+esc(f.blurb)+'</span></span><span class=\"go\">&rsaquo;</span></a",
  ">';\n",
  "    } else {\n",
  "      h += '<div class=\"card\"><div class=\"h\">'+esc(f.title)+'</div>'+\n",
  "        '<div class=\"m\">'+esc(f.blurb)+'</div>'+\n",
  "        '<div class=\"flag\" style=\"--accent:var(--warn)\">Form links are switched off in thi",
  "s mode.</div></div>';\n",
  "    }\n",
  "  });\n",
  "  return h;\n",
  "}\n",
  "\n",
  "function paintReflect(){\n",
  "  paint(hero('In your own words', 'Weekly reflection', 'No length limit. Nobody edits it.'",
  ")+\n",
  "    '<button class=\"back\" onclick=\"S.screen=\\'main\\';render()\">&larr; Back</button>'+\n",
  "    '<div class=\"panel\"><div class=\"lab\">What went well</div><textarea id=\"q1\" oninput=\"sy",
  "ncReflectBtn()\"></textarea></div>'+\n",
  "    '<div class=\"panel\"><div class=\"lab\">What was hard</div><textarea id=\"q2\" oninput=\"syn",
  "cReflectBtn()\"></textarea></div>'+\n",
  "    '<div class=\"panel\"><div class=\"lab\">What I want to work on</div><textarea id=\"q3\" oni",
  "nput=\"syncReflectBtn()\"></textarea></div>'+\n",
  "    '<button class=\"btn\" id=\"send\" disabled onclick=\"sendReflection()\">Submit reflection</",
  "button>'+\n",
  "    '<div class=\"next\">Write something in at least one box to submit.</div>');\n",
  "  syncReflectBtn();\n",
  "}\n",
  "function reflectionText_(){\n",
  "  return { wentWell: (el('q1') && el('q1').value) || '', wasHard: (el('q2') && el('q2').va",
  "lue) || '',\n",
  "           workOn: (el('q3') && el('q3').value) || '' };\n",
  "}\n",
  "function reflectionEmpty_(r){\n",
  "  return !String(r.wentWell).trim() && !String(r.wasHard).trim() && !String(r.workOn).trim",
  "();\n",
  "}\n",
  "function syncReflectBtn(){\n",
  "  if (el('send')) el('send').disabled = sendHeld_() || reflectionEmpty_(reflectionText_())",
  ";\n",
  "}\n",
  "function sendReflection(){\n",
  "  if (writeBlocked_()) return;\n",
  "  var words = reflectionText_();\n",
  "  if (reflectionEmpty_(words)) { syncReflectBtn(); return; }\n",
  "  var w = beginWrite_();\n",
  "  var b = el('send'); b.disabled = true; b.textContent = 'Sending…';\n",
  "  var wid = writeIdFor_('reflection', words);\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      endWrite_();\n",
  "      writeIdSpent_('reflection');\n",
  "      // Sent before and on file already (rule W): said, and nothing new to show.\n",
  "      if (r && r.duplicate){\n",
  "        alert((r.message) || ALREADY_SAVED_);\n",
  "        return reload({ from: w });\n",
  "      }\n",
  "      // Gone on to a screen that may hold something typed: say it, and read the desk unde",
  "rneath.\n",
  "      if (movedOn_(w) && S.screen !== 'main'){\n",
  "        alert('Your reflection was filed'+(r && r.ref ? ' as '+r.ref : '')+'.');\n",
  "        return reload({ from: w });\n",
  "      }\n",
  "      S.ctx=r; S.screen='receipt'; render();\n",
  "    })\n",
  "    .withFailureHandler(function(e){ endWrite_(); b.textContent='Submit reflection'; syncR",
  "eflectBtn();\n",
  "      alert((e && e.message) || e); })\n",
  "    .submitReflectionV1(words, wid);\n",
  "}\n",
  "function paintReceipt(){\n",
  "  var r = S.ctx || {};\n",
  "  paint(hero('Filed', 'Submitted', 'Saved as '+esc(r.ref||''))+\n",
  "    '<div class=\"note n-ok\"><b>Recorded</b>Nothing about it can be edited by anyone.</div>",
  "'+\n",
  "    '<div class=\"panel\">'+kv('Went to','Your training officer')+\n",
  "    kv('Visible to','You, your FTO, the Training Division')+\n",
  "    kv('Stored in','Your training record')+'</div>'+\n",
  "    '<div class=\"next\"><b>What happens next</b>Your FTO reads it before your next shift.</",
  "div>'+\n",
  "    '<button class=\"btn\" onclick=\"reload({saved:true})\">Back to my record</button>');\n",
  "}\n",
  "/* \"Got it\" on a coaching note. One acknowledgement per tap, however many\n",
  "   taps: the button says Saving and stays disabled until the server answers;\n",
  "   a failure puts it back so it can be tried again. */\n",
  "function ack(row, btn){\n",
  "  if (writeBlocked_()) return;\n",
  "  var w = beginWrite_();\n",
  "  var restore = function(){};\n",
  "  if (btn){\n",
  "    // A card carries markup, a plain button only text; put back whichever it had.\n",
  "    var asHtml = typeof btn.innerHTML === 'string';\n",
  "    var before = asHtml ? btn.innerHTML : btn.textContent;\n",
  "    restore = function(){\n",
  "      if (asHtml) btn.innerHTML = before; else btn.textContent = before;\n",
  "      btn.disabled = false;\n",
  "    };\n",
  "    btn.disabled = true; btn.textContent = 'Saving…';\n",
  "  }\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(){ endWrite_(); reload({ saved: true, from: w }); })\n",
  "    .withFailureHandler(function(e){\n",
  "      endWrite_();\n",
  "      restore();\n",
  "      alert((e && e.message) || e);\n",
  "    })\n",
  "    .ackCoachingV1(row);\n",
  "}\n",
  "\n",
  "/* ---------------- fto — Tonight ---------------- */\n",
  "function paintFto(d){\n",
  "  var hot = (d.trainees||[]).filter(function(t){ return t.urgency==='due'; }).length;\n",
  "  // End-of-shift first: one job — file for whoever is overdue.\n",
  "  var h = hero('Tonight',\n",
  "    hot ? (hot === 1 ? 'One file due' : hot + ' files due') : 'Shift quiet',\n",
  "    (d.trainees||[]).length+(d.trainees.length===1?' person':' people')+' on your line'+\n",
  "    (hot ? ' &middot; <span style=\"color:var(--gold)\">start with the one below</span>' : '",
  "'));\n",
  "  h += noticeRow(d.warnings);\n",
  "  if (!d.trainees.length){\n",
  "    h += '<div class=\"note n-info\"><b>Nobody on your line</b>When Training assigns someone",
  " to you, they land here after the shift.</div>';\n",
  "    paint(h);\n",
  "    return;\n",
  "  }\n",
  "\n",
  "  var list = (d.trainees||[]).slice().sort(function(a,b){\n",
  "    // due must be 1 not 0 — (0||fallback) would demote overdue to last.\n",
  "    var rank = { due:1, soon:2 };\n",
  "    var ra = rank[a.urgency] || 9, rb = rank[b.urgency] || 9;\n",
  "    return ra - rb;\n",
  "  });\n",
  "  // Lead card: only when someone is actually overdue — not a decorative first row.\n",
  "  var lead = list[0];\n",
  "  var leadIdx = d.trainees.indexOf(lead);\n",
  "  if (lead && lead.urgency === 'due'){\n",
  "    h += '<button class=\"card act\" onclick=\"openTrainee('+leadIdx+')\"'+\n",
  "         ' style=\"--accent:var(--stop);margin-bottom:14px\">'+\n",
  "         '<span class=\"bd\"><span class=\"lab\" style=\"margin:0\">File tonight</span>'+\n",
  "         '<span class=\"h\" style=\"font-size:1.35rem\">'+esc(lead.name)+'</span>'+\n",
  "         '<span class=\"m\">'+esc(lead.phase||'')+\n",
  "         (lead.daysSinceEval<0?' · never evaluated':' · '+lead.daysSinceEval+'d since last",
  " eval')+\n",
  "         '</span><span class=\"m\">'+(d.formLinks === true ? 'Opens eval and skills with bot",
  "h names filled.'\n",
  "                                                       : 'Opens their sheet.')+'</span></s",
  "pan>'+\n",
  "         '<span class=\"go\">&rsaquo;</span></button>';\n",
  "    list = list.slice(1);\n",
  "    if (list.length) h += sec('Also on your line', list.length);\n",
  "  } else if (!hot){\n",
  "    h += '<div class=\"note n-ok\"><b>Nothing overdue</b>Tap a name if you rode with them to",
  "night anyway.</div>';\n",
  "  }\n",
  "  list.forEach(function(t){\n",
  "    var i = d.trainees.indexOf(t);\n",
  "    if (t.ambiguous){ h += k1NoticeHtml_(t.notice, t.name); return; }\n",
  "    var chip = t.urgency==='due'\n",
  "      ? '<span class=\"chip c-stop\">'+(t.daysSinceEval<0?'Never evaluated':(t.daysSinceEval",
  "+'d silent'))+'</span>'\n",
  "      : (t.urgency==='soon' ? '<span class=\"chip c-warn\">Due soon</span>' : '');\n",
  "    h += '<button class=\"card act\"'+spine(t.urgency||'')+' onclick=\"openTrainee('+i+')\">'+",
  "\n",
  "      '<span class=\"bd\">'+\n",
  "      '<span class=\"hd\"><span class=\"h\">'+esc(t.name)+'</span>'+lvlChip(t.levelKey,t.level",
  ")+chip+'</span>'+\n",
  "      '<span class=\"m\">'+esc(t.phase||'no phase')+\n",
  "      (t.dayInPhase!=null?' &middot; day '+t.dayInPhase:'')+\n",
  "      ' &middot; '+esc(String(t.evalCount||0))+' evals'+\n",
  "      (t.evalAvg!=null?' &middot; avg '+t.evalAvg:'')+'</span>'+\n",
  "      (t.setupComplete?'':'<span class=\"flag\">Setup incomplete — tell Training Division</s",
  "pan>')+\n",
  "      '</span><span class=\"go\">&rsaquo;</span></button>';\n",
  "  });\n",
  "  if (d.forms && d.forms.length) h += sec('Blank forms')+formCards(d.forms);\n",
  "  paint(h);\n",
  "}\n",
  "function openPerson(i){\n",
  "  var t = (BOOT.data.people||[])[i];\n",
  "  if (!t) return;\n",
  "  if (!t.detailLoaded) t.detailError = '';\n",
  "  S.ctx = t; S.screen = 'person'; render();\n",
  "  if (!t.detailLoaded) loadPersonDetail_(t.name, 'person', t);\n",
  "}\n",
  "function openTrainee(i){\n",
  "  var t = (BOOT.data.trainees||[])[i];\n",
  "  if (!t) return;\n",
  "  if (!t.detailLoaded) t.detailError = '';\n",
  "  S.ctx = t; S.screen = 'trainee'; render();\n",
  "  if (!t.detailLoaded) loadPersonDetail_(t.name, 'trainee', t);\n",
  "}\n",
  "/* Every sheet object for this person: the list entries and the open sheet. */\n",
  "function detailTargets_(name){\n",
  "  var out = [];\n",
  "  [BOOT.data && BOOT.data.people, BOOT.data && BOOT.data.trainees].forEach(function(list){",
  "\n",
  "    (list || []).forEach(function(p){ if (normMatch(p.name, name) && out.indexOf(p) < 0) o",
  "ut.push(p); });\n",
  "  });\n",
  "  if (S.ctx && S.ctx.name && normMatch(S.ctx.name, name) && out.indexOf(S.ctx) < 0 &&\n",
  "      (S.screen === 'person' || S.screen === 'trainee')) out.push(S.ctx);\n",
  "  return out;\n",
  "}\n",
  "function onSheetFor_(name){\n",
  "  return (S.screen === 'person' || S.screen === 'trainee') && S.ctx && normMatch(S.ctx.nam",
  "e, name);\n",
  "}\n",
  "/* Skills and forms for one person, after the sheet is already up. One request\n",
  "   per person at a time - a second person opened meanwhile gets their own -\n",
  "   and a failure is said on the sheet with a way to try again, instead of\n",
  "   \"Loading…\" for ever.\n",
  "   Rule K1 (PR6, review RV3BI-L1): an entry of a name on more than one active\n",
  "   row carries its master row; the server reads that row, and the answer goes\n",
  "   on that entry only, never on the other enrolment's. */\n",
  "function loadPersonDetail_(name, screen, entry){\n",
  "  S.detailPending = S.detailPending || {};\n",
  "  var pick = entry && entry.ambiguous && entry.masterRow ? entry : null;\n",
  "  var key = String(name || '').toLowerCase().replace(/\\s+/g, '') +\n",
  "            (pick ? '#' + pick.masterRow + '@' + (pick.masterFrom || '') : '');\n",
  "  if (S.detailPending[key]) return;\n",
  "  S.detailPending[key] = true;\n",
  "  var targets = function(nm){\n",
  "    return detailTargets_(nm).filter(function(p){\n",
  "      return !pick || p === pick || (p.masterRow === pick.masterRow && (p.masterFrom || ''",
  ") === (pick.masterFrom || ''));\n",
  "    });\n",
  "  };\n",
  "  var onDetail = function(d){\n",
  "      delete S.detailPending[key];\n",
  "      if (!d || !d.name) {\n",
  "        targets(name).forEach(function(p){ p.detailError = 'The server sent nothing back.'",
  "; });\n",
  "        if (onSheetFor_(name)) render();\n",
  "        return;\n",
  "      }\n",
  "      targets(d.name).forEach(function(p){\n",
  "        p.skills = d.skills; p.forms = d.forms; p.freshness = d.freshness;\n",
  "        p.skillsUnread = d.skillsUnread || '';\n",
  "        p.detailWarnings = Array.isArray(d.warnings) ? d.warnings : [];\n",
  "        if (d.clearance) p.clearance = d.clearance;\n",
  "        if (d.caution != null) p.caution = d.caution;\n",
  "        if (d.rowNote != null) p.rowNote = d.rowNote;\n",
  "        if (d.ambiguous) { p.ambiguous = true; p.notice = d.notice || p.notice; }\n",
  "        if (d.releaseReady != null) p.releaseReady = d.releaseReady;\n",
  "        if (d.phase4 != null) p.phase4 = d.phase4;\n",
  "        p.detailError = '';\n",
  "        p.detailLoaded = true;\n",
  "      });\n",
  "      if (onSheetFor_(d.name)) render();\n",
  "  };\n",
  "  var onDetailFailed = function(e){\n",
  "      delete S.detailPending[key];\n",
  "      var msg = (e && e.message) || String(e);\n",
  "      targets(name).forEach(function(p){ p.detailError = msg; });\n",
  "      if (onSheetFor_(name)) render();\n",
  "  };\n",
  "  if (pick) google.script.run.withSuccessHandler(onDetail).withFailureHandler(onDetailFail",
  "ed)\n",
  "    .personDetailV1(name, pick.masterRow, pick.masterFrom || '');\n",
  "  else google.script.run.withSuccessHandler(onDetail).withFailureHandler(onDetailFailed)\n",
  "    .personDetailV1(name);\n",
  "}\n",
  "function retryDetail(){\n",
  "  var t = S.ctx;\n",
  "  if (!t || !t.name) return;\n",
  "  t.detailError = '';\n",
  "  render();\n",
  "  loadPersonDetail_(t.name, S.screen, t);\n",
  "}\n",
  "function detailErrorHtml(t){\n",
  "  return '<div class=\"note n-stop\"><b>Could not load</b>Skills and forms for '+esc(t.name)",
  "+\n",
  "    ' did not load: '+esc(t.detailError)+'</div>'+\n",
  "    '<button class=\"btn ghost\" onclick=\"retryDetail()\">Try again</button>';\n",
  "}\n",
  "function paintTraineeSheet(){\n",
  "  var t = S.ctx || {};\n",
  "  if (t.ambiguous) return paint(hero('Tonight', t.name, '')+\n",
  "    '<button class=\"back\" onclick=\"S.screen=\\'main\\';render()\">&larr; Back to Tonight</but",
  "ton>'+k1NoticeHtml_(t.notice));\n",
  "  var h = hero('Tonight', t.name,\n",
  "    lvlChip(t.levelKey,t.level)+' &nbsp; '+esc(t.phase||'no phase set'))+\n",
  "    '<button class=\"back\" onclick=\"S.screen=\\'main\\';render()\">&larr; Back to Tonight</but",
  "ton>';\n",
  "  h += warningsHtml_(t.detailWarnings);\n",
  "  h += freshRow(t.freshness);\n",
  "  h += '<div class=\"panel\">'+\n",
  "       kv('Last evaluation', esc(t.lastEval))+\n",
  "       kv('Evals on file', esc(String(t.evalCount||0))+\n",
  "          (t.evalAvg!=null?' &middot; avg '+esc(String(t.evalAvg)):''))+\n",
  "       kv('Waiting on Division', esc(String(t.waitingCount||0)))+\n",
  "       kv('Setup', t.setupComplete ? '<span class=\"chip c-ok\">Complete</span>'\n",
  "                                   : '<span class=\"chip c-warn\">Incomplete</span>')+'</div",
  ">';\n",
  "  h += '<button class=\"card act\" onclick=\"openRecord('+jsStr(t.name)+')\">'+\n",
  "       '<span class=\"bd\"><span class=\"h\">Their whole record</span>'+\n",
  "       '<span class=\"m\">Every submission on file, most recent first.</span></span>'+\n",
  "       '<span class=\"go\">&rsaquo;</span></button>';\n",
  "  h += sec('File something for '+firstName(t.name));\n",
  "  if (!t.detailLoaded){\n",
  "    h += t.detailError ? detailErrorHtml(t) : '<div class=\"note n-info\"><b>Loading forms…<",
  "/b></div>';\n",
  "  } else {\n",
  "    h += (t.forms && t.forms.length)\n",
  "      ? formCards(t.forms)\n",
  "      : '<div class=\"note n-info\"><b>No forms available</b>Form links are switched off, or",
  " the registry could not reach them.</div>';\n",
  "  }\n",
  "  if (canWrite() && (BOOT.viewer.role === 'FTO' || BOOT.viewer.role === 'TRAINING_DIVISION",
  "')){\n",
  "    // The draft lives on the sheet's context, so a repaint (forms arriving,\n",
  "    // a failed save) never empties what was typed.\n",
  "    h += sec('Coaching note');\n",
  "    h += '<div class=\"panel\"><div class=\"lab\">Note for '+esc(firstName(t.name))+'</div>'+\n",
  "         '<textarea id=\"coach-note\" placeholder=\"What they need to hear. Goes on their rec",
  "ord in your name.\" '+\n",
  "         'oninput=\"syncCoachBtn()\">'+esc(t.coachDraft || '')+'</textarea></div>'+\n",
  "         '<button class=\"btn\" id=\"coach-go\" disabled onclick=\"submitCoaching('+jsStr(t.nam",
  "e)+')\">File coaching</button>';\n",
  "  }\n",
  "  h += '<div class=\"next\"><b>Where it goes</b>Straight into the tracker vault — same forms",
  ", same record. Field Training just opens the right door.</div>';\n",
  "  paint(h);\n",
  "  syncCoachBtn();\n",
  "}\n",
  "function syncCoachBtn(){\n",
  "  var why = (el('coach-note') && el('coach-note').value || '');\n",
  "  // On the sheet up, and on every entry for this trainee in the desk as it is\n",
  "  // now: after a read of the desk the sheet up is the old entry, and it is\n",
  "  // the new one that a reopened sheet is painted from (review5 UI 2).\n",
  "  if (S.ctx && S.screen === 'trainee'){\n",
  "    S.ctx.coachDraft = why;\n",
  "    detailTargets_(S.ctx.name).forEach(function(p){ p.coachDraft = why; });\n",
  "  }\n",
  "  why = why.trim();\n",
  "  if (el('coach-go')) el('coach-go').disabled = why.length < 8 || sendHeld_();\n",
  "}\n",
  "function submitCoaching(name){\n",
  "  if (writeBlocked_()) return;\n",
  "  var note = (el('coach-note') && el('coach-note').value || '').trim();\n",
  "  if (note.length < 8) { alert('Type the coaching note.'); return; }\n",
  "  var w = beginWrite_();\n",
  "  var b = el('coach-go');\n",
  "  if (b) { b.disabled = true; b.textContent = 'Saving…'; }\n",
  "  var sheet = S.ctx;\n",
  "  var wkind = 'coaching|' + name;\n",
  "  var wid = writeIdFor_(wkind, note);\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      endWrite_();\n",
  "      writeIdSpent_(wkind);\n",
  "      // Filed (or on file already, rule W): the draft is spent. Left on the\n",
  "      // sheet it would come back, pre-filled with File coaching on, if the\n",
  "      // refresh below failed.\n",
  "      clearCoachDraft_(name, sheet, note, !movedOn_(w));\n",
  "      alert((r && r.message) || (r && r.duplicate ? ALREADY_SAVED_ : 'Coaching filed.'));\n",
  "      reload({ from: w });\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      endWrite_();\n",
  "      if (b) b.textContent = 'File coaching';\n",
  "      syncCoachBtn();\n",
  "      alert(e.message||e);\n",
  "    })\n",
  "    .createCoachingV1(name, note, wid);\n",
  "}\n",
  "/* A coaching note being typed lives on the trainee's entry in the desk\n",
  "   (coachDraft, see syncCoachBtn). A read of the desk brings new entries, so\n",
  "   a note not yet filed is carried over to them: leaving the sheet after the\n",
  "   desk was read again, and coming back, does not empty it, and what is typed\n",
  "   on the kept sheet after the read goes onto them too (syncCoachBtn). A\n",
  "   filed note was cleared before its refresh (clearCoachDraft_), so it does\n",
  "   not come back. */\n",
  "function keepCoachDrafts_(before, after){\n",
  "  var drafts = [];\n",
  "  [before && before.trainees, before && before.people, S.ctx ? [S.ctx] : null].forEach(fun",
  "ction(list){\n",
  "    (list || []).forEach(function(p){ if (p && p.name && p.coachDraft) drafts.push(p); });",
  "\n",
  "  });\n",
  "  if (!drafts.length) return;\n",
  "  [after && after.trainees, after && after.people].forEach(function(list){\n",
  "    (list || []).forEach(function(p){\n",
  "      drafts.forEach(function(d){ if (p && !p.coachDraft && normMatch(p.name, d.name)) p.c",
  "oachDraft = d.coachDraft; });\n",
  "    });\n",
  "  });\n",
  "}\n",
  "/* A filed note is spent: kept, it would come back pre-filled with File\n",
  "   coaching on, and one press would file it again. Only this trainee's: the\n",
  "   sheet up now may be another's, with a note typed on it while this one was\n",
  "   being filed (review4 UI 3). On the sheet it was sent from, still up and\n",
  "   about to give way to the desk (stillThere), every draft for the trainee is\n",
  "   spent, and so is its box when it begins with the note: a keystroke there\n",
  "   would put the filed note back into the drafts. A sheet opened since may be\n",
  "   the same trainee's again (review5 UI 3): it opened showing the note being\n",
  "   sent. Wherever the FTO is, a draft or box that begins with the filed note\n",
  "   keeps only what was typed after it; anything else is a new note, and is\n",
  "   kept (review6 UI 1). */\n",
  "function clearCoachDraft_(name, sheet, note, stillThere){\n",
  "  var spend = function(d){ return stillThere ? '' : afterFiled_(d, note); };\n",
  "  var list = [sheet].concat(detailTargets_(name));\n",
  "  if (S.ctx && normMatch(S.ctx.name, name)) list.push(S.ctx);\n",
  "  list.forEach(function(p){ if (p && normMatch(p.name, name) && p.coachDraft) p.coachDraft",
  " = spend(p.coachDraft); });\n",
  "  var box = el('coach-note');\n",
  "  if (S.screen === 'trainee' && onSheetFor_(name) && box && afterFiled_(box.value, note) !",
  "== box.value){\n",
  "    box.value = spend(box.value);\n",
  "    syncCoachBtn();\n",
  "  }\n",
  "}\n",
  "/* What is left of a draft once `note` is filed: the draft itself when it does\n",
  "   not begin with the note, else only what was typed after it. */\n",
  "function afterFiled_(d, note){\n",
  "  d = String(d || '');\n",
  "  var lead = d.replace(/^\\s+/, '');\n",
  "  if (!note || lead.slice(0, note.length) !== note) return d;\n",
  "  return lead.slice(note.length).replace(/^\\s+/, '');\n",
  "}\n",
  "function submitAssign(traineeName){\n",
  "  if (writeBlocked_()) return;\n",
  "  var sel = el('asg-fto');\n",
  "  var fto = sel && sel.value ? String(sel.value).trim() : '';\n",
  "  if (!fto) { alert('Pick a training officer.'); return; }\n",
  "  var w = beginWrite_();\n",
  "  var b = el('asg-go');\n",
  "  if (b) { b.disabled = true; b.textContent = 'Saving…'; }\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      endWrite_();\n",
  "      alert((r && r.message) || 'Assigned.');\n",
  "      reload({ from: w });\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      endWrite_();\n",
  "      if (b) { b.disabled = false; b.textContent = 'Save assignment'; }\n",
  "      alert((e && e.message) || e);\n",
  "    })\n",
  "    .assignFtoV1(traineeName, fto);\n",
  "}\n",
  "function firstName(n){ return String(n||'').split(/\\s+/)[0] || 'them'; }\n",
  "\n",
  "/* ---------------- division ---------------- */\n",
  "/* Decide first. Tabs hold the rest so the phone is not one long scroll. */\n",
  "function paintDivision(d){\n",
  "  var q = d.queue || [];\n",
  "  var missingBy = Object.create(null);   // no prototype (P11): a trainee named 'toString'",
  " is an ordinary key\n",
  "  (d.incomplete||[]).forEach(function(t){ missingBy[t.name] = t.missing; });\n",
  "\n",
  "  var flagged = [], seen = [], quiet = [];\n",
  "  (d.people||[]).forEach(function(t,i){\n",
  "    if (!(t.needs || missingBy[t.name])) { quiet.push({t:t,i:i}); return; }\n",
  "    if (t.ack) seen.push({t:t,i:i}); else flagged.push({t:t,i:i});\n",
  "  });\n",
  "\n",
  "  var ready = (d.releaseReady || []).filter(function(r){\n",
  "    return (d.people||[]).some(function(p){ return p.name === r.name && p.releaseReady; })",
  ";\n",
  "  });\n",
  "  var showReady = !!(ready.length && canWrite());\n",
  "  // Ready means clearable now. Someone whose two-key release is missing an\n",
  "  // authorisation is counted, and listed, as waiting on it instead.\n",
  "  var readyNow = ready.filter(function(r){ return !keysMissing(releaseDual_(d, r)).length;",
  " });\n",
  "  var heldN = ready.length - readyNow.length;\n",
  "  var fw = d.formWaiting || {};\n",
  "  var closed = d.closedPeople || [];\n",
  "  var house = housekeeping(d);\n",
  "  var inboxN = (fw.waiting || 0) + (house ? 1 : 0);\n",
  "\n",
  "  var tab = S.divTab || 'waiting';\n",
  "  if (['waiting','moves','people','inbox','menu'].indexOf(tab) < 0) tab = 'waiting';\n",
  "\n",
  "  var sub = 'Queue clear';\n",
  "  if (q.length === 1) sub = '1 sign-off waiting';\n",
  "  else if (q.length > 1) sub = q.length + ' sign-offs waiting';\n",
  "  else if (showReady) sub = readyNow.length ? 'Ready to clear for the truck' : 'Waiting on",
  " an authorisation';\n",
  "\n",
  "  var h = hero('Division desk',\n",
  "    sub,\n",
  "    d.activeCount+' in training'+\n",
  "    (flagged.length ? ' &middot; '+flagged.length+' need a look' : '')+\n",
  "    (showReady && readyNow.length ? ' &middot; '+readyNow.length+' ready for the truck' : ",
  "'')+\n",
  "    (showReady && heldN ? ' &middot; '+heldN+' waiting on an authorisation' : ''));\n",
  "\n",
  "  if (!canWrite())\n",
  "    h += '<div class=\"note n-warn\"><b>Read only</b>'+\n",
  "         ((d.mode === 'STAGING' || d.mode === 'LIVE')\n",
  "           ? 'The server is not accepting writes from this portal right now, so sign-offs ",
  "cannot be decided from here.'\n",
  "           : 'This portal is in '+esc(d.mode)+' mode, so sign-offs cannot be decided from ",
  "here yet.')+'</div>';\n",
  "\n",
  "  h += warningsHtml_(d.warnings);\n",
  "\n",
  "  h += '<div class=\"tabs\" role=\"tablist\">'+\n",
  "    tabBtn('waiting','Decide', q.length + divOwnDecisions_(d) + divUnnamedDecisions_(d) + ",
  "divUrgentNoMasterCount_(d))+\n",
  "    tabBtn('moves','Moves', flagged.length + seen.length)+\n",
  "    tabBtn('people','People', (d.people||[]).length)+\n",
  "    tabBtn('inbox','Inbox', inboxN)+\n",
  "    tabBtn('menu','Menu')+\n",
  "    '</div>';\n",
  "\n",
  "  h += '<div class=\"pane\">';\n",
  "  if (tab === 'waiting') h += paintDivWaiting_(d, q, ready, showReady);\n",
  "  else if (tab === 'moves') h += paintDivMoves_(flagged, seen, missingBy);\n",
  "  else if (tab === 'people') h += paintDivPeople_(d, quiet);\n",
  "  else if (tab === 'inbox') h += paintDivInbox_(d, fw, house);\n",
  "  else h += paintDivMenu_(d, closed);\n",
  "  h += '</div>';\n",
  "\n",
  "  paint(h);\n",
  "}\n",
  "\n",
  "function tabBtn(id, label, n){\n",
  "  var on = (S.divTab || 'waiting') === id ? ' on' : '';\n",
  "  return '<button type=\"button\" role=\"tab\" class=\"'+on+'\" onclick=\"setDivTab('+jsStr(id)+'",
  ")\">'+\n",
  "    esc(label)+(n ? '<span class=\"ct\">'+esc(String(n))+'</span>' : '')+'</button>';\n",
  "}\n",
  "\n",
  "function setDivTab(id){\n",
  "  S.divTab = id || 'waiting';\n",
  "  S.screen = 'main';\n",
  "  render();\n",
  "  try { window.scrollTo(0, 0); } catch (e) {}\n",
  "  if (S.divTab === 'inbox') ensureDivisionInbox_();\n",
  "}\n",
  "\n",
  "function ensureDivisionInbox_(){\n",
  "  if (!BOOT.data || BOOT.data.inboxLoaded || S.inboxBusy) return;\n",
  "  S.inboxBusy = true;\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(inbox){\n",
  "      S.inboxBusy = false;\n",
  "      if (!inbox) return;\n",
  "      BOOT.data.inboxLoaded = true;\n",
  "      BOOT.data.duplicateSubs = inbox.duplicateSubs || [];\n",
  "      BOOT.data.formWaiting = inbox.formWaiting || { waiting: 0, list: [] };\n",
  "      BOOT.data.forms = inbox.forms || [];\n",
  "      BOOT.data.retiredForms = inbox.retiredForms || [];\n",
  "      if (inbox.settleWarn){\n",
  "        BOOT.data.warnings = (BOOT.data.warnings || []).concat([inbox.settleWarn]);\n",
  "      }\n",
  "      if (S.screen === 'main') render();\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      // Said on the Inbox tab, with a way to try again - not \"Loading inbox\"\n",
  "      // for ever, and not a silent retry on every repaint.\n",
  "      S.inboxBusy = false;\n",
  "      if (BOOT.data) BOOT.data.inboxError = (e && e.message) || String(e);\n",
  "      if (S.screen === 'main' && S.divTab === 'inbox') render();\n",
  "    })\n",
  "    .divisionInboxV1();\n",
  "}\n",
  "function retryInbox(){\n",
  "  if (BOOT.data) BOOT.data.inboxError = '';\n",
  "  render();\n",
  "  ensureDivisionInbox_();\n",
  "}\n",
  "\n",
  "function paintDivWaiting_(d, q, ready, showReady){\n",
  "  var h = '';\n",
  "  if (!q.length){\n",
  "    h += (d.decisionsRead === false ? '' : divUrgentNoMasterHeadline_(d)) || divWaitingHea",
  "dline_(d);\n",
  "  } else {\n",
  "    var lead = q[0];\n",
  "    h += decisionLeadHtml(lead);\n",
  "    if (q.length > 1){\n",
  "      h += sec('Behind it', q.length - 1);\n",
  "      q.slice(1).forEach(function(x){ h += signoffCard(x); });\n",
  "    }\n",
  "    if (d.queueCount > q.length)\n",
  "      h += '<p class=\"sub\">Showing the oldest '+q.length+' of '+d.queueCount+'.</p>';\n",
  "  }\n",
  "  h += divDecisionsHtml_(d);\n",
  "  h += divUrgentNoMasterHtml_(d);\n",
  "  if (showReady){\n",
  "    var now = [], held = [];\n",
  "    ready.forEach(function(r){ (keysMissing(releaseDual_(d, r)).length ? held : now).push(",
  "r); });\n",
  "    if (now.length){\n",
  "      h += sec('Ready for the truck', now.length);\n",
  "      h += '<p class=\"sub\" style=\"margin-bottom:9px\">Phase 4 and every skill signed off. C",
  "lear them as an independent partner.</p>';\n",
  "      now.forEach(function(r){ h += readyCardHtml_(d, r); });\n",
  "    }\n",
  "    if (held.length){\n",
  "      h += sec('Waiting on an authorisation', held.length);\n",
  "      h += '<p class=\"sub\" style=\"margin-bottom:9px\">Phase 4 and every skill signed off, b",
  "ut the two-key release is not '+\n",
  "           'complete. Each authorisation is filed on the Training Decision Record form (It",
  "em type: Advancement review); '+\n",
  "           'they can be cleared once both are on file.</p>';\n",
  "      held.forEach(function(r){ h += readyCardHtml_(d, r); });\n",
  "    }\n",
  "  }\n",
  "  return h;\n",
  "}\n",
  "/* Joint review UI-PR3-1: the Decide tab's headline when no sign-off waits.\n",
  "   \"Nothing waiting\" only when 12 DECISION QUEUE was read and nothing open on\n",
  "   it is the Division's: not when the tab could not be read (\"Not known\", and\n",
  "   why), and not while a row naming no trainee is open (the Division must\n",
  "   correct it; the section counts it). Items waiting on the Medical Director\n",
  "   alone are not the Division's to decide. */\n",
  "function divWaitingHeadline_(d){\n",
  "  if (d.decisionsRead === false)\n",
  "    return '<div class=\"note n-warn\"><b>Not known</b>No sign-off is waiting, and it is not",
  " known whether a decision '+\n",
  "           'is due: '+esc(d.decisionsWhy || '12 DECISION QUEUE could not be read.')+'</div",
  ">';\n",
  "  var due = divOwnDecisions_(d) + divUnnamedDecisions_(d);\n",
  "  return '<div class=\"note n-ok\"><b>'+(due ? 'No sign-off waiting' : 'Nothing waiting')+\n",
  "         '</b>When a skill needs your call, it shows here first.'+(due ? ' The decisions d",
  "ue are below.' : '')+'</div>';\n",
  "}\n",
  "/* PR3 (check 7): the open 12 DECISION QUEUE items on the Decide tab, on the\n",
  "   Medical Director's card (mdDecisionCard). The count is the tracker's open\n",
  "   decisions (HOME); an item routed to the Medical Director is listed, read\n",
  "   only, never hidden. Nothing is painted when nothing is open. */\n",
  "function divDecisionsHtml_(d){\n",
  "  if (!Array.isArray(d.decisions)) return '';\n",
  "  var list = d.decisions;\n",
  "  var total = (d.decisionsTotal === undefined) ? list.length : d.decisionsTotal;\n",
  "  if (d.decisionsRead === false)\n",
  "    return sec('Decisions due')+'<div class=\"note n-warn\"><b>Not listed here</b>12 DECISIO",
  "N QUEUE could not be read '+\n",
  "           '(see above), so it is not known whether a decision is due.</div>';\n",
  "  if (!total) return '';\n",
  "  var own = divOwnDecisions_(d), md = divMedicalDecisions_(d), unnamed = d.decisionsUnname",
  "d || 0;\n",
  "  var h = sec('Decisions due', total)+\n",
  "    '<p class=\"sub\" style=\"margin-bottom:9px\">Open on 12 DECISION QUEUE, each with its 72-",
  "hour clock: '+\n",
  "    own+' for the Division'+(md ? ', '+md+' waiting on the Medical Director (read only her",
  "e)' : '')+\n",
  "    (unnamed ? ', '+unnamed+' naming no trainee' : '')+\n",
  "    '. A decision is recorded on the Training Decision Record form, not on this page; the ",
  "item closes when '+\n",
  "    'the tracker processes it.</p>';\n",
  "  list.forEach(function(x){ h += mdDecisionCard(x || {}, true); });\n",
  "  if (total - unnamed > list.length) h += '<p class=\"sub\">Showing '+list.length+' of '+(to",
  "tal - unnamed)+'.</p>';\n",
  "  if (unnamed)\n",
  "    h += '<p class=\"sub\">'+unnamed+(unnamed === 1 ? ' open row on 12 DECISION QUEUE names ",
  "no trainee, so it is'\n",
  "                                                : ' open rows on 12 DECISION QUEUE name no",
  " trainee, so they are')+\n",
  "         ' counted here but cannot be listed. Open the tab to see '+(unnamed === 1 ? 'it' ",
  ": 'them')+'.</p>';\n",
  "  return h;\n",
  "}\n",
  "/* Open rows on 12 DECISION QUEUE that name no trainee: counted, not listed (UI-PR3-1). */",
  "\n",
  "function divUnnamedDecisions_(d){\n",
  "  return d.decisionsRead === false ? 0 : (Number(d.decisionsUnnamed) || 0);\n",
  "}\n",
  "/* JI15 (check 7): an open urgent concern whose trainee is on no trainee master\n",
  "   (a misspelt name, or one only on a master that was left out) reached no\n",
  "   Division screen. Listed here read only, with its date and its row; open is\n",
  "   the Medical Director's rule (a resolution closes it). Nothing is painted\n",
  "   when there is none. */\n",
  "function divUrgentNoMasterHtml_(d){\n",
  "  var u = d.urgentNoMaster;\n",
  "  if (!u) return '';\n",
  "  var title = 'Open urgent concern for a name on no trainee master';\n",
  "  if (u.read === false)\n",
  "    return sec(title)+'<div class=\"note n-warn\"><b>Not listed here</b>'+esc(u.why || '04 U",
  "RGENT CONCERNS RAW could not be read.')+'</div>';\n",
  "  var list = u.list || [];\n",
  "  var total = (u.total === undefined) ? list.length : u.total;\n",
  "  if (!total) return '';\n",
  "  // JI18: 17 TRAINEE ARCHIVE could not be read (archiveNote): a name only on\n",
  "  // the archive is listed too, and the text says so instead of \"not the archive\".\n",
  "  var h = sec(title, total)+\n",
  "    '<p class=\"sub\" style=\"margin-bottom:9px\">Open on 04 URGENT CONCERNS RAW (no resolutio",
  "n recorded), for a name '+\n",
  "    'that is on no trainee master: not this spreadsheet&rsquo;s, '+(u.archiveNote ? '' : '",
  "not the archive, ')+\n",
  "    'not a listed spreadsheet that was read. No person card shows it. Read only: nothing h",
  "ere changes the row.</p>'+\n",
  "    (u.archiveNote ? '<div class=\"note n-warn\"><b>The archive was not read</b>'+esc(u.arch",
  "iveNote)+' A name that is '+\n",
  "      'only on 17 TRAINEE ARCHIVE is listed here too.</div>' : '');\n",
  "  list.forEach(function(c){\n",
  "    h += '<div class=\"card\"'+spine('due')+' data-urgent-nomaster=\"1\"><span class=\"bd\">'+\n",
  "      '<span class=\"hd\"><span class=\"h\">'+esc(c.trainee)+'</span></span>'+\n",
  "      '<span class=\"m\">'+esc(c.when)+' &middot; '+esc(c.ref)+'</span>'+\n",
  "      (c.note ? '<span class=\"flag\" style=\"--accent:var(--warn)\">'+esc(c.note)+'</span>' :",
  " '')+\n",
  "      '</span></div>';\n",
  "  });\n",
  "  if (total > list.length) h += '<p class=\"sub\">Showing '+list.length+' of '+total+'.</p>'",
  ";\n",
  "  return h;\n",
  "}\n",
  "/* JI16: the JI15 list on the Decide tab's count and headline. Each concern\n",
  "   listed is the Division's to correct, like an open 12 row naming no trainee\n",
  "   (UI-PR3-1), so it is counted; nothing is counted when 04 could not be read. */\n",
  "function divUrgentNoMasterCount_(d){\n",
  "  var u = d.urgentNoMaster;\n",
  "  if (!u || u.read === false) return 0;\n",
  "  return Number(u.total === undefined ? (u.list || []).length : u.total) || 0;\n",
  "}\n",
  "/* JI16: the headline when no sign-off waits, where the JI15 list decides it:\n",
  "   \"Not known\" when 04 could not be read (as UI-PR3-1 case A says for 12), \"No\n",
  "   sign-off waiting\" while a concern is listed below. '' otherwise, and the\n",
  "   desk's own headline stands. */\n",
  "function divUrgentNoMasterHeadline_(d){\n",
  "  var u = d.urgentNoMaster;\n",
  "  if (!u) return '';\n",
  "  if (u.read === false)\n",
  "    return '<div class=\"note n-warn\"><b>Not known</b>No sign-off is waiting, and it is not",
  " known whether an urgent '+\n",
  "           'concern for a name on no trainee master is open: '+esc(u.why || '04 URGENT CON",
  "CERNS RAW could not be read.')+'</div>';\n",
  "  if (!divUrgentNoMasterCount_(d)) return '';\n",
  "  return '<div class=\"note n-ok\"><b>No sign-off waiting</b>When a skill needs your call, i",
  "t shows here first. '+\n",
  "         'What is due is below.</div>';\n",
  "}\n",
  "/* The Division's own open decisions: the ones not waiting on the Medical\n",
  "   Director. Over every open item when the server sends the total (UI-PR3-3:\n",
  "   only 25 are listed); an older server: the listed ones. */\n",
  "function divOwnDecisions_(d){\n",
  "  if (typeof d.decisionsOwnTotal === 'number') return d.decisionsOwnTotal;\n",
  "  return (d.decisions || []).filter(function(x){ return x && x.waitingOn !== 'MEDICAL_DIRE",
  "CTOR'; }).length;\n",
  "}\n",
  "/* The open items waiting on the Medical Director, counted the same way. */\n",
  "function divMedicalDecisions_(d){\n",
  "  if (typeof d.decisionsMedicalTotal === 'number') return d.decisionsMedicalTotal;\n",
  "  return (d.decisions || []).filter(function(x){ return x && x.waitingOn === 'MEDICAL_DIRE",
  "CTOR'; }).length;\n",
  "}\n",
  "/* The two-key status for one releaseReady entry: the entry's own, else the\n",
  "   person's clearance. */\n",
  "function releaseDual_(d, r){\n",
  "  if (r && r.dualAuth) return r.dualAuth;\n",
  "  var person = null;\n",
  "  (d.people||[]).forEach(function(p){ if (p.name === r.name) person = p; });\n",
  "  return (person && person.clearance && person.clearance.dualAuth) || null;\n",
  "}\n",
  "function readyCardHtml_(d, r){\n",
  "  var idx = -1, person = null;\n",
  "  (d.people||[]).forEach(function(p,i){ if (p.name === r.name) { idx = i; person = p; } })",
  ";\n",
  "  if (idx < 0) return '';\n",
  "  var cl = (person && person.clearance) || {};\n",
  "  var warns = r.warnings || cl.warnings || [];\n",
  "  var dual = r.dualAuth || cl.dualAuth || null;\n",
  "  var missing = keysMissing(dual);\n",
  "  return '<button class=\"card act\"'+spine(missing.length ? 'soon' : 'gold')+' onclick=\"ope",
  "nPerson('+idx+')\">'+\n",
  "         '<span class=\"bd\"><span class=\"hd\"><span class=\"h\">'+esc(r.name)+'</span>'+\n",
  "         lvlChip((person&&person.levelKey), r.level)+'</span>'+\n",
  "         '<span class=\"m\">'+esc(String(r.signed||0))+' / '+esc(String(r.total||0))+\n",
  "         ' skills signed · '+(missing.length ? 'waiting on an authorisation' : 'clear for ",
  "the truck')+'</span>'+\n",
  "         cautionLines(warns)+keysLine(dual)+'</span>'+\n",
  "         '<span class=\"go\">&rsaquo;</span></button>';\n",
  "}\n",
  "\n",
  "function paintDivMoves_(flagged, seen, missingBy){\n",
  "  var h = '';\n",
  "  if (!flagged.length && !seen.length){\n",
  "    return '<div class=\"note n-ok\"><b>No open moves</b>Nobody needs a look right now.</div",
  ">';\n",
  "  }\n",
  "  if (flagged.length){\n",
  "    h += sec('Next moves', flagged.length);\n",
  "    h += '<p class=\"sub\" style=\"margin-bottom:9px\">'+(canWrite()\n",
  "      ? 'Open each one — assign an FTO, fix the record, or hold it with your words.'\n",
  "      : 'Open each one to read it. '+esc(readOnlyWhy_('assign an FTO or hold a move here')",
  "))+'</p>';\n",
  "    flagged.forEach(function(p){ h += personCard(p.t, p.i, missingBy[p.t.name]); });\n",
  "  }\n",
  "  if (seen.length){\n",
  "    h += sec('Seen, and holding', seen.length);\n",
  "    seen.forEach(function(p){ h += personCard(p.t, p.i, missingBy[p.t.name]); });\n",
  "  }\n",
  "  return h;\n",
  "}\n",
  "\n",
  "function paintDivPeople_(d, quiet){\n",
  "  var h = sec('Anyone in training', (d.people||[]).length);\n",
  "  // U4 (v5): no \"Pick a name\" over an empty list.\n",
  "  if (!(d.people||[]).length){\n",
  "    return h + '<div class=\"note n-info\"><b>Nobody in training</b>No active trainee is on ",
  "the master.</div>';\n",
  "  }\n",
  "  h += '<p class=\"sub\" style=\"margin-bottom:9px\">'+quiet.length+' of '+(d.people||[]).leng",
  "th+\n",
  "       ' have nothing outstanding. Pick a name to open their record.</p>';\n",
  "  h += picker('pick-person', 'Open a trainee\\u2026', (d.people||[]).map(function(t,i){\n",
  "    return { value: String(i),\n",
  "             label: t.name + ' \\u2014 ' + (t.phase || 'no phase set') +\n",
  "                    (t.needs ? ' \\u00b7 needs a look' : '') };\n",
  "  }), 'pickPerson');\n",
  "  // Rule S: a supervisor sees these only as a count; the names are here.\n",
  "  var noShift = d.noShift || [];\n",
  "  if (noShift.length){\n",
  "    h += sec('Shift not recorded', noShift.length);\n",
  "    h += '<div class=\"note n-warn\"><b>Not on any shift\\u2019s list</b>A shift is read from",
  " SHIFT on 01 TRAINEE MASTER, '+\n",
  "         'or else from their FTO\\u2019s SHIFT on 22 FTO ROSTER. These active trainees have",
  " neither, so supervisors see them '+\n",
  "         'only as a count.</div>';\n",
  "    noShift.forEach(function(x){\n",
  "      h += '<div class=\"card\"><div class=\"hd\"><span class=\"h\">'+esc(x.name)+'</span>'+\n",
  "           (x.level ? '<span class=\"chip c-mute\">'+esc(x.level)+'</span>' : '')+'</div>'+\n",
  "           '<div class=\"m\">'+esc(x.why || 'shift not recorded')+' &middot; '+esc(x.fto ? '",
  "FTO '+x.fto : 'no FTO')+'</div></div>';\n",
  "    });\n",
  "  }\n",
  "  return h;\n",
  "}\n",
  "\n",
  "function paintDivInbox_(d, fw, house){\n",
  "  var h = '';\n",
  "  if (!d.inboxLoaded){\n",
  "    if (d.inboxError){\n",
  "      return '<div class=\"note n-stop\"><b>The inbox could not load</b>'+esc(d.inboxError)+",
  "'</div>'+\n",
  "        '<button class=\"btn ghost\" onclick=\"retryInbox()\">Try again</button>';\n",
  "    }\n",
  "    h += '<div class=\"note n-info\"><b>Loading inbox…</b>Form responses and Settle load aft",
  "er the desk is open.</div>';\n",
  "    ensureDivisionInbox_();\n",
  "    return h;\n",
  "  }\n",
  "  if ((fw.waiting || 0) > 0){\n",
  "    h += sec('Skills log & forms waiting', fw.waiting);\n",
  "    h += '<p class=\"sub\" style=\"margin-bottom:9px\">'+\n",
  "         (fw.skillsWaiting ? fw.skillsWaiting+' look like skills logs · ' : '')+\n",
  "         (canWrite()\n",
  "           ? 'Open → clear from this desk (with a reason) or leave for tracker ingest.'\n",
  "           : 'Open one to read it. '+readOnlyWhy_('clear it from this desk')+' The tracker",
  " ingests it.')+'</p>';\n",
  "    h += picker('pick-formwait', fw.waiting+' waiting\\u2026', (fw.list||[]).map(function(x",
  ",i){\n",
  "      return { value: String(i),\n",
  "               label: (x.kind==='skills'?'Skills · ':'') + (x.trainee || 'unnamed') +\n",
  "                      ' \\u2014 ' + (x.when || x.stamp || 'no date') +\n",
  "                      (x.by ? ' \\u00b7 ' + x.by : '') };\n",
  "    }), 'pickFormWait');\n",
  "  } else {\n",
  "    h += '<div class=\"note n-ok\"><b>Inbox clear</b>No form responses waiting on the desk.<",
  "/div>';\n",
  "  }\n",
  "  // JI6: Trainee Handover Card responses are not intake, so never waiting.\n",
  "  var ho = fw.handover || {};\n",
  "  if (ho.responses){\n",
  "    h += '<p class=\"sub\" style=\"margin:9px 0\">'+esc(String(ho.responses))+' Trainee Handov",
  "er Card response'+\n",
  "         (ho.responses === 1 ? ' is' : 's are')+' not counted here: the card is e-mailed a",
  "nd its record is a '+\n",
  "         'HANDOVER CARD row on 93 ACCESS LOG'+\n",
  "         (ho.accessLog ? ' ('+esc(String(ho.logged))+' of '+esc(String(ho.responses))+' fo",
  "und there'+\n",
  "            (ho.unlogged ? '; check 93 ACCESS LOG for the rest' : '')+').' : '.')+'</p>';\n",
  "  }\n",
  "  if (house) h += sec('Settle')+house;\n",
  "  if (d.forms && d.forms.length) h += sec('File something')+formCards(d.forms);\n",
  "  return h;\n",
  "}\n",
  "\n",
  "function paintDivMenu_(d, closed){\n",
  "  var h = '<p class=\"sub\" style=\"margin-bottom:12px\">Roster, reports, and desk tools — off",
  " the main Decide screen.</p>';\n",
  "  var shareUrl = String((d && d.portalUrl) || BOOT.portalUrl || '').trim();\n",
  "  // Joint review PJ17 (PRE-320PX-MENU-SIDEWAYS): the setPortalShortAddress snippet is one",
  " unbroken\n",
  "  // monospace run, wider than a 320 px screen; it may break anywhere, as the address abov",
  "e does. So may\n",
  "  // the suggested Sites Hub address after it, the next run too wide once the snippet wrap",
  "s.\n",
  "  if (shareUrl){\n",
  "    h += sec('Portal link for the crew');\n",
  "    h += '<div class=\"panel\" style=\"margin-bottom:14px\">'+\n",
  "         '<div class=\"lab\">Hand them this address</div>'+\n",
  "         '<div class=\"mono\" style=\"word-break:break-all;font-size:.92rem;margin:6px 0 10px",
  "\">'+esc(shareUrl)+'</div>'+\n",
  "         '<button type=\"button\" class=\"btn ghost\" onclick=\"copyPortalLink('+jsStr(shareUrl",
  ")+')\">Copy link</button>'+\n",
  "         '<p class=\"sub\" style=\"margin-top:10px\">Set or change the short address in the Ap",
  "ps Script editor with '+\n",
  "         '<span class=\"mono\" style=\"overflow-wrap:anywhere\">setPortalShortAddress(\"https:/",
  "/…\")</span>. '+\n",
  "         'Suggested Sites Hub: <span style=\"overflow-wrap:anywhere\">sites.google.com/view/",
  "scemsfieldtraininghub</span></p>'+\n",
  "         '</div>';\n",
  "  } else {\n",
  "    h += '<div class=\"note n-info\" style=\"margin-bottom:14px\"><b>No short portal address y",
  "et</b>'+\n",
  "         'Deploy the web app, embed it on the Sites Hub (or a county redirect), then run '",
  "+\n",
  "         '<span class=\"mono\" style=\"overflow-wrap:anywhere\">setPortalShortAddress(\"https:/",
  "/…\")</span> in the portal project. '+\n",
  "         '<span class=\"mono\">portalAddress()</span> prints both links.</div>';\n",
  "  }\n",
  "  h += '<div class=\"menu-list\">';\n",
  "  if (d.canAddTrainee){\n",
  "    h += '<button type=\"button\" class=\"menu-row\" onclick=\"openAddTrainee()\">'+\n",
  "         '<span><span class=\"h\">Bring someone on</span><span class=\"m\">New trainee on the ",
  "master and forms</span></span>'+\n",
  "         '<span class=\"go\">&rsaquo;</span></button>';\n",
  "  }\n",
  "  if (d.canAddFto !== false && canWrite()){\n",
  "    h += '<button type=\"button\" class=\"menu-row\" onclick=\"openAddFto()\">'+\n",
  "         '<span><span class=\"h\">Add an FTO</span><span class=\"m\">Writes the tracker roster",
  " and form dropdowns</span></span>'+\n",
  "         '<span class=\"go\">&rsaquo;</span></button>';\n",
  "  }\n",
  "  if (canWrite() && BOOT.viewer.role === 'TRAINING_DIVISION'){\n",
  "    h += '<button type=\"button\" class=\"menu-row\" onclick=\"syncMatrixEvidence(this)\">'+\n",
  "         '<span><span class=\"h\">Sync matrix from evidence</span><span class=\"m\">Logged ski",
  "lls stuck IN PROGRESS</span></span>'+\n",
  "         '<span class=\"go\">&rsaquo;</span></button>';\n",
  "    h += '<button type=\"button\" class=\"menu-row\" onclick=\"refreshQueue(this)\">'+\n",
  "         '<span><span class=\"h\">Refresh sign-off queue</span><span class=\"m\">READY skills ",
  "missing from OPEN</span></span>'+\n",
  "         '<span class=\"go\">&rsaquo;</span></button>';\n",
  "  }\n",
  "  h += '</div>';\n",
  "  if (closed.length){\n",
  "    h += sec('Released — prior reports', closed.length);\n",
  "    h += '<p class=\"sub\" style=\"margin-bottom:9px\">Pull a printable report (Save as PDF fr",
  "om the print dialog).</p>';\n",
  "    h += picker('pick-closed', 'Report for a released trainee\\u2026', closed.map(function(",
  "t,i){\n",
  "      return { value: String(i),\n",
  "               label: t.name + ' \\u2014 ' + (t.status || 'Closed') +\n",
  "                      (t.level ? ' \\u00b7 ' + t.level : '') };\n",
  "    }), 'pickClosedReport');\n",
  "  }\n",
  "  h += archivedHtml_(d);\n",
  "  h += deskDetails(d);\n",
  "  return h;\n",
  "}\n",
  "\n",
  "/* 17 TRAINEE ARCHIVE, read only (acceptance check 3). Each entry opens the\n",
  "   existing record view; nothing here writes. Shown only when the server sends\n",
  "   the list. */\n",
  "function archivedHtml_(d){\n",
  "  if (!d || !Array.isArray(d.archived)) return '';\n",
  "  var list = d.archived;\n",
  "  if (!list.length){\n",
  "    return d.archivedNote ? sec('Archived')+'<div class=\"note n-info\"><b>No archive list</",
  "b>'+esc(d.archivedNote)+'</div>' : '';\n",
  "  }\n",
  "  var h = sec('Archived', list.length);\n",
  "  h += '<p class=\"sub\" style=\"margin-bottom:9px\">Read only, from 17 TRAINEE ARCHIVE. Pick ",
  "a name to open their whole record.</p>';\n",
  "  h += picker('pick-archived', 'Open an archived trainee\\u2026', list.map(function(t,i){\n",
  "    return { value: String(i),\n",
  "             label: t.name + ' \\u2014 ' + (t.finalStatus || 'no final status') +\n",
  "                    (t.level ? ' \\u00b7 ' + t.level : '') +\n",
  "                    (t.archived ? ' \\u00b7 archived ' + t.archived : '') +\n",
  "                    (t.entries > 1 ? ' \\u00b7 ' + t.entries + ' archive entries' : '') +\n",
  "                    (t.onMaster ? ' \\u00b7 also on the trainee master' : '') };\n",
  "  }), 'pickArchived');\n",
  "  return h;\n",
  "}\n",
  "\n",
  "/* Approving / returning writes a decision into the queue. Against a tracker\n",
  "   this portal cannot write, the item is shown and the decision is recorded\n",
  "   where it has always been recorded. */\n",
  "function decisionLeadHtml(q){\n",
  "  var left = (q.hoursLeft != null) ? q.hoursLeft : 72;\n",
  "  var pct = (q.clockPct != null) ? q.clockPct : 100;\n",
  "  var ready = gateReady_(q);\n",
  "  var h = '<div class=\"decision\"><div class=\"top\">'+\n",
  "    '<div style=\"width:5px;background:var(--'+esc((BOOT.data.people||[]).reduce(function(k",
  ",p){\n",
  "      return normMatch(p.name,q.trainee)?p.levelKey:k;},'gold'))+');flex:none;margin:-15px",
  " 0 0 -16px;align-self:stretch;border-radius:11px 0 0 0\"></div>'+\n",
  "    '<div class=\"body\" style=\"padding-left:12px;flex:1\">'+\n",
  "    '<div style=\"display:flex;gap:12px;align-items:flex-start\">'+\n",
  "    '<div style=\"flex:1;min-width:0\">'+\n",
  "    '<div class=\"lab\" style=\"margin:0\">'+(ready ? 'Ready for your sign-off' : gateLabel_(q",
  "))+'</div>'+\n",
  "    '<div class=\"h\" style=\"font-size:1.44rem;margin-top:2px\">'+esc(q.skill)+'</div>'+\n",
  "    '<div class=\"m\">'+esc(q.trainee)+' &middot; '+(ready ? 'ready ' : 'queued ')+esc(q.sin",
  "ce)+'</div></div>'+\n",
  "    clockHtml(left, pct)+\n",
  "    '</div>';\n",
  "  if (!ready){\n",
  "    h += '<div class=\"note n-warn\" style=\"margin-top:12px\"><b>Approval only as an override",
  "</b>'+\n",
  "         esc(gateWhy_(q))+' The evidence below is information only.</div>';\n",
  "  }\n",
  "  if (q.bars && q.bars.length){\n",
  "    h += '<div style=\"margin-top:14px;padding-top:12px;border-top:1px solid var(--line)\">'",
  "+\n",
  "         '<div class=\"lab\">Against the catalog'+(ready ? '' : ' (information only)')+'</di",
  "v>'+barsHtml(q.bars)+'</div>';\n",
  "  } else if (q.evidence){\n",
  "    h += '<div style=\"margin-top:12px;font-size:.9rem;color:var(--ink-2)\">'+esc(q.evidence",
  ")+'</div>';\n",
  "  }\n",
  "  if (q.recommend){\n",
  "    h += '<div class=\"note n-info\" style=\"margin-top:12px\"><b>FTO recommendation</b>'+esc(",
  "q.recommend)+'</div>';\n",
  "  }\n",
  "  h += '</div></div>';\n",
  "  if (canWrite() && !q.from){\n",
  "    h += '<div style=\"padding:0 16px 16px\">'+\n",
  "         '<button class=\"btn\" onclick=\"openSignoff('+q.row+','+jsStr(q.trainee)+','+\n",
  "         jsStr(q.skill)+','+jsStr(q.evidence)+','+jsStr(q.requestId||'')+')\">Decide</butto",
  "n>'+\n",
  "         '<div class=\"next\" style=\"margin-top:10px\">'+(ready\n",
  "           ? 'Type your reason on the next screen to approve or return.'\n",
  "           : 'Return it, or approve only as an override: your typed reason is stamped '+OV",
  "ERRIDE_MARKER_+'.')+\n",
  "         '</div></div>';\n",
  "  } else {\n",
  "    h += '<div style=\"padding:0 16px 16px\"><div class=\"flag\" style=\"--accent:var(--warn)\">",
  "'+\n",
  "         (q.from ? 'This row lives in '+esc(q.from)+'. Decide there.'\n",
  "                 : readOnlyWhy_('decide here'))+'</div></div>';\n",
  "  }\n",
  "  return h + '</div>';\n",
  "}\n",
  "function normMatch(a,b){\n",
  "  return String(a||'').toLowerCase().replace(/\\s+/g,'')===String(b||'').toLowerCase().repl",
  "ace(/\\s+/g,'');\n",
  "}\n",
  "function signoffCard(q){\n",
  "  var gate = gateReady_(q) ? ''\n",
  "    : '<span class=\"m\" style=\"color:var(--warn)\">'+(gateSigned_(q)\n",
  "        ? 'Already signed off on the matrix ('+esc(gateSignedWords_(q))+')'\n",
  "        : 'Not marked ready for validation'+\n",
  "          (q.matrixRow === false ? ' (not on the matrix)' : ' (matrix reads &ldquo;'+esc(q",
  ".readiness||'blank')+'&rdquo;)'))+\n",
  "      ' &middot; approval only as an override</span>';\n",
  "  if (canWrite() && !q.from){\n",
  "    return '<button class=\"card act\"'+spine('gold')+' onclick=\"openSignoff('+q.row+','+jsS",
  "tr(q.trainee)+','+\n",
  "      jsStr(q.skill)+','+jsStr(q.evidence)+','+jsStr(q.requestId||'')+')\">'+\n",
  "      '<span class=\"bd\"><span class=\"h\">'+esc(q.skill)+'</span>'+\n",
  "      '<span class=\"m\">'+esc(q.trainee)+' &middot; '+(gate ? 'queued ' : 'ready ')+esc(q.s",
  "ince)+\n",
  "      (q.hoursLeft!=null?' &middot; '+q.hoursLeft+'h left':'')+'</span>'+gate+\n",
  "      (q.evidence ? '<span class=\"m\" style=\"color:var(--ink-2)\">'+esc(short(q.evidence, 64",
  "))+'</span>' : '')+\n",
  "      '</span><span class=\"go\">&rsaquo;</span></button>';\n",
  "  }\n",
  "  return '<div class=\"card\"'+spine('soon')+'><div class=\"h\">'+esc(q.skill)+'</div>'+\n",
  "    '<div class=\"m\">'+esc(q.trainee)+' &middot; '+(gate ? 'queued ' : 'ready ')+esc(q.sinc",
  "e)+'</div>'+\n",
  "    (gate ? '<div class=\"m\">'+gate+'</div>' : '')+\n",
  "    '<div class=\"m\" style=\"margin-top:7px\">'+esc(q.evidence)+'</div>'+\n",
  "    '<div class=\"flag\" style=\"--accent:var(--warn)\">'+\n",
  "    (q.from ? 'This row is in '+esc(q.from)+', not this book. Record the decision there.'\n",
  "            : readOnlyWhy_('decide from Field Training'))+'</div></div>';\n",
  "}\n",
  "\n",
  "/* One row per person, and the row says what it wants. The index is the one\n",
  "   into BOOT.data.people, not into whichever list this card came from. */\n",
  "function personCard(t, i, missing){\n",
  "  var why = missing ? 'missing '+missing : String(t.needs || '');\n",
  "  var hard = why && urgentNeedV(why);\n",
  "  var held = !!t.ack;\n",
  "  return '<button class=\"card act\"'+spine(!why || held ? '' : (hard ? 'due' : 'soon'))+\n",
  "    ' onclick=\"openPerson('+i+')\">'+\n",
  "    '<span class=\"bd\">'+\n",
  "    '<span class=\"hd\"><span class=\"h\">'+esc(t.name)+'</span>'+lvlChip(t.levelKey,t.level)+",
  "'</span>'+\n",
  "    '<span class=\"m\">'+esc(t.phase||'no phase set')+' &middot; '+esc(short(t.fto)||'no tra",
  "ining officer')+'</span>'+\n",
  "    (why ? '<span class=\"flag\"'+(held ? ' style=\"--accent:var(--ink-3)\"' : '')+'>'+\n",
  "           esc(t.nextMove && t.nextMove.title ? t.nextMove.title : cap(why))+'</span>' : '",
  "')+\n",
  "    (held ? '<span class=\"m\">Seen '+esc(t.ack.when)+' &middot; back on the list '+\n",
  "            esc(t.ack.until)+'</span>' : '')+\n",
  "    (t.nextMove && t.nextMove.blurb && !held ? '<span class=\"m\">'+esc(t.nextMove.blurb)+'<",
  "/span>' : '')+\n",
  "    '</span><span class=\"go\">&rsaquo;</span></button>';\n",
  "}\n",
  "function urgentNeedV(w){\n",
  "  return /no one|no training officer|has left|sentence, not a name|not responding|remediat",
  "ion|concern|never evaluated/i.test(w);\n",
  "}\n",
  "function cap(s){ s = String(s==null?'':s); return s.charAt(0).toUpperCase()+s.slice(1); }\n",
  "function short(s, n){ s = String(s==null?'':s).trim(); n = n || 44;\n",
  "  return s.length > n ? s.slice(0,n)+'…' : s; }\n",
  "\n",
  "/* Data-quality and vault chores. Real, but not the job of the first screen.\n",
  "   Kept behind a quiet disclosure so Waiting on you stays human. */\n",
  "function housekeeping(d){\n",
  "  var subs = d.duplicateSubs || [], dupes = d.duplicates || [];\n",
  "  if (!subs.length && !dupes.length) return '';\n",
  "  var h = '';\n",
  "  if (subs.length){\n",
  "    h += '<p class=\"sub\" style=\"margin-bottom:9px\">'+subs.length+' same-day '+\n",
  "         (subs.length===1?'submission pair':'submission pairs')+\n",
  "         ' to settle — both stay on file; '+(canWrite()\n",
  "           ? 'open a pair and say how it stands.'\n",
  "           : 'open a pair to read it. '+readOnlyWhy_('settle it here'))+'</p>';\n",
  "    h += picker('pick-sameday', subs.length+' to settle\\u2026', subs.map(function(x,i){\n",
  "      return { value: String(i),\n",
  "               label: x.trainee + ' \\u2014 ' + x.source + (x.group ? ' \\u00b7 ' + x.group ",
  ": '') +\n",
  "                      ' \\u00b7 ' + x.when + ' (' + x.count + ')' +\n",
  "                      (x.keys && x.keys.length > 1 ? ' \\u00b7 one response, ' + x.keys.len",
  "gth + ' skills' : '') +\n",
  "                      (x.ambiguous ? ' \\u00b7 two people, one name' : '') };\n",
  "    }), 'pickSettle');\n",
  "  }\n",
  "  if (dupes.length){\n",
  "    h += '<div class=\"note n-warn\"><b>Possible duplicate '+(dupes.length===1?'name':'names",
  "')+\n",
  "         '</b>'+esc(dupes.join(', '))+' on the trainee master.</div>';\n",
  "  }\n",
  "  return h;\n",
  "}\n",
  "\n",
  "/** Folded machinery: staged decisions, retired forms, mode. Not in the hero. */\n",
  "function deskDetails(d){\n",
  "  var staged = d.staged || [];\n",
  "  var retired = d.retiredForms || [];\n",
  "  if (!staged.length && !retired.length && !d.mode) return '';\n",
  "\n",
  "  var open = !!S.showDesk;\n",
  "  var bits = [];\n",
  "  if (staged.length) bits.push(staged.length+' decided');\n",
  "  if (retired.length) bits.push(retired.length+' form note'+(retired.length===1?'':'s'));\n",
  "  var label = bits.length ? bits.join(' · ') : 'Desk details';\n",
  "\n",
  "  var h = '<button class=\"more\" style=\"margin-top:22px\" onclick=\"S.showDesk=!S.showDesk;re",
  "nder()\">'+\n",
  "          (open ? 'Hide' : 'Show')+' '+label+'</button>';\n",
  "  if (!open) return h;\n",
  "\n",
  "  if (staged.length){\n",
  "    h += '<p class=\"sub\">Open queue rows that already have a decision filled (legacy / hal",
  "f-finished). '+\n",
  "         'Finish or clear them from Field Training when you can write.</p>';\n",
  "    h += picker('pick-staged', staged.length+' half-finished\\u2026', staged.map(function(x",
  "){\n",
  "      return { value: x.trainee,\n",
  "               label: x.trainee + ' \\u2014 ' + x.skill + ' \\u00b7 ' + x.decision };\n",
  "    }), 'pickRecord');\n",
  "  }\n",
  "  if (retired.length){\n",
  "    h += '<p class=\"sub\">Old form links still accepting answers somewhere. Close them in D",
  "rive when you can — '+\n",
  "         'not urgent for today&rsquo;s decisions.</p>';\n",
  "    retired.forEach(function(f){\n",
  "      h += '<div class=\"note n-info\"><b>'+esc(f.title)+'</b>'+esc(f.why||'Retired; still o",
  "pen somewhere.')+'</div>';\n",
  "    });\n",
  "  }\n",
  "  h += '<div class=\"panel\" style=\"margin-top:10px\">'+\n",
  "    kv('Mode','<span class=\"chip c-mute\">'+esc(d.mode)+'</span>')+\n",
  "    kv('In training', d.activeCount+' <span class=\"chip c-mute\">'+d.closedCount+' cleared<",
  "/span>')+\n",
  "    kv('Form links', d.formLinks ? '<span class=\"chip c-ok\">On</span>'\n",
  "                                 : '<span class=\"chip c-warn\">Off</span>')+\n",
  "    '</div>';\n",
  "  return h;\n",
  "}\n",
  "\n",
  "function paintPersonSheet(){\n",
  "  var t = S.ctx || {};\n",
  "  var clear = t.clearance || {};\n",
  "  var h = hero('Trainee record', t.name,\n",
  "    lvlChip(t.levelKey,t.level)+' &nbsp; '+esc(t.phase||'no phase set'))+\n",
  "    '<button class=\"back\" onclick=\"S.screen=\\'main\\';render()\">&larr; Back</button>';\n",
  "  h += k1CautionHtml_(t.caution, t.rowNote);\n",
  "\n",
  "  if (!t.detailLoaded){\n",
  "    h += t.detailError ? detailErrorHtml(t)\n",
  "      : '<div class=\"note n-info\"><b>Loading record…</b>Skills and forms are loading — the",
  " rest of the desk is already up.</div>';\n",
  "  }\n",
  "  h += warningsHtml_(t.detailWarnings);\n",
  "\n",
  "  h += '<div class=\"panel\">'+\n",
  "       '<div class=\"lab\">Where they are</div>'+\n",
  "       phaseTrackHtml(t.phase)+\n",
  "       (t.dayInPhase!=null\n",
  "         ? '<div class=\"m\" style=\"margin-top:8px\">Day '+esc(t.dayInPhase)+' in this phase<",
  "/div>'\n",
  "         : '')+\n",
  "       '</div>';\n",
  "\n",
  "  if (canWrite() && BOOT.viewer.role === 'TRAINING_DIVISION'){\n",
  "    h += sec('Lifecycle');\n",
  "    if (t.canAdvance && t.nextPhase){\n",
  "      h += '<button class=\"card act\"'+spine('gold')+' onclick=\"openAdvance()\">'+\n",
  "           '<span class=\"bd\"><span class=\"h\">Advance to '+esc(t.nextPhase)+'</span>'+\n",
  "           '<span class=\"m\">Type why. Phase and phase-start date update together.</span></",
  "span>'+\n",
  "           '<span class=\"go\">&rsaquo;</span></button>';\n",
  "    }\n",
  "\n",
  "    if (t.releaseReady){\n",
  "      var missingKeys = keysMissing(clear.dualAuth);\n",
  "      if (missingKeys.length){\n",
  "        h += '<div class=\"note n-warn\"><b>Phase 4 and every skill signed off</b>'+\n",
  "             esc(String(clear.signed||0))+' / '+esc(String(clear.total||0))+\n",
  "             ' skills signed off. The release still needs two authorisations.</div>';\n",
  "      } else {\n",
  "        h += '<div class=\"note n-ok\"><b>Ready for the truck</b>'+\n",
  "             esc(String(clear.signed||0))+' / '+esc(String(clear.total||0))+\n",
  "             ' skills signed off. Clear them as an independent partner.</div>';\n",
  "      }\n",
  "      h += clearanceCautionsHtml(clear);\n",
  "      if (missingKeys.length){\n",
  "        // The server refuses this release until both keys are on file, so it\n",
  "        // is not offered as a button that would only be refused.\n",
  "        h += '<div class=\"card\"'+spine('soon')+'><div class=\"h\">Clear '+esc(firstName(t.na",
  "me)||'trainee')+\n",
  "             ' for the truck</div><div class=\"m\">Not offered until both authorisations are",
  " on file.</div></div>';\n",
  "      } else {\n",
  "        h += '<button class=\"card act\"'+spine('due')+' onclick=\"openRelease()\">'+\n",
  "             '<span class=\"bd\"><span class=\"h\">Clear '+esc(firstName(t.name)||'trainee')+'",
  " for the truck</span>'+\n",
  "             '<span class=\"m\">Successful completion — independent partner on a truck.</spa",
  "n></span>'+\n",
  "             '<span class=\"go\">&rsaquo;</span></button>';\n",
  "      }\n",
  "    } else if (t.phase4){\n",
  "      h += '<div class=\"note n-warn\"><b>Not ready for the truck yet</b>Phase 4, but skills",
  " or sign-offs are still open:</div>';\n",
  "      (clear.gaps||[]).slice(0,8).forEach(function(g){\n",
  "        h += '<div class=\"m\" style=\"margin:0 0 6px 2px\">· '+esc(g)+'</div>';\n",
  "      });\n",
  "      h += '<div class=\"next\" style=\"margin-top:10px\">Finish those before clearing for the",
  " truck.</div>';\n",
  "      h += clearanceCautionsHtml(clear);\n",
  "    } else if (!t.canAdvance){\n",
  "      h += '<div class=\"note n-info\"><b>Phase</b>Fix the phase on the master before advanc",
  "ing or clearing.</div>';\n",
  "    }\n",
  "\n",
  "    h += '<button class=\"card act\"'+spine('soon')+' onclick=\"openCloseTrainee()\">'+\n",
  "         '<span class=\"bd\"><span class=\"h\">End training / close</span>'+\n",
  "         '<span class=\"m\">Sets Closed / Released. Stops Monday status cards. Not a truck c",
  "learance.</span></span>'+\n",
  "         '<span class=\"go\">&rsaquo;</span></button>';\n",
  "  }\n",
  "\n",
  "  /* The card you tapped said why. Losing the reason on the way in is how a\n",
  "     screen becomes a dead end: three problems named on one page and nothing\n",
  "     to do about any of them on the next. */\n",
  "  if (t.needs){\n",
  "    if (t.ack){\n",
  "      h += '<div class=\"note n-info\"><b>Seen</b>'+esc(cap(t.needs))+'.<br>'+\n",
  "           esc(t.ack.by)+' on '+esc(t.ack.when)+': &ldquo;'+esc(t.ack.note)+'&rdquo;<br>'+",
  "\n",
  "           'Back on the list '+esc(t.ack.until)+' unless something changes first.</div>';\n",
  "    } else {\n",
  "      h += '<div class=\"note '+(urgentNeedV(t.needs)?'n-stop':'n-warn')+'\">'+\n",
  "           '<b>Why this is flagged</b>'+esc(cap(t.needs))+'.</div>';\n",
  "    }\n",
  "    if (canWrite() && BOOT.viewer.role === 'TRAINING_DIVISION'){\n",
  "      h += '<button class=\"card act\"'+spine('gold')+' onclick=\"openAck('+jsStr(t.name)+','",
  "+\n",
  "           jsStr(t.needs)+')\"><span class=\"bd\">'+\n",
  "           '<span class=\"h\">'+(t.ack ? 'Say something else about it' : 'I have seen this')",
  "+'</span>'+\n",
  "           '<span class=\"m\">Record what you are doing, in your words. It does not clear th",
  "e '+\n",
  "           'finding &mdash; it moves it off the list for as long as you say.</span></span>",
  "'+\n",
  "           '<span class=\"go\">&rsaquo;</span></button>';\n",
  "    }\n",
  "  }\n",
  "  h += freshRow(t.freshness);\n",
  "  h += '<div class=\"panel\">'+kv('Training officer', esc(t.fto||'not assigned'))+\n",
  "       kv('Shift', esc(t.shift||'not set'))+'</div>';\n",
  "\n",
  "  h += '<button class=\"btn ghost\" style=\"margin-top:10px\" onclick=\"openTraineeReport('+jsS",
  "tr(t.name)+')\">'+\n",
  "       'Print / save PDF report</button>';\n",
  "\n",
  "  if (t.detailLoaded && t.skillsUnread){\n",
  "    // Joint review UI-PRE-1: not read is said, never an empty list.\n",
  "    h += sec('Skills on the matrix')+\n",
  "         '<div class=\"note n-warn\"><b>Not read</b>'+esc(t.skillsUnread)+'</div>';\n",
  "  }\n",
  "  if (t.skills && t.skills.length){\n",
  "    /* Rule G (R8): 'Ready to accept' and Accept only where the server's own\n",
  "       gate opens with no override (s.gateReady, sent with the row). A skill\n",
  "       whose counts meet the bars but which the tracker has not marked READY\n",
  "       FOR VALIDATION says so, its counts are information only, and approving\n",
  "       it is offered only as an override stamped [THRESHOLD OVERRIDE]. */\n",
  "    var withDiv = [], notMarked = [], building = [], signed = [];\n",
  "    function barsMetClient(s){\n",
  "      var bars = s.bars || [];\n",
  "      if (!bars.length) return false;\n",
  "      for (var bi = 0; bi < bars.length; bi++){\n",
  "        if (Number(bars[bi].have || 0) < Number(bars[bi].need || 0)) return false;\n",
  "      }\n",
  "      return true;\n",
  "    }\n",
  "    t.skills.forEach(function(s){\n",
  "      if (s.signed) signed.push(s);\n",
  "      else if (gateReady_(s)) withDiv.push(s);\n",
  "      else if (barsMetClient(s)) notMarked.push(s);\n",
  "      else building.push(s);\n",
  "    });\n",
  "    h += sec('Skills on the matrix', t.skills.length);\n",
  "    h += '<p class=\"sub\" style=\"margin-bottom:9px\">'+\n",
  "         signed.length+' signed · '+withDiv.length+' ready to accept · '+\n",
  "         (notMarked.length ? notMarked.length+' not marked ready · ' : '')+\n",
  "         building.length+' building</p>';\n",
  "    function skillRow(s, mode){\n",
  "      var tag = s.signed ? 'Signed' :\n",
  "        (mode === 'accept' ? 'Ready to accept' : (mode === 'override' && gateSigned_(s) ? ",
  "'Already signed off' :\n",
  "          (s.readiness || (mode === 'override' ? 'Not marked ready' : 'Building'))));\n",
  "      var tagCls = s.signed ? 'c-ok' : (mode === 'accept' ? 'c-warn' : 'c-mute');\n",
  "      var row = '<div class=\"card\"><div class=\"hd\"><span class=\"h\">'+esc(s.skill)+'</span>",
  "'+\n",
  "        '<span class=\"chip '+tagCls+'\">'+esc(tag)+'</span></div>';\n",
  "      if (mode === 'override'){\n",
  "        row += '<div class=\"m\" style=\"margin-top:6px\">'+esc(gateWhy_(s))+\n",
  "               ' The counts below are information only.</div>';\n",
  "      }\n",
  "      row += (s.bars && s.bars.length ? barsHtml(s.bars) : '');\n",
  "      if (mode && canWrite() && BOOT.viewer.role === 'TRAINING_DIVISION'){\n",
  "        row += mode === 'accept'\n",
  "          ? '<button class=\"btn\" style=\"margin-top:10px\" onclick=\"openAcceptSkill('+\n",
  "            jsStr(t.name)+','+jsStr(s.skillId||'')+','+jsStr(s.skill)+')\">Accept on tracke",
  "r</button>'\n",
  "          : '<button class=\"btn ghost\" style=\"margin-top:10px\" onclick=\"openAcceptSkill('+",
  "\n",
  "            jsStr(t.name)+','+jsStr(s.skillId||'')+','+jsStr(s.skill)+',true,'+\n",
  "            jsStr(s.readiness||'')+','+jsStr(s.signoff||'')+','+\n",
  "            jsStr(gateSigned_(s) ? gateSignedWords_(s) : '')+')\">Approve as override\\u2026",
  "</button>';\n",
  "      }\n",
  "      row += '</div>';\n",
  "      return row;\n",
  "    }\n",
  "    withDiv.forEach(function(s){ h += skillRow(s, 'accept'); });\n",
  "    notMarked.forEach(function(s){ h += skillRow(s, 'override'); });\n",
  "    building.slice(0, 8).forEach(function(s){ h += skillRow(s, ''); });\n",
  "    if (building.length > 8) h += '<p class=\"sub\">+ '+(building.length-8)+' more building<",
  "/p>';\n",
  "    if (signed.length && !withDiv.length && !notMarked.length && building.length <= 8){\n",
  "      h += '<button class=\"more\" onclick=\"S.showSignedSkills=!S.showSignedSkills;render()\"",
  ">'+\n",
  "           (S.showSignedSkills?'Hide':'Show')+' '+signed.length+' signed</button>';\n",
  "      if (S.showSignedSkills) signed.forEach(function(s){ h += skillRow(s, ''); });\n",
  "    }\n",
  "    if (canWrite() && BOOT.viewer.role === 'TRAINING_DIVISION' && withDiv.length){\n",
  "      h += '<div class=\"next\"><b>Accept writes the tracker</b>Queue closes, permanent sign",
  "-off log gets a row, and the skills matrix shows SIGNED OFF.</div>';\n",
  "    }\n",
  "  }\n",
  "\n",
  "  if (canWrite() && BOOT.viewer.role === 'TRAINING_DIVISION' && (BOOT.data.canAssignFto !=",
  "= false)){\n",
  "    var officers = BOOT.data.officers || [];\n",
  "    if (officers.length){\n",
  "      h += sec('Who trains them');\n",
  "      h += '<div class=\"panel\"><div class=\"lab\">Assigned FTO</div>'+\n",
  "           '<select class=\"pick\" id=\"asg-fto\" aria-label=\"Assigned FTO\">'+\n",
  "           '<option value=\"\">Pick a training officer\\u2026</option>';\n",
  "      officers.forEach(function(o){\n",
  "        h += '<option value=\"'+esc(o.name)+'\"'+(normMatch(o.name,t.fto)?' selected':'')+'>",
  "'+\n",
  "             esc(o.name)+'</option>';\n",
  "      });\n",
  "      h += '</select></div>'+\n",
  "           '<button class=\"btn\" id=\"asg-go\" onclick=\"submitAssign('+jsStr(t.name)+')\">Save",
  " assignment</button>';\n",
  "    }\n",
  "  }\n",
  "  h += '<button class=\"card act\" onclick=\"openRecord('+jsStr(t.name)+')\">'+\n",
  "       '<span class=\"bd\"><span class=\"h\">Their whole record</span>'+\n",
  "       '<span class=\"m\">Every submission on file, most recent first.</span></span>'+\n",
  "       '<span class=\"go\">&rsaquo;</span></button>';\n",
  "  h += sec('File something for '+firstName(t.name));\n",
  "  if (!t.detailLoaded){\n",
  "    h += t.detailError ? '<div class=\"note n-warn\"><b>Forms did not load</b>See above.</di",
  "v>'\n",
  "                       : '<div class=\"note n-info\"><b>Loading forms…</b></div>';\n",
  "  } else {\n",
  "    h += (t.forms && t.forms.length)\n",
  "      ? formCards(t.forms)\n",
  "      : '<div class=\"note n-info\"><b>No forms available</b>Form links are switched off, or",
  " the registry could not reach them.</div>';\n",
  "  }\n",
  "  paint(h);\n",
  "}\n",
  "\n",
  "function openAdvance(){\n",
  "  var t = S.ctx || {};\n",
  "  if (!t.name || !t.nextPhase) return;\n",
  "  S.screen = 'advance'; render();\n",
  "}\n",
  "function paintAdvance(){\n",
  "  var t = S.ctx || {};\n",
  "  var h = hero('Advance', t.name,\n",
  "    esc(t.phase||'?')+' → '+esc(t.nextPhase||'?'))+\n",
  "    '<button class=\"back\" onclick=\"S.screen=\\'person\\';render()\">&larr; Back</button>'+\n",
  "    '<div class=\"note n-info\"><b>What this writes</b>CURRENT PHASE and PHASE START DATE on",
  " the trainee master, '+\n",
  "    'plus your reason on the audit trail. One step only — Phase 4 does not auto-clear them",
  ".</div>'+\n",
  "    '<div class=\"panel\"><div class=\"lab\">Why you are advancing them</div>'+\n",
  "    '<textarea id=\"adv-why\" placeholder=\"Goes on the permanent record in your name. No def",
  "ault wording.\" '+\n",
  "    'oninput=\"syncLifeBtns(\\'adv\\')\"></textarea></div>'+\n",
  "    '<button class=\"btn\" id=\"adv-go\" disabled onclick=\"submitAdvance()\">Advance to '+\n",
  "    esc(t.nextPhase||'')+'</button>';\n",
  "  paint(h);\n",
  "  syncLifeBtns('adv');\n",
  "}\n",
  "/* Interface addition C: advance, release and close send the phase or status\n",
  "   the screen was drawn from, and the server refuses (\"... is not the phase\n",
  "   you were looking at. Nothing was written.\") if the record has moved on -\n",
  "   a second press on an out-of-date sheet must not advance, clear or close\n",
  "   anyone twice. A value the server never sent goes as null, which it reads\n",
  "   as not supplied; a blank one is sent as blank. */\n",
  "function shownValue_(v){ return (v === undefined || v === null) ? null : String(v); }\n",
  "function submitAdvance(){\n",
  "  if (writeBlocked_()) return;\n",
  "  // Captured now: by the time the server answers S.ctx may be another\n",
  "  // screen's, or null (a failed refresh took the screen over).\n",
  "  var t = S.ctx || {};\n",
  "  if (!t.name) return;\n",
  "  var why = (el('adv-why') && el('adv-why').value || '').trim();\n",
  "  if (why.length < 8) { alert('Type why you are advancing them.'); return; }\n",
  "  var w = beginWrite_();\n",
  "  var b = el('adv-go');\n",
  "  if (b) { b.disabled = true; b.textContent = 'Saving…'; }\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      endWrite_();\n",
  "      alert((r && r.message) || 'Advanced.');\n",
  "      reload({ from: w });\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      endWrite_();\n",
  "      var msg = (e && e.message) || String(e);\n",
  "      if (staleRefusal_(msg)) return refreshAfterStale_(msg, w);\n",
  "      if (b) { b.textContent = 'Advance to '+(t.nextPhase||''); }\n",
  "      syncLifeBtns('adv');\n",
  "      alert(msg);\n",
  "    })\n",
  "    .advanceTraineePhaseV1(t.name, why, shownValue_(t.phase));\n",
  "}\n",
  "\n",
  "function openRelease(){\n",
  "  var t = S.ctx || {};\n",
  "  if (!t.name) return;\n",
  "  S.screen = 'release'; render();\n",
  "}\n",
  "/* The two-key release (the tracker's rule for the levels it names): which\n",
  "   authorisations are not on file. Empty when not required or both are. The\n",
  "   server decides `required`; this page only reads it. */\n",
  "function keysMissing(dual){\n",
  "  if (!dual || !dual.required) return [];\n",
  "  var m = [];\n",
  "  if (!dual.division) m.push('Division Chief of Training');\n",
  "  if (!dual.medical) m.push('Medical Director');\n",
  "  return m;\n",
  "}\n",
  "/* One line for a card in a list. */\n",
  "function keysLine(dual){\n",
  "  if (!dual || !dual.required) return '';\n",
  "  var m = keysMissing(dual);\n",
  "  if (!m.length) return '<span class=\"m\" style=\"color:var(--ok)\">Both authorisations on fi",
  "le</span>';\n",
  "  return '<span class=\"flag\" style=\"--accent:var(--stop)\">'+esc(m.join(' and '))+' authori",
  "sation'+\n",
  "    (m.length > 1 ? 's' : '')+' not on file</span>';\n",
  "}\n",
  "/* Cautions from the server ('Never evaluated', 'Open urgent concern'). They\n",
  "   do not block a release; they make sure nobody clears someone without\n",
  "   seeing them. */\n",
  "function cautionLines(warnings){\n",
  "  var h = '';\n",
  "  (warnings || []).forEach(function(w){ h += '<span class=\"flag\" style=\"--accent:var(--war",
  "n)\">'+esc(w)+'</span>'; });\n",
  "  return h;\n",
  "}\n",
  "/* The same two things, in full, for the person sheet and the release screen. */\n",
  "function clearanceCautionsHtml(clear){\n",
  "  clear = clear || {};\n",
  "  var h = '';\n",
  "  var w = clear.warnings || [];\n",
  "  if (w.length){\n",
  "    h += '<div class=\"note n-warn\"><b>Before you clear them</b>'+\n",
  "         w.map(function(x){ return esc(x); }).join('<br>')+'</div>';\n",
  "  }\n",
  "  var dual = clear.dualAuth;\n",
  "  if (dual && dual.required){\n",
  "    var m = keysMissing(dual);\n",
  "    var on = '<span class=\"chip c-ok\">On file</span>', off = '<span class=\"chip c-stop\">No",
  "t on file</span>';\n",
  "    h += '<div class=\"panel\"><div class=\"lab\">Two authorisations'+(m.length ? '' : ' &midd",
  "ot; both authorisations on file')+'</div>'+\n",
  "         kv('Division Chief of Training', dual.division ? on : off)+\n",
  "         kv('Medical Director', dual.medical ? on : off)+'</div>';\n",
  "    if (m.length){\n",
  "      h += '<div class=\"note n-stop\"><b>Cannot be cleared yet</b>'+esc(m.join(' and '))+' ",
  "authorisation'+\n",
  "           (m.length > 1 ? 's are' : ' is')+' not on file. Each is filed on the Training D",
  "ecision Record form '+\n",
  "           '(Item type: Advancement review) and recorded by the tracker. The release opens",
  " once both are on file.'+\n",
  "           (dual.why ? '<br><br>'+esc(cap(dual.why))+'.' : '')+'</div>';\n",
  "    }\n",
  "  }\n",
  "  return h;\n",
  "}\n",
  "\n",
  "function paintRelease(){\n",
  "  var t = S.ctx || {};\n",
  "  var clear = t.clearance || {};\n",
  "  var h = hero('Clear for the truck', t.name, esc(t.phase||'no phase')+' · '+esc(t.level||",
  "''))+\n",
  "    '<button class=\"back\" onclick=\"S.screen=\\'person\\';render()\">&larr; Back</button>';\n",
  "  h += clearanceCautionsHtml(clear);\n",
  "  if (keysMissing(clear.dualAuth).length) return paint(h);\n",
  "  h += '<div class=\"note n-ok\"><b>Independent partner</b>They finished training. Status be",
  "comes Cleared / Independent. '+\n",
  "    'Open skill requests cancel. Form Trainee lists drop their name. Your reason is archiv",
  "ed with who and when.</div>'+\n",
  "    '<div class=\"panel\"><div class=\"lab\">Why they are cleared</div>'+\n",
  "    '<textarea id=\"rel-why\" placeholder=\"Completed all phases and required skills — cleare",
  "d to ride as an independent partner.\" '+\n",
  "    'oninput=\"syncLifeBtns(\\'rel\\')\"></textarea></div>'+\n",
  "    '<button class=\"btn\" id=\"rel-go\" disabled onclick=\"submitRelease()\">Clear for independ",
  "ent partner duty</button>';\n",
  "  paint(h);\n",
  "  syncLifeBtns('rel');\n",
  "}\n",
  "function submitRelease(){\n",
  "  if (writeBlocked_()) return;\n",
  "  var t = S.ctx || {};\n",
  "  if (!t.name) return;\n",
  "  var why = (el('rel-why') && el('rel-why').value || '').trim();\n",
  "  if (why.length < 8) { alert('Type why they are cleared for independent partner duty.'); ",
  "return; }\n",
  "  if (!confirm('Clear '+(t.name||'this trainee')+' for independent partner duty? This cann",
  "ot be undone from Field Training.')) return;\n",
  "  var w = beginWrite_();\n",
  "  var b = el('rel-go');\n",
  "  if (b) { b.disabled = true; b.textContent = 'Clearing…'; }\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      endWrite_();\n",
  "      alert((r && r.message) || 'Cleared for independent partner duty.');\n",
  "      reload({ from: w });\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      endWrite_();\n",
  "      var msg = (e && e.message) || String(e);\n",
  "      if (staleRefusal_(msg)) return refreshAfterStale_(msg, w);\n",
  "      if (b) { b.textContent = 'Clear for independent partner duty'; }\n",
  "      syncLifeBtns('rel');\n",
  "      alert(msg);\n",
  "    })\n",
  "    .releaseTraineeV1(t.name, why, shownValue_(t.status));\n",
  "}\n",
  "\n",
  "function openCloseTrainee(){\n",
  "  var t = S.ctx || {};\n",
  "  if (!t.name) return;\n",
  "  S.screen = 'closeTrainee'; render();\n",
  "}\n",
  "function paintCloseTrainee(){\n",
  "  var t = S.ctx || {};\n",
  "  var h = hero('End training', t.name, esc(t.phase||'no phase')+' · '+esc(t.level||''))+\n",
  "    '<button class=\"back\" onclick=\"S.screen=\\'person\\';render()\">&larr; Back</button>'+\n",
  "    '<div class=\"note n-warn\"><b>Closed / Released</b>They leave Active training. No Monda",
  "y status cards. '+\n",
  "    'Form Trainee lists drop their name. This is not clearance for the truck.</div>'+\n",
  "    '<div class=\"panel\"><div class=\"lab\">Why training is ending</div>'+\n",
  "    '<textarea id=\"close-why\" placeholder=\"Goes on the permanent record in your name.\" '+\n",
  "    'oninput=\"syncLifeBtns(\\'close\\')\"></textarea></div>'+\n",
  "    '<button class=\"btn ghost-danger\" id=\"close-go\" disabled onclick=\"submitCloseTrainee()",
  "\">End training / close</button>';\n",
  "  paint(h);\n",
  "  syncLifeBtns('close');\n",
  "}\n",
  "function submitCloseTrainee(){\n",
  "  if (writeBlocked_()) return;\n",
  "  var t = S.ctx || {};\n",
  "  if (!t.name) return;\n",
  "  var why = (el('close-why') && el('close-why').value || '').trim();\n",
  "  if (why.length < 8) { alert('Type why training is ending.'); return; }\n",
  "  if (!confirm('Close '+(t.name||'this trainee')+' out of training? They will stop getting",
  " Monday updates.')) return;\n",
  "  var w = beginWrite_();\n",
  "  var b = el('close-go');\n",
  "  if (b) { b.disabled = true; b.textContent = 'Closing…'; }\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      endWrite_();\n",
  "      alert((r && r.message) || 'Closed out of training.');\n",
  "      reload({ from: w });\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      endWrite_();\n",
  "      var msg = (e && e.message) || String(e);\n",
  "      if (staleRefusal_(msg)) return refreshAfterStale_(msg, w);\n",
  "      if (b) { b.textContent = 'End training / close'; }\n",
  "      syncLifeBtns('close');\n",
  "      alert(msg);\n",
  "    })\n",
  "    .closeTraineeV1(t.name, why, shownValue_(t.status));\n",
  "}\n",
  "\n",
  "function syncLifeBtns(kind){\n",
  "  var id = 'adv-why', btn = 'adv-go';\n",
  "  if (kind === 'rel') { id = 'rel-why'; btn = 'rel-go'; }\n",
  "  if (kind === 'close') { id = 'close-why'; btn = 'close-go'; }\n",
  "  var why = (el(id) && el(id).value || '').trim();\n",
  "  if (el(btn)) el(btn).disabled = why.length < 8 || sendHeld_();\n",
  "}\n",
  "function openAck(name, finding){\n",
  "  // The person sheet keeps its own context in `prev`; Back puts it back (as for the recor",
  "d).\n",
  "  S.ctx = { name:name, finding:finding, from:S.screen, prev:S.ctx };\n",
  "  S.screen = 'ack'; render();\n",
  "}\n",
  "function backFromAck(){\n",
  "  var c = S.ctx || {};\n",
  "  S.ctx = c.prev || null;\n",
  "  S.screen = (c.from && c.from !== 'ack') ? c.from : 'main';\n",
  "  render();\n",
  "}\n",
  "function paintAck(){\n",
  "  var c = S.ctx || {};\n",
  "  paint(hero('Seen by you', c.name, esc(cap(c.finding||'')))+\n",
  "    '<button class=\"back\" onclick=\"backFromAck()\">&larr; Back</button>'+\n",
  "    '<div class=\"note n-info\"><b>Does not clear the finding</b>Records that you saw it and",
  " holds it off the list for the days you choose. When that ends, it returns unchanged.</div",
  ">'+\n",
  "    '<div class=\"panel\"><div class=\"lab\">What are you doing about it</div>'+\n",
  "    '<textarea id=\"ackwhy\" placeholder=\"Goes on the record in your name.\"></textarea></div",
  ">'+\n",
  "    '<div class=\"panel\"><div class=\"lab\">Hold it off the list for</div>'+\n",
  "    picker('ackdays', '', [\n",
  "      { value:'3',  label:'3 days'  },\n",
  "      { value:'7',  label:'7 days'  },\n",
  "      { value:'14', label:'14 days' },\n",
  "      { value:'30', label:'30 days (maximum)' }\n",
  "    ], 'pickDays', String(S.ackDays || 7))+'</div>'+\n",
  "    '<button class=\"btn\" id=\"ackgo\" onclick=\"sendAck()\">Record it</button>');\n",
  "}\n",
  "function pickDays(v){ S.ackDays = Number(v) || 7; }\n",
  "function sendAck(){\n",
  "  if (writeBlocked_()) return;\n",
  "  var why = el('ackwhy').value.trim();\n",
  "  if (why.length < 8) { alert('Say what you are doing about it.'); return; }\n",
  "  var w = beginWrite_(); var b = el('ackgo'); b.disabled = true; b.textContent = 'Recordin",
  "g…';\n",
  "  var wkind = 'ack|' + S.ctx.name + '|' + S.ctx.finding;\n",
  "  var wid = writeIdFor_(wkind, [why, S.ackDays || 7]);\n",
  "  google.script.run.withSuccessHandler(function(r){\n",
  "      endWrite_();\n",
  "      writeIdSpent_(wkind);\n",
  "      // On file already (rule W): said, then the desk as it is.\n",
  "      if (r && r.duplicate){ alert(r.message || ALREADY_SAVED_); return reload({ from: w }",
  "); }\n",
  "      reload({ saved: true, from: w });\n",
  "    })\n",
  "    .withFailureHandler(function(e){ endWrite_(); b.disabled=false; b.textContent='Record ",
  "it';\n",
  "      alert(e.message||e); })\n",
  "    .acknowledgeFindingV1(S.ctx.name, S.ctx.finding, why, S.ackDays || 7, wid);\n",
  "}\n",
  "\n",
  "function openSignoff(row,trainee,skill,evidence,requestId){\n",
  "  var q = (BOOT.data.queue||[]).filter(function(x){ return Number(x.row)===Number(row); })",
  "[0] || {};\n",
  "  S.ctx = {\n",
  "    row:row, trainee:trainee, skill:skill, evidence:evidence, requestId:requestId||'',\n",
  "    requested: q.since || '', skillId: q.skillId || '',\n",
  "    // Rule G as the server's gate read it for this card (gateReady_).\n",
  "    gateReady: q.gateReady === true, readiness: q.readiness || '', signoff: q.signoff || '",
  "',\n",
  "    gateSigned: q.gateSigned === true, gateSignedWhy: q.gateSignedWhy || '',\n",
  "    matrixRow: q.matrixRow,\n",
  "    bars: q.bars || null, recommend: q.recommend || '', hoursLeft: q.hoursLeft, clockPct: ",
  "q.clockPct\n",
  "  };\n",
  "  S.screen = 'signoff'; render();\n",
  "}\n",
  "\n",
  "/* override: the tracker has not marked the skill READY FOR VALIDATION (rule\n",
  "   G), so this screen approves only as an override, stamped as the tracker's\n",
  "   own menu stamps it. readiness / signoff: what the matrix read. */\n",
  "function openAcceptSkill(trainee, skillId, skill, override, readiness, signoff, signedWhy)",
  "{\n",
  "  var personBackup = (S.screen === 'person') ? S.ctx : null;\n",
  "  S.ctx = {\n",
  "    acceptTrainee: trainee,\n",
  "    acceptSkillId: skillId || '',\n",
  "    acceptSkill: skill || '',\n",
  "    acceptOverride: !!override,\n",
  "    acceptReadiness: readiness || '',\n",
  "    acceptSignoff: signoff || '',\n",
  "    // Why the gate reads it as signed off, when it does (cleanup P6c / P6d).\n",
  "    acceptSignedWhy: signedWhy || '',\n",
  "    fromPerson: !!personBackup,\n",
  "    personBackup: personBackup\n",
  "  };\n",
  "  S.screen = 'acceptSkill'; render();\n",
  "}\n",
  "\n",
  "function acceptGoLabel_(){ return (S.ctx && S.ctx.acceptOverride) ? 'Approve as override' ",
  ": 'Accept on tracker'; }\n",
  "function paintAcceptSkill(){\n",
  "  var c = S.ctx || {};\n",
  "  var ov = !!c.acceptOverride;\n",
  "  var back = c.fromPerson\n",
  "    ? '<button class=\"back\" onclick=\"backFromAcceptSkill()\">&larr; Back</button>'\n",
  "    : '<button class=\"back\" onclick=\"S.screen=\\'main\\';render()\">&larr; Back</button>';\n",
  "  var h = hero(ov ? 'Approve as override' : 'Accept skill', c.acceptSkill || 'Skill',\n",
  "    esc(c.acceptTrainee || ''))+back;\n",
  "  h += ov ? overrideNote_({ readiness: c.acceptReadiness, signoff: c.acceptSignoff, matrix",
  "Row: true,\n",
  "                           gateSigned: !!c.acceptSignedWhy, gateSignedWhy: c.acceptSignedW",
  "hy || '' })\n",
  "          : '<div class=\"note n-info\"><b>Writes the live tracker</b>Queue row, sign-off lo",
  "g, and matrix SIGNED OFF.</div>';\n",
  "  h += '<div class=\"panel\"><div class=\"lab\">Your reason (required)</div>'+\n",
  "    '<textarea id=\"acceptWhy\" placeholder=\"'+(ov ? 'Say what you relied on instead of the ",
  "thresholds. ' : '')+\n",
  "    'This goes on the permanent record in your name.\" '+\n",
  "    'oninput=\"syncAcceptBtn()\"></textarea></div>'+\n",
  "    '<button class=\"btn\" id=\"acceptGo\" disabled onclick=\"submitAcceptSkill()\">'+acceptGoLa",
  "bel_()+'</button>';\n",
  "  paint(h);\n",
  "  syncAcceptBtn();\n",
  "}\n",
  "\n",
  "function backFromAcceptSkill(){\n",
  "  var c = S.ctx || {};\n",
  "  if (c.personBackup){ S.ctx = c.personBackup; S.screen = 'person'; render(); return; }\n",
  "  S.screen = 'main'; render();\n",
  "}\n",
  "\n",
  "function syncAcceptBtn(){\n",
  "  var why = (el('acceptWhy') && el('acceptWhy').value || '').trim();\n",
  "  if (el('acceptGo')) el('acceptGo').disabled = !reasonOwnOk_(why) || sendHeld_();\n",
  "}\n",
  "\n",
  "function submitAcceptSkill(){\n",
  "  if (writeBlocked_()) return;\n",
  "  var c = S.ctx || {};\n",
  "  var why = (el('acceptWhy') && el('acceptWhy').value || '').trim();\n",
  "  if (!reasonOwnOk_(why)) { alert('Type why you are accepting this, in your own words.'); ",
  "return; }\n",
  "  // A marked reason is sent as typed; the server decides (review I6R1-a).\n",
  "  if (c.acceptOverride) why = withOverride_(why);\n",
  "  var w = beginWrite_();\n",
  "  var b = el('acceptGo');\n",
  "  if (b){ b.disabled = true; b.textContent = 'Saving on tracker…'; }\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(msg){\n",
  "      endWrite_();\n",
  "      alert(msg || 'Accepted on the tracker.');\n",
  "      reload({ from: w });\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      endWrite_();\n",
  "      var msg = (e && e.message) || String(e);\n",
  "      if (staleRefusal_(msg)) return refreshAfterStale_(msg, w);\n",
  "      if (b){ b.textContent = acceptGoLabel_(); syncAcceptBtn(); }\n",
  "      alert(msg);\n",
  "    })\n",
  "    .acceptSkillV1(c.acceptTrainee, c.acceptSkillId || '', c.acceptSkill || '', why,\n",
  "                   { gate: c.acceptOverride ? 'override' : 'ready' });\n",
  "}\n",
  "\n",
  "/* ---------------- bring someone on ---------------- */\n",
  "function openAddTrainee(){\n",
  "  S.screen = 'addTrainee'; render();\n",
  "}\n",
  "function paintAddTrainee(){\n",
  "  var d = BOOT.data || {};\n",
  "  var officers = d.officers || [];\n",
  "  var h = hero('Bring someone on', 'New trainee',\n",
  "    'They land in training and on the forms already in service.')+\n",
  "    '<button class=\"back\" onclick=\"S.divTab=\\'menu\\';S.screen=\\'main\\';render()\">&larr; Ba",
  "ck</button>';\n",
  "\n",
  "  h += '<div class=\"panel\">'+\n",
  "    '<div class=\"field\"><div class=\"lab\">Full name</div>'+\n",
  "    '<input id=\"at-name\" autocomplete=\"name\" placeholder=\"Jordan Example\" /></div>'+\n",
  "    '<div class=\"field\"><div class=\"lab\">Work email</div>'+\n",
  "    '<input id=\"at-email\" type=\"email\" autocomplete=\"email\" placeholder=\"jordan.example@ex",
  "ample.org\" />'+\n",
  "    '<div class=\"hint\">How they sign into Field Training.</div></div>'+\n",
  "    '<div class=\"field\"><div class=\"lab\">Level</div>'+\n",
  "    '<select id=\"at-level\">'+\n",
  "    '<option value=\"\">Pick one…</option>'+\n",
  "    '<option value=\"EMT\">EMT</option>'+\n",
  "    '<option value=\"Advanced EMT\">Advanced EMT</option>'+\n",
  "    '<option value=\"Paramedic\">Paramedic</option>'+\n",
  "    '</select>'+\n",
  "    '<div class=\"hint\">Chooses which skills log their FTO gets.</div></div>'+\n",
  "    '<div class=\"field\"><div class=\"lab\">Starting phase</div>'+\n",
  "    '<select id=\"at-phase\">'+\n",
  "    '<option value=\"Phase 1\">Phase 1</option>'+\n",
  "    '<option value=\"Phase 2\">Phase 2</option>'+\n",
  "    '<option value=\"Phase 3\">Phase 3</option>'+\n",
  "    '<option value=\"Phase 4\">Phase 4</option>'+\n",
  "    '</select></div>'+\n",
  "    '<div class=\"field\"><div class=\"lab\">Training officer</div>'+\n",
  "    '<select id=\"at-fto\"><option value=\"\">Assign later…</option>';\n",
  "  officers.forEach(function(o){\n",
  "    h += '<option value=\"'+esc(o.name)+'\">'+esc(o.name)+'</option>';\n",
  "  });\n",
  "  h += '</select>'+\n",
  "    (officers.length ? '' :\n",
  "      '<div class=\"hint\">No active FTOs on the roster yet. Add an FTO first, or leave blan",
  "k.</div>')+\n",
  "    '</div>'+\n",
  "    '<div class=\"field\"><div class=\"lab\">Entry profile (optional)</div>'+\n",
  "    '<input id=\"at-entry\" maxlength=\"1\" placeholder=\"A\" style=\"max-width:4.5rem;text-trans",
  "form:uppercase\" />'+\n",
  "    '<div class=\"hint\">Letter from the ENTRY PROFILE KEY on the master.</div></div>'+\n",
  "    '</div>';\n",
  "\n",
  "  h += '<button class=\"btn\" id=\"at-go\" onclick=\"submitAddTrainee()\">Add to Field Training<",
  "/button>'+\n",
  "    '<div class=\"next\"><b>What this does</b>Writes one row on the trainee master and refre",
  "shes '+\n",
  "    'Trainee dropdowns on the Google Forms you already use. No new form is created.</div>'",
  "+\n",
  "    '<div class=\"next\"><b>Afterward</b>Open the tracker once if their skill matrix rows ne",
  "ed a rebuild. '+\n",
  "    'Evaluations and skills logs work as soon as the form lists refresh.</div>';\n",
  "  paint(h);\n",
  "}\n",
  "function submitAddTrainee(){\n",
  "  if (writeBlocked_()) return;\n",
  "  var name = (el('at-name') && el('at-name').value || '').trim();\n",
  "  var email = (el('at-email') && el('at-email').value || '').trim();\n",
  "  var level = (el('at-level') && el('at-level').value || '').trim();\n",
  "  var phase = (el('at-phase') && el('at-phase').value || 'Phase 1').trim();\n",
  "  var fto = (el('at-fto') && el('at-fto').value || '').trim();\n",
  "  var entry = (el('at-entry') && el('at-entry').value || '').trim().toUpperCase();\n",
  "  if (!name) { alert('Type their full name.'); return; }\n",
  "  if (!email || email.indexOf('@') < 1) { alert('Type a work email.'); return; }\n",
  "  if (!level) { alert('Pick a level.'); return; }\n",
  "\n",
  "  var w = beginWrite_();\n",
  "  var b = el('at-go');\n",
  "  if (b) { b.disabled = true; b.textContent = 'Adding…'; }\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      endWrite_();\n",
  "      alert((r && r.message) || (name + ' is in training.'));\n",
  "      reload({ from: w });\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      endWrite_();\n",
  "      if (b) { b.disabled = false; b.textContent = 'Add to Field Training'; }\n",
  "      alert(e.message || e);\n",
  "    })\n",
  "    .addTraineeV1({ name: name, email: email, level: level, phase: phase,\n",
  "                    fto: fto, entry: entry });\n",
  "}\n",
  "\n",
  "function openAddFto(){\n",
  "  S.divTab = 'menu';\n",
  "  S.screen = 'addFto'; render();\n",
  "}\n",
  "function paintAddFto(){\n",
  "  var h = hero('Add an FTO', 'New training officer',\n",
  "    'They land on the tracker roster and on the FTO dropdowns already in service.')+\n",
  "    '<button class=\"back\" onclick=\"S.divTab=\\'menu\\';S.screen=\\'main\\';render()\">&larr; Ba",
  "ck</button>';\n",
  "  h += '<div class=\"panel\">'+\n",
  "    '<div class=\"field\"><div class=\"lab\">Full name</div>'+\n",
  "    '<input id=\"af-name\" autocomplete=\"name\" placeholder=\"Pat Example\" /></div>'+\n",
  "    '<div class=\"field\"><div class=\"lab\">Work email</div>'+\n",
  "    '<input id=\"af-email\" type=\"email\" autocomplete=\"email\" placeholder=\"pat.example@examp",
  "le.org\" />'+\n",
  "    '<div class=\"hint\">How they sign into Field Training.</div></div>'+\n",
  "    '<div class=\"field\"><div class=\"lab\">Shift</div>'+\n",
  "    '<select id=\"af-shift\">'+\n",
  "    '<option value=\"\">Set later…</option>'+\n",
  "    '<option value=\"A\">A</option><option value=\"B\">B</option>'+\n",
  "    '<option value=\"C\">C</option><option value=\"D\">D</option>'+\n",
  "    '</select></div>'+\n",
  "    '<div class=\"field\"><div class=\"lab\">Cert level</div>'+\n",
  "    '<select id=\"af-level\">'+\n",
  "    '<option value=\"\">Set later…</option>'+\n",
  "    '<option value=\"EMT\">EMT</option>'+\n",
  "    '<option value=\"Advanced EMT\">Advanced EMT</option>'+\n",
  "    '<option value=\"Paramedic\">Paramedic</option>'+\n",
  "    '</select>'+\n",
  "    '<div class=\"hint\">What they are signed off to train stays blank for a person to fill ",
  "in on the roster.</div></div>'+\n",
  "    '</div>'+\n",
  "    '<button class=\"btn\" id=\"af-go\" onclick=\"submitAddFto()\">Add to roster</button>'+\n",
  "    '<div class=\"next\"><b>What this does</b>Appends one row on '+\n",
  "    '22 FTO ROSTER and refreshes FTO name lists on the Google Forms you already use.</div>",
  "'+\n",
  "    '<div class=\"next\"><b>Then</b>Assign them to a trainee from that trainee\\'s person she",
  "et.</div>';\n",
  "  paint(h);\n",
  "}\n",
  "function submitAddFto(){\n",
  "  if (writeBlocked_()) return;\n",
  "  var name = (el('af-name') && el('af-name').value || '').trim();\n",
  "  var email = (el('af-email') && el('af-email').value || '').trim();\n",
  "  var shift = (el('af-shift') && el('af-shift').value || '').trim();\n",
  "  var level = (el('af-level') && el('af-level').value || '').trim();\n",
  "  if (!name) { alert('Type their full name.'); return; }\n",
  "  if (!email || email.indexOf('@') < 1) { alert('Type a work email.'); return; }\n",
  "\n",
  "  var w = beginWrite_();\n",
  "  var b = el('af-go');\n",
  "  if (b) { b.disabled = true; b.textContent = 'Adding…'; }\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      endWrite_();\n",
  "      alert((r && r.message) || (name + ' is on the roster.'));\n",
  "      if (!movedOn_(w)) S.divTab = 'menu';\n",
  "      reload({ from: w });\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      endWrite_();\n",
  "      if (b) { b.disabled = false; b.textContent = 'Add to roster'; }\n",
  "      alert(e.message || e);\n",
  "    })\n",
  "    .addFtoV1({ name: name, email: email, shift: shift, level: level });\n",
  "}\n",
  "\n",
  "function approveLabel_(){ return gateReady_(S.ctx) ? 'Approve sign-off' : 'Approve as over",
  "ride'; }\n",
  "function paintSignoff(){\n",
  "  var c = S.ctx || {};\n",
  "  var ready = gateReady_(c);\n",
  "  var h = hero('The decision', c.skill, esc(c.trainee))+\n",
  "    '<button class=\"back\" onclick=\"S.screen=\\'main\\';render()\">&larr; Back</button>';\n",
  "  if (!ready) h += overrideNote_(c);\n",
  "  if (c.hoursLeft != null){\n",
  "    h += '<div style=\"display:flex;align-items:center;gap:12px;margin-bottom:12px\">'+\n",
  "         clockHtml(c.hoursLeft, c.clockPct||0)+\n",
  "         '<div class=\"m\">Hours left on the 72-hour clock before this goes stale on the des",
  "k.</div></div>';\n",
  "  }\n",
  "  if (c.bars && c.bars.length){\n",
  "    h += '<div class=\"panel\"><div class=\"lab\">Evidence against the catalog'+(ready ? '' : ",
  "' (information only)')+\n",
  "         '</div>'+barsHtml(c.bars)+'</div>';\n",
  "  } else {\n",
  "    h += '<div class=\"panel\"><div class=\"lab\">Evidence on file</div>'+\n",
  "         '<div style=\"font-size:.93rem\">'+esc(c.evidence||'—')+'</div></div>';\n",
  "  }\n",
  "  if (c.recommend){\n",
  "    h += '<div class=\"note n-info\"><b>FTO recommendation</b>'+esc(c.recommend)+'</div>';\n",
  "  }\n",
  "  h += '<div class=\"panel\"><div class=\"lab\">Your reason (required)</div>'+\n",
  "    '<textarea id=\"why\" placeholder=\"'+(ready ? '' : 'Say what you relied on instead of th",
  "e thresholds. ')+\n",
  "    'This goes on the permanent record in your name.\" '+\n",
  "    'oninput=\"syncDecideBtns()\"></textarea></div>'+\n",
  "    '<button class=\"btn\" id=\"ap\" disabled onclick=\"approve()\">'+approveLabel_()+'</button>",
  "'+\n",
  "    '<button class=\"btn ghost-danger\" id=\"ret\" disabled onclick=\"returnSkill()\">Return for",
  " more evidence</button>'+\n",
  "    '<div class=\"next\">'+(ready\n",
  "      ? 'Both buttons need your reason (at least a sentence). Approve writes the sign-off ",
  "log and marks the skill SIGNED OFF on the matrix.'\n",
  "      : 'Both buttons need your reason, in your own words. Approve as override writes the ",
  "sign-off log with '+\n",
  "        OVERRIDE_MARKER_+' stamped before your reason and marks the skill SIGNED OFF on th",
  "e matrix.')+'</div>';\n",
  "  paint(h);\n",
  "  syncDecideBtns();\n",
  "}\n",
  "function syncDecideBtns(){\n",
  "  var why = (el('why') && el('why').value || '').trim();\n",
  "  var ok = reasonOwnOk_(why);\n",
  "  if (el('ap')) el('ap').disabled = !ok || sendHeld_();\n",
  "  if (el('ret')) el('ret').disabled = !ok || sendHeld_();\n",
  "}\n",
  "/* The server refused because the row is no longer what this screen shows:\n",
  "   someone else decided it, or the queue moved. Nothing was written, and this\n",
  "   screen is out of date, so the desk is re-read rather than left up.\n",
  "   Matched as portal/91_Record.gs words them: from the start of the message,\n",
  "   case and all. Other refusals (\"Could not open or create 21 SKILL SIGN-OFF\n",
  "   LOG, so nothing was written\") change nothing about the row, so they keep\n",
  "   the screen and the typed reason. Advance, release and close (interface\n",
  "   addition C, portal/92_Lifecycle.gs) are refused with the contract's words\n",
  "   after the trainee's name and both values, so those are matched wherever\n",
  "   they sit in the message. */\n",
  "var STALE_REFUSALS_ = [\n",
  "  /^That row is .+, not OPEN\\. Nothing was written\\./,\n",
  "  /^A decision is already on that row \\(/,\n",
  "  /^Request .+ already has a permanent sign-off on /,\n",
  "  /^That is not the row you were looking at any more/,\n",
  "  /^That skill is already SIGNED OFF on the matrix\\./,\n",
  "  /is not the (?:phase|status) you were looking at\\. Nothing was written\\./,\n",
  "  // Interface D (shared rule V): the row is no longer the request this screen\n",
  "  // showed, or the call did not say which request it meant.\n",
  "  /This request has changed since you opened it\\. Nothing was written\\./,\n",
  "  /Reload the page and try again\\. Nothing was written\\./,\n",
  "  // Rule G (cleanup P6e): the evidence gate refused a plain approval because\n",
  "  // the matrix no longer reads what this screen showed (portal/91_Record.gs\n",
  "  // portalEvidenceGateV1_). The screen is re-read, so it offers the override.\n",
  "  /^There is no row for this skill on .+, so nothing calls it READY FOR VALIDATION\\./,\n",
  "  /^The matrix already shows this skill SIGNED OFF \\(/,\n",
  "  /^The matrix reads \".*\" for this skill, a tracker state that evidence counts do not clea",
  "r\\./,\n",
  "  /^The matrix does not call this READY FOR VALIDATION \\(it reads /\n",
  "];\n",
  "/* Interface D (shared rule V): which request a decision is about, as the desk\n",
  "   showed it. The server re-reads that row under its lock and writes nothing\n",
  "   unless it is still this trainee and skill (and REQUEST ID, where both have\n",
  "   one). */\n",
  "function signoffExpect_(gate){\n",
  "  var c = S.ctx || {};\n",
  "  var e = { trainee: c.trainee || '', skill: c.skill || '', skillId: c.skillId || '',\n",
  "            requestId: c.requestId || '', requested: c.requested || '' };\n",
  "  // Review F1: an approval says which kind it is. 'ready': a plain Approve,\n",
  "  // offered only where the gate opened; the server refuses it as changed if\n",
  "  // the gate has closed since. 'override': Approve as override.\n",
  "  if (gate) e.gate = gate;\n",
  "  return e;\n",
  "}\n",
  "/* Rule G (R8) on the page. The server's own gate works out whether an\n",
  "   approval opens for a skill with no override, and sends it as gateReady\n",
  "   (desk card, person-screen skill row) with the matrix READINESS and SIGN-OFF\n",
  "   it read. Only gateReady === true offers a plain Approve / Accept; anything\n",
  "   else says what the tracker shows, and approval is offered only as an\n",
  "   override: the typed reason is stamped [THRESHOLD OVERRIDE] in front, as the\n",
  "   tracker's own menu stamps it (approvalRationalePromptV20_2_). */\n",
  "var OVERRIDE_MARKER_ = '[THRESHOLD OVERRIDE]';\n",
  "function gateReady_(x){ return !!x && x.gateReady === true; }\n",
  "function gateWords_(v){\n",
  "  return String(v == null ? '' : v).replace(/[\\u200B-\\u200D\\u2060\\uFEFF\\u00C2\\u00AD]/g, ''",
  ")\n",
  "    .replace(/\\s+/g, ' ').trim().toLowerCase();\n",
  "}\n",
  "/* The gate reads a skill as signed off (cleanup P6d): any SIGN-OFF cell that\n",
  "   is filled in, except EXPIRED, or another matrix row with the same SKILL ID\n",
  "   that is signed off (the server sends gateSigned and its words). */\n",
  "function gateSigned_(x){\n",
  "  return !!x && (x.gateSigned === true || (gateWords_(x.signoff) !== '' && !signoffExpired",
  "_(x.signoff)));\n",
  "}\n",
  "/* SIGN-OFF EXPIRED (trimmed, any case) is the tracker's revalidation state,\n",
  "   not signed off (review F3, portalSignoffExpiredV1_). */\n",
  "function signoffExpired_(v){ return String(v == null ? '' : v).trim().toUpperCase() === 'E",
  "XPIRED'; }\n",
  "function gateSignedWords_(x){\n",
  "  x = x || {};\n",
  "  if (x.gateSignedWhy) return String(x.gateSignedWhy);\n",
  "  return 'its SIGN-OFF column reads \\u201c'+String(x.signoff == null ? '' : x.signoff).tri",
  "m()+'\\u201d';\n",
  "}\n",
  "function gateWhy_(x){\n",
  "  x = x || {};\n",
  "  if (x.matrixRow === false) {\n",
  "    return 'There is no row for this skill on the skills matrix, so the tracker has not ma",
  "rked it ready for validation.';\n",
  "  }\n",
  "  if (gateSigned_(x)) {\n",
  "    return 'The skills matrix already shows this skill signed off ('+gateSignedWords_(x)+\n",
  "      '). Approving it again would be a second permanent sign-off.';\n",
  "  }\n",
  "  return 'The tracker has not marked this skill ready for validation. The skills matrix re",
  "ads \\u201c'+\n",
  "    (String(x.readiness || '').trim() || 'blank')+'\\u201d.';\n",
  "}\n",
  "/* What a card or screen calls a skill the gate holds: one already signed off\n",
  "   is said to be signed off, not \"not marked ready\" (cleanup P6c). */\n",
  "function gateLabel_(x){ return gateSigned_(x) ? 'Already signed off on the matrix' : 'Not ",
  "marked ready for validation'; }\n",
  "function overrideNote_(x){\n",
  "  return '<div class=\"note n-warn\"><b>'+gateLabel_(x)+'</b>'+esc(gateWhy_(x))+\n",
  "    ' The counts are information only: they do not open an approval. You may still approve",
  ", but only '+\n",
  "    'as an override. The permanent record is stamped '+OVERRIDE_MARKER_+' with your reason",
  ", in your name, '+\n",
  "    'so the exception is visible to anyone who reads it later.</div>';\n",
  "}\n",
  "/* The marker as the server recognises it (overrideMarkerSpansV1_, review\n",
  "   F1): '[', THRESHOLD, OVERRIDE, ']', brackets required, matched character by\n",
  "   character on the NFKC form, lower-cased, with the invisible characters read\n",
  "   as nothing: any case, any spacing, full-width brackets and letters. The\n",
  "   words alone are the person's own words. Same code as the server's. */\n",
  "var REASON_INVISIBLE_ = /[\\u200B-\\u200D\\u2060\\uFEFF\\u00C2\\u00AD]/g;\n",
  "var REASON_INVISIBLE_ONE_ = /^[\\u200B-\\u200D\\u2060\\uFEFF\\u00C2\\u00AD]$/;\n",
  "var OVERRIDE_FOLDED_ = '\\\\[\\\\s*threshold\\\\s*override\\\\s*\\\\]';\n",
  "function uniNorm_(s, form){ try { return s.normalize(form); } catch (e) { return s; } }\n",
  "function overrideMarkerSpans_(s){\n",
  "  s = String(s == null ? '' : s);\n",
  "  var folded = '', from = [], to = [];\n",
  "  for (var i = 0; i < s.length;) {\n",
  "    var c = s.charCodeAt(i);\n",
  "    var n = c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length &&\n",
  "      s.charCodeAt(i + 1) >= 0xDC00 && s.charCodeAt(i + 1) <= 0xDFFF ? 2 : 1;\n",
  "    var ch = s.substr(i, n);\n",
  "    var f = REASON_INVISIBLE_ONE_.test(ch) ? '' : uniNorm_(ch, 'NFKC').toLowerCase();\n",
  "    for (var k = 0; k < f.length; k++) { folded += f.charAt(k); from.push(i); to.push(i + ",
  "n); }\n",
  "    i += n;\n",
  "  }\n",
  "  var re = new RegExp(OVERRIDE_FOLDED_, 'g'), m, spans = [];\n",
  "  while ((m = re.exec(folded))) spans.push([from[m.index], to[m.index + m[0].length - 1]])",
  ";\n",
  "  return spans;\n",
  "}\n",
  "/* The reason with every marker typed taken out, with the spaces right after\n",
  "   it; nothing else is touched (overrideStrippedV1_). */\n",
  "function overrideStripped_(why){\n",
  "  var s = String(why == null ? '' : why);\n",
  "  for (;;) {\n",
  "    var spans = overrideMarkerSpans_(s);\n",
  "    if (!spans.length) return s;\n",
  "    var out = '', at = 0;\n",
  "    for (var j = 0; j < spans.length; j++) {\n",
  "      out += s.slice(at, spans[j][0]);\n",
  "      at = spans[j][1];\n",
  "      while (at < s.length && (s.charAt(at) === ' ' || s.charAt(at) === '\\t' || s.charAt(a",
  "t) === '\\u00A0')) at++;\n",
  "    }\n",
  "    s = out + s.slice(at);\n",
  "  }\n",
  "}\n",
  "/* An override reason as the server stores it (overrideCanonicalV1_): one\n",
  "   canonical marker in front, then the person's text as typed with only the\n",
  "   markers they typed taken out. The person never has to type it. */\n",
  "function withOverride_(why){\n",
  "  return OVERRIDE_MARKER_ + ' ' + overrideStripped_(why).trim();\n",
  "}\n",
  "/* Letters (\\p{L}) and decimal digits (\\p{Nd}) in any script (review F2); a\n",
  "   browser too old for Unicode property escapes counts the common scripts\n",
  "   instead (the server decides either way). */\n",
  "var REASON_LETTERS_ = (function(){\n",
  "  try { return new RegExp('[\\\\p{L}\\\\p{Nd}]', 'gu'); }\n",
  "  catch (e) {\n",
  "    return /[0-9A-Za-z\\u00AA\\u00B5\\u00BA\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u05",
  "2F\\u05D0-\\u05EA\\u0620-\\u064A\\u0660-\\u0669\\u0904-\\u0939\\u0966-\\u096F\\u0E01-\\u0E30\\u0E50-\\u0",
  "E59\\u3040-\\u30FF\\u4E00-\\u9FFF\\uAC00-\\uD7AF]/g;\n",
  "  }\n",
  "})();\n",
  "/* The reason counted as the server counts it (signoffReasonProblemV1_):\n",
  "   markers out, NFC, invisible characters and whitespace removed, then only\n",
  "   letters and decimal digits count, at least 8. The server decides; this\n",
  "   only keeps the button from offering what it would refuse. */\n",
  "function reasonOwnOk_(why){\n",
  "  var own = uniNorm_(overrideStripped_(why), 'NFC').replace(REASON_INVISIBLE_, '').replace",
  "(/\\s+/g, '');\n",
  "  return (own.match(REASON_LETTERS_) || []).length >= 8;\n",
  "}\n",
  "function staleRefusal_(msg){\n",
  "  var m = String(msg || '').replace(/^(?:Error|Exception):\\s*/, '');\n",
  "  for (var i = 0; i < STALE_REFUSALS_.length; i++) if (STALE_REFUSALS_[i].test(m)) return ",
  "true;\n",
  "  return false;\n",
  "}\n",
  "function refreshAfterStale_(msg, w){\n",
  "  // Gone on to something else while the write was in flight: that screen,\n",
  "  // and anything typed on it, stays; the desk is read underneath (review4 UI 3).\n",
  "  if (movedOn_(w)){\n",
  "    alert(msg + '\\n\\nThe desk will be read again. What you are doing now is left as it is.",
  "');\n",
  "    return reload({ from: w });\n",
  "  }\n",
  "  alert(msg + '\\n\\nThe desk will now reload to show it as it is now.');\n",
  "  S.screen = 'main';\n",
  "  paint(hero('Division desk', 'Refreshing…', 'Reading the desk as it is now.'));\n",
  "  reload();\n",
  "}\n",
  "function approve(){\n",
  "  if (writeBlocked_()) return;\n",
  "  var why = el('why').value.trim();\n",
  "  if (!reasonOwnOk_(why)) { alert('Type why you are approving this, in your own words.'); ",
  "return; }\n",
  "  // Not READY FOR VALIDATION on the matrix: an override, stamped (rule G).\n",
  "  // Either way the server is told which (expect.gate, review F1).\n",
  "  var gate = gateReady_(S.ctx) ? 'ready' : 'override';\n",
  "  // A reason that carries the bracketed marker is sent as typed: the server\n",
  "  // decides (review I6R1-a) and its answer is shown - its I6 refusal while\n",
  "  // the skill is still READY, the rule V refusal (the desk read again) once\n",
  "  // it is not. The page cannot know which, so it says neither itself.\n",
  "  if (gate === 'override') why = withOverride_(why);\n",
  "  var w = beginWrite_(); var b = el('ap'); b.disabled = true; b.textContent = 'Saving…';\n",
  "  if (el('ret')) el('ret').disabled = true;\n",
  "  google.script.run.withSuccessHandler(function(msg){\n",
  "      endWrite_();\n",
  "      if (msg) alert(msg);\n",
  "      // Saved without a word of its own only when the server sent none.\n",
  "      reload({ saved: !msg, from: w });\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      endWrite_();\n",
  "      var msg = (e && e.message) || String(e);\n",
  "      if (staleRefusal_(msg)) return refreshAfterStale_(msg, w);\n",
  "      b.textContent=approveLabel_(); syncDecideBtns();\n",
  "      alert(msg); })\n",
  "    .approveSignoffV1(S.ctx.row, why, S.ctx.requestId||'', signoffExpect_(gate));\n",
  "}\n",
  "function returnSkill(){\n",
  "  if (writeBlocked_()) return;\n",
  "  var why = el('why').value.trim();\n",
  "  if (!reasonOwnOk_(why)) { alert('Type why you are returning this, in your own words.'); ",
  "return; }\n",
  "  var w = beginWrite_(); var b = el('ret'); b.disabled = true; b.textContent = 'Saving…';\n",
  "  if (el('ap')) el('ap').disabled = true;\n",
  "  google.script.run.withSuccessHandler(function(msg){\n",
  "      endWrite_();\n",
  "      if (msg) alert(msg);\n",
  "      // Saved without a word of its own only when the server sent none.\n",
  "      reload({ saved: !msg, from: w });\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      endWrite_();\n",
  "      var msg = (e && e.message) || String(e);\n",
  "      if (staleRefusal_(msg)) return refreshAfterStale_(msg, w);\n",
  "      b.textContent='Return for more evidence'; syncDecideBtns();\n",
  "      alert(msg); })\n",
  "    .returnSignoffV1(S.ctx.row, why, S.ctx.requestId||'', signoffExpect_());\n",
  "}\n",
  "\n",
  "/* ---------------- supervisor — shift strip ---------------- */\n",
  "function paintSupervisor(d){\n",
  "  var hot = d.hotCount || 0;\n",
  "  var h = hero('My shift', d.shift,\n",
  "    (d.trainees||[]).length+' on the line'+\n",
  "    (hot ? ' &middot; <span style=\"color:var(--gold)\">'+hot+' hot tonight</span>' : ' &mid",
  "dot; all quiet'));\n",
  "  h += noticeRow(d.warnings);\n",
  "  // Rule S: a trainee with no recorded shift is on no shift's list. Never a\n",
  "  // silent 0: the count is said (no names - the Training Division has them).\n",
  "  var noShift = Number(d.noShiftCount) || 0;\n",
  "  // shiftScoped false: this supervisor's own shift setting could not be read.\n",
  "  // The server lists nobody and its note says why (fail closed).\n",
  "  var unscoped = d.shiftScoped === false;\n",
  "  if (noShift){\n",
  "    h += '<div class=\"note n-warn\"><b>Shift not recorded</b>'+noShift+\n",
  "         (noShift === 1 ? ' active trainee has' : ' active trainees have')+' no recorded s",
  "hift'+\n",
  "         (unscoped ? '.' : ', so this screen cannot tell whether '+(noShift === 1 ? 'they ",
  "are' : 'any of them are')+' on yours.')+\n",
  "         ' The Training Division has their names.</div>';\n",
  "  }\n",
  "  if (!(d.trainees||[]).length){\n",
  "    if (unscoped) { /* the server's note (above) says why nobody is listed */ }\n",
  "    else if (!noShift) h += '<div class=\"note n-ok\"><b>Nobody on shift</b>No active traine",
  "es are assigned to this shift.</div>';\n",
  "    else h += '<div class=\"note n-info\"><b>Nobody listed on this shift</b>No active traine",
  "e with a recorded shift is on this one.</div>';\n",
  "  } else {\n",
  "    h += '<p class=\"sub\">Swipe the strip. Red wants a look tonight. Each name carries its ",
  "next move.</p>';\n",
  "    h += '<div class=\"strip\">';\n",
  "    d.trainees.forEach(function(t){\n",
  "      if (t.ambiguous) return;                       // rule K1: the notice below, not a t",
  "ile\n",
  "      h += '<div class=\"tile '+(t.urgency||'')+'\">'+\n",
  "           '<div class=\"h\">'+esc(t.name)+'</div>'+\n",
  "           '<div class=\"m\">'+esc(t.phase||'')+' &middot; '+esc(short(t.fto,18)||'no FTO')+",
  "'</div>'+\n",
  "           (t.why ? '<div class=\"flag\">'+esc(t.nextMove && t.nextMove.title ? t.nextMove.t",
  "itle : t.why)+'</div>'\n",
  "                  : '<div class=\"m\" style=\"margin-top:8px;color:var(--ok)\">Clear</div>')+\n",
  "           '</div>';\n",
  "    });\n",
  "    h += '</div>';\n",
  "    h += sec('Everyone', d.trainees.length);\n",
  "    d.trainees.forEach(function(t){\n",
  "      if (t.ambiguous){ h += k1NoticeHtml_(t.notice, t.name); return; }\n",
  "      h += '<div class=\"card\"'+spine(t.urgency||'')+'>'+\n",
  "        '<div class=\"hd\"><span class=\"h\">'+esc(t.name)+'</span>'+lvlChip(t.levelKey,t.leve",
  "l)+'</div>'+\n",
  "        '<div class=\"m\">'+esc(t.phase)+' &middot; '+esc(t.fto||'no FTO')+\n",
  "        ' &middot; last eval '+esc(t.lastEval)+'</div>'+\n",
  "        (t.nextMove ? '<div class=\"flag\">'+esc(t.nextMove.title)+'</div>' : '')+\n",
  "        '</div>';\n",
  "    });\n",
  "  }\n",
  "  if (d.forms && d.forms.length){\n",
  "    h += sec('If something cannot wait')+formCards(d.forms);\n",
  "  }\n",
  "  h += '<div class=\"next\"><b>Deliberately thin</b>You get situational awareness for tonigh",
  "t — not a second Training desk.</div>';\n",
  "  paint(h);\n",
  "}\n",
  "/* The Medical Director's screen. Read only, in every mode: the decision is\n",
  "   recorded on the Training Decision Record form, the tracker files it on\n",
  "   16 DECISIONS RAW and closes the item on its decision queue. This screen\n",
  "   shows what is waiting for a decision and what raised it, and links the form. */\n",
  "function paintMedical(d){\n",
  "  var cases = d.cases || [];\n",
  "  var total = (d.total === undefined) ? cases.length : d.total;\n",
  "  var listed = Array.isArray(d.decisions);\n",
  "  var decisions = listed ? d.decisions : [];\n",
  "  var dTotal = listed ? ((d.decisionsTotal === undefined) ? decisions.length : d.decisions",
  "Total) : 0;\n",
  "  var overdue = decisions.filter(function(x){ return x && x.overdue; }).length;\n",
  "  var warns = d.warnings || [];\n",
  "  var queueUnread = warns.some(function(w){ return /DECISION QUEUE/i.test(String(w)); });\n",
  "  // A note about the tab (no RESOLUTION column: every concern kept open) is not a failure",
  " to read it.\n",
  "  var urgentUnread = warns.some(function(w){ return /URGENT CONCERNS/i.test(String(w)) && ",
  "!isCaution_(w); });\n",
  "\n",
  "  var bits = [];\n",
  "  if (listed) bits.push(dTotal+(dTotal===1?' decision':' decisions')+' waiting for you');\n",
  "  bits.push(total+(total===1?' open urgent concern':' open urgent concerns'));\n",
  "  var h = hero('Medical Direction', 'Clinical review', esc(bits.join(' · '))+\n",
  "    (overdue ? ' &middot; <span style=\"color:var(--gold)\">'+overdue+' overdue</span>' : ''",
  "));\n",
  "  h += warningsHtml_(warns);\n",
  "\n",
  "  h += sec('Decisions waiting for you', listed ? dTotal : undefined);\n",
  "  if (!listed){\n",
  "    h += '<div class=\"note n-warn\"><b>Not listed here</b>This version of Field Training ca",
  "nnot list the '+\n",
  "         'decisions routed to you. Ask the Training Division which decision-queue items ar",
  "e waiting for you.</div>';\n",
  "  } else if (!decisions.length){\n",
  "    h += queueUnread\n",
  "      ? '<div class=\"note n-warn\"><b>Not listed here</b>The decision queue could not be re",
  "ad (see above), '+\n",
  "        'so it is not known whether anything is waiting for you.</div>'\n",
  "      : '<div class=\"note n-ok\"><b>Nothing waiting</b>No decision is routed to you right n",
  "ow.</div>';\n",
  "  } else {\n",
  "    h += '<div class=\"note n-info\"><b>How your decision is recorded</b>Your decision is re",
  "corded on the '+\n",
  "         'Training Decision Record form, not on this page. The item closes when the tracke",
  "r processes your '+\n",
  "         'form response; until then it stays on this list.</div>';\n",
  "    decisions.forEach(function(x){ h += mdDecisionCard(x || {}); });\n",
  "    if (dTotal > decisions.length)\n",
  "      h += '<p class=\"sub\">Showing '+decisions.length+' of '+dTotal+'.</p>';\n",
  "  }\n",
  "\n",
  "  h += sec('Open urgent concerns', total);\n",
  "  if (!total){\n",
  "    h += urgentUnread\n",
  "      ? '<div class=\"note n-warn\"><b>Not listed here</b>Urgent concerns could not be read ",
  "(see above).</div>'\n",
  "      : '<div class=\"note n-ok\"><b>None open</b>No urgent concern is open.</div>';\n",
  "  }\n",
  "  cases.forEach(function(c){\n",
  "    h += k1CautionHtml_(c.caution);                  // rule K1: above the concern it is a",
  "bout\n",
  "    var inner = '<span class=\"bd\">'+\n",
  "      '<span class=\"hd\"><span class=\"h\">'+esc(c.trainee)+'</span>'+\n",
  "      (c.category ? '<span class=\"chip c-pmd\">'+esc(c.category)+'</span>' : '')+'</span>'+",
  "\n",
  "      '<span class=\"m\">Raised by '+esc(c.from)+' &middot; '+esc(c.when)+\n",
  "      (c.book ? ' &middot; in '+esc(c.book) : '')+'</span>'+\n",
  "      (c.what ? '<span class=\"m\" style=\"color:var(--ink-2);margin-top:7px\">'+esc(c.what)+'",
  "</span>' : '')+\n",
  "      // Rule U: STATUS or DATE CLOSED says closed, but no resolution is on the row.\n",
  "      (c.note ? '<span class=\"flag\" style=\"--accent:var(--warn)\">'+esc(c.note)+'</span>' :",
  " '');\n",
  "    if (c.named === false){\n",
  "      // Nobody is named on the row, so there is no record to open.\n",
  "      h += '<div class=\"card\"'+spine('pmd')+'>'+inner+\n",
  "        '<span class=\"m\" style=\"margin-top:7px\">No trainee is named on this concern, so th",
  "ere is no record to open.</span>'+\n",
  "        '</span></div>';\n",
  "    } else {\n",
  "      h += '<button class=\"card act\"'+spine('pmd')+' onclick=\"openRecord('+jsStr(c.trainee",
  ")+')\">'+inner+\n",
  "        '</span><span class=\"go\">&rsaquo;</span></button>';\n",
  "    }\n",
  "  });\n",
  "  if (total > cases.length)\n",
  "    h += '<p class=\"sub\">Showing the '+cases.length+' most recent of '+total+'.</p>';\n",
  "  h += '<div class=\"next\"><b>Read only</b>Nothing on this screen records anything. A conce",
  "rn leaves this list only '+\n",
  "       'when a resolution is recorded on it; items the tracker has closed are not shown. Y",
  "ou see the record that '+\n",
  "       'raised an item, not routine evaluations or reflections.</div>';\n",
  "  paint(h);\n",
  "}\n",
  "\n",
  "/* A decision-queue item as a card: on the Medical Director's list, and\n",
  "   (desk, PR3) on the Division's \"Decisions due\", where an item routed to\n",
  "   the Medical Director is shown read only. The deadline is the server's\n",
  "   (due / overdue / breached); an older server sends only overdue. */\n",
  "function mdDecisionCard(x, desk){\n",
  "  var hrs = (x.hoursLeft === null || x.hoursLeft === undefined || x.hoursLeft === '') ? nu",
  "ll : Number(x.hoursLeft);\n",
  "  if (hrs !== null && isNaN(hrs)) hrs = null;\n",
  "  var dl = x.deadline || (x.overdue ? 'overdue' : (hrs !== null ? 'due' : 'none'));\n",
  "  var over = dl === 'overdue' || dl === 'breached';\n",
  "  var soon = !over && hrs !== null && hrs <= 24;\n",
  "  var theirs = !!desk && x.waitingOn === 'MEDICAL_DIRECTOR';\n",
  "  var clock = over\n",
  "    ? '<span class=\"chip c-stop\">'+(dl === 'breached' ? 'Breached' : 'Overdue')+\n",
  "      (hrs !== null ? ' &middot; '+Math.abs(hrs)+' h past due' : '')+'</span>'\n",
  "    : (dl === 'due' && hrs !== null ? '<span class=\"chip '+(soon ? 'c-warn' : 'c-mute')+'\"",
  ">Due &middot; '+hrs+' h left</span>'\n",
  "                                    : '<span class=\"chip c-mute\">No due date</span>');\n",
  "  // Red only when the window has passed, amber inside its last day.\n",
  "  var h = k1CautionHtml_(x.caution)+'<div class=\"card\"'+spine(over ? 'due' : (soon ? 'soon",
  "' : ''))+'>'+\n",
  "    '<div class=\"hd\"><span class=\"h\">'+esc(x.trainee)+'</span>'+clock+'</div>'+\n",
  "    (theirs ? '<div class=\"m\"><span class=\"chip c-mute\">Waiting on the Medical Director</s",
  "pan></div>' : '')+\n",
  "    '<div class=\"m\" style=\"color:var(--ink);font-weight:600;margin-top:5px\">'+esc(x.item)+",
  "'</div>'+\n",
  "    '<div class=\"m\">Raised '+esc(x.raised || 'no date')+' &middot; due '+esc(x.due || 'no ",
  "date')+'</div>'+\n",
  "    // Joint review PR3-BREACHED-NONDATE-DUE: no Date in column E, so the due time is rais",
  "ed + 72 hours.\n",
  "    // Joint review PJ15 (PJ5-ESTIMATED-WORDING): E may hold a due date typed as text, so ",
  "the card does\n",
  "    // not say the row has none; it says the portal cannot read one.\n",
  "    (x.dueEstimated ? '<div class=\"m\">Column E on this row of 12 DECISION QUEUE holds no d",
  "ate the portal can read '+\n",
  "                      '(blank or typed as text), so the due time is estimated as raised + ",
  "72 hours.</div>' : '');\n",
  "  if (over) h += '<div class=\"flag\" style=\"--accent:var(--stop)\">OVERDUE: the 72-hour wind",
  "ow has passed.'+\n",
  "    (dl === 'breached' ? ' It was due before today, so the tracker\\u2019s daily check repo",
  "rts it as a missed window.' : '')+\n",
  "    '</div>';\n",
  "  h += '<div style=\"margin-top:10px\">'+kv('Status', esc(x.status || 'OPEN'))+\n",
  "       kv('Owner on the queue', esc(x.owner || 'not set'))+'</div>';\n",
  "\n",
  "  var ev = x.evidence || [];\n",
  "  h += '<div class=\"lab\" style=\"margin:12px 0 0\">What raised it</div>';\n",
  "  if (!ev.length){\n",
  "    h += '<div class=\"m\">No record could be matched to this item.</div>';\n",
  "  } else {\n",
  "    ev.forEach(function(e){\n",
  "      e = e || {};\n",
  "      h += '<div class=\"evi\"><div class=\"l\"><b>'+esc(e.label)+'</b>'+(e.when ? ' &middot; ",
  "'+esc(e.when) : '')+'</div>'+\n",
  "           (e.summary ? '<div class=\"v\">'+esc(e.summary)+'</div>' : '')+'</div>';\n",
  "    });\n",
  "  }\n",
  "  // Joint review UI-PR3-2: on the desk, a link the home load did not make\n",
  "  // (not cached) is fetched when asked for (decisionLinkHtml_).\n",
  "  var asked = (desk && x.linkOnRequest && S.decisionLinks) ? S.decisionLinks[x.trainee] : ",
  "null;\n",
  "  var url = x.decisionFormUrl || (asked && asked.url) || '';\n",
  "  if (theirs){\n",
  "    h += '<div class=\"m\" style=\"margin-top:12px\">Read only here: the Medical Director reco",
  "rds this decision on the '+\n",
  "         'Training Decision Record form. It closes when the tracker processes it.</div>';\n",
  "  } else if (desk && x.linkOnRequest && !x.decisionFormUrl){\n",
  "    h += decisionLinkHtml_(x.trainee, asked);\n",
  "  } else if (url){\n",
  "    h += '<a class=\"btn\" href=\"'+esc(url)+'\" target=\"_blank\" rel=\"noopener\">'+\n",
  "         (desk ? 'Record the decision' : 'Record your decision')+'</a>'+\n",
  "         '<div class=\"m\" style=\"margin-top:6px\">Opens the Training Decision Record form in",
  " a new tab.</div>';\n",
  "  } else {\n",
  "    h += '<div class=\"m\" style=\"margin-top:12px\">No button here: form links are switched o",
  "ff in this mode, so this '+\n",
  "         'page cannot open the Training Decision Record for you. Use the form link you alr",
  "eady have'+\n",
  "         (desk ? '.' : ', or ask the Training Division for it.')+'</div>';\n",
  "  }\n",
  "  return h + '</div>';\n",
  "}\n",
  "\n",
  "/* Joint review UI-PR3-2: the Division's home load makes the Training Decision\n",
  "   Record link only from the cache, so the server never opens a form while the\n",
  "   desk loads. When it is not cached, the card offers it: one call for that\n",
  "   trainee (decisionRecordLinkV1), \"Preparing\" while it runs, the link once it\n",
  "   is back, and the server's words with Try again if it fails.\n",
  "   Joint review PJ13 (PJ4-SCROLL-FOCUS-LOST): all of that happens inside the\n",
  "   card's own slot (data-dlink), updated in place - the desk is not painted\n",
  "   again, so the page does not jump to the top - and focus moves to what came\n",
  "   back (the link, or the error). The slot's status line is always on the page\n",
  "   and starts empty, so \"Preparing\" is written into a live region and is\n",
  "   announced. An answer that comes back after the person has gone to another\n",
  "   tab or screen is only kept, and is drawn when the desk is next painted. */\n",
  "function decisionLinkHtml_(trainee, asked){\n",
  "  return '<div class=\"dlink\" data-dlink=\"'+esc(trainee)+'\">'+\n",
  "    '<div class=\"dlink-body\">'+decisionLinkBodyHtml_(trainee, asked)+'</div>'+\n",
  "    '<div class=\"m dlink-status\" role=\"status\" aria-live=\"polite\" tabindex=\"-1\" style=\"mar",
  "gin-top:6px\" '+\n",
  "    'onkeydown=\"decisionLinkKey_(event,'+jsStr(trainee)+')\">'+\n",
  "    decisionLinkStatusHtml_(asked)+'</div></div>';\n",
  "}\n",
  "/* DLINK-DOUBLE-SPACE-SCROLLS (joint review, with PJ28): pressed with Space,\n",
  "   the button gives way to the disabled Preparing button (PJ21) and focus\n",
  "   moves to the status line, which is not a control, so the second Space of\n",
  "   a double press scrolled the page by most of a screen. While the call\n",
  "   runs, Space on the status line does nothing; any other key, and Space\n",
  "   before the press or after the answer, is left to the browser. */\n",
  "function decisionLinkKey_(ev, trainee){\n",
  "  var asked = (S.decisionLinks || {})[trainee];\n",
  "  if (!ev || !asked || !asked.busy) return;\n",
  "  if ((ev.key === ' ' || ev.key === 'Spacebar' || ev.keyCode === 32) && ev.preventDefault)",
  " ev.preventDefault();\n",
  "}\n",
  "/* The slot's live status line: \"Preparing\" while the call runs; and, joint\n",
  "   review PJ14, under a link the server could not fill in (prefilled false:\n",
  "   FormApp could not read the form), that the trainee is not filled in.\n",
  "   Joint review PJ24 (PJ13-OUTCOME-NOT-ANNOUNCED-WHEN-AWAY): it also says how\n",
  "   the call ended, the link ready or no link, so the outcome is announced to\n",
  "   someone whose focus has moved on while it ran (the answer then takes no\n",
  "   focus); the server's words stay in the note above it. */\n",
  "function decisionLinkStatusHtml_(asked){\n",
  "  if (asked && asked.busy) return 'Preparing the Training Decision Record link&hellip;';\n",
  "  if (asked && asked.url && asked.prefilled === false)\n",
  "    return 'The Training Decision Record link is ready. <b>The trainee is not filled in;</",
  "b> choose them on the form.';\n",
  "  if (asked && asked.url) return 'The Training Decision Record link is ready.';\n",
  "  if (asked && asked.error) return 'No link yet: the Training Decision Record link could n",
  "ot be made.';\n",
  "  return '';\n",
  "}\n",
  "/* Joint review PJ21 (PJ13-TRY-AGAIN-DOUBLE-PRESS): while the call runs, the\n",
  "   pressed button stays where it was, disabled and reading \"Preparing\", and\n",
  "   showDecisionLink_ holds the slot at the height it had, so the second press\n",
  "   of a double-click or double-tap lands on the slot, never on the card or\n",
  "   control below it. */\n",
  "function decisionLinkBodyHtml_(trainee, asked){\n",
  "  if (asked && asked.busy)\n",
  "    return '<button type=\"button\" class=\"btn ghost\" style=\"margin-top:12px\" disabled aria-",
  "disabled=\"true\">Preparing&hellip;</button>'+\n",
  "      '<div class=\"m\" style=\"margin-top:6px\">Opens the Training Decision Record form, with",
  " the trainee filled in, once it is ready.</div>';\n",
  "  if (asked && asked.url)\n",
  "    return '<a class=\"btn\" href=\"'+esc(asked.url)+'\" target=\"_blank\" rel=\"noopener\" data-d",
  "link-focus style=\"margin-top:12px\">'+\n",
  "      'Record the decision</a>'+\n",
  "      '<div class=\"m\" style=\"margin-top:6px\">Opens the Training Decision Record form in a ",
  "new tab.</div>';\n",
  "  return (asked && asked.error ? '<div class=\"note n-warn\" data-dlink-focus tabindex=\"-1\" ",
  "style=\"margin-top:12px\">'+\n",
  "                                 '<b>No link yet</b>'+esc(asked.error)+'</div>' : '')+\n",
  "    '<button type=\"button\" class=\"btn ghost\" style=\"margin-top:12px\" onclick=\"getDecisionL",
  "ink_('+jsStr(trainee)+',this)\">'+\n",
  "    (asked && asked.error ? 'Try again' : 'Get the Decision Record link')+'</button>'+\n",
  "    '<div class=\"m\" style=\"margin-top:6px\">Opens the Training Decision Record form, with t",
  "he trainee filled in, once it is ready.</div>';\n",
  "}\n",
  "/* The slots on the page now for that trainee: none on another tab or screen.\n",
  "   Joint review PJ19 (PJ13-DUPLICATE-SLOT-KEY): one trainee can have two open\n",
  "   Division items, so two cards, each with its own slot. The link is the\n",
  "   trainee's, so its state is drawn in every one of their slots, and focus\n",
  "   moves only within the slot whose button was pressed. */\n",
  "function decisionLinkSlots_(trainee){\n",
  "  var all = (document.querySelectorAll && document.querySelectorAll('[data-dlink]')) || []",
  ", out = [];\n",
  "  for (var i = 0; i < all.length; i++) if (all[i].getAttribute('data-dlink') === trainee) ",
  "out.push(all[i]);\n",
  "  return out;\n",
  "}\n",
  "/* Draws the state in place, in every slot of that trainee. focusSlot: the\n",
  "   slot to move focus into (the pressed one, while the person is still\n",
  "   there), or null to leave focus where it is. late: the call's answer, not\n",
  "   the press itself (joint review PJ28, below). */\n",
  "function showDecisionLink_(trainee, focusSlot, late){\n",
  "  var asked = (S.decisionLinks || {})[trainee] || {};\n",
  "  var slots = decisionLinkSlots_(trainee);\n",
  "  for (var i = 0; i < slots.length; i++){\n",
  "    var body = slots[i].querySelector('.dlink-body'), st = slots[i].querySelector('.dlink-",
  "status');\n",
  "    if (body){\n",
  "      // PJ21: busy, the slot keeps the height it had until the answer is drawn.\n",
  "      if (body.style){\n",
  "        if (!asked.busy) body.style.minHeight = '';\n",
  "        else if (!body.style.minHeight && body.offsetHeight) body.style.minHeight = body.o",
  "ffsetHeight + 'px';\n",
  "      }\n",
  "      body.innerHTML = decisionLinkBodyHtml_(trainee, asked);\n",
  "    }\n",
  "    if (st) st.innerHTML = decisionLinkStatusHtml_(asked);\n",
  "  }\n",
  "  if (!focusSlot || slots.indexOf(focusSlot) < 0) return;\n",
  "  var f = asked.busy ? focusSlot.querySelector('.dlink-status') : focusSlot.querySelector(",
  "'[data-dlink-focus]');\n",
  "  if (!f || !f.focus) return;\n",
  "  if (!late) { f.focus(); return; }\n",
  "  var seen = decisionLinkTargetSeen_(f);\n",
  "  if (seen === null) f.focus();\n",
  "  else if (seen) f.focus({ preventScroll: true });\n",
  "}\n",
  "/* Joint review PJ28 (PJ22-SLIVER-UNDER-BAR-STILL-SCROLLS): a sliver of the\n",
  "   pressed card on the screen is not enough, since the sticky bar can cover\n",
  "   it. The answer takes focus only when what takes it (the link, or the note)\n",
  "   is wholly on the screen, below the bar's bottom and above the bottom edge,\n",
  "   and then without scrolling; otherwise focus stays where it is, and the\n",
  "   slot's live status line says how the call ended (PJ24). True or false; null\n",
  "   only where the target cannot be measured at all, which leaves the test of\n",
  "   the card on the screen (getDecisionLink_) to stand on its own. */\n",
  "function decisionLinkTargetSeen_(f){\n",
  "  if (!f || !f.getBoundingClientRect) return null;\n",
  "  var r = f.getBoundingClientRect();\n",
  "  var vh = window.innerHeight || (document.documentElement && document.documentElement.cli",
  "entHeight) || 0;\n",
  "  var bar = document.querySelector ? document.querySelector('.bar') : null;\n",
  "  var b = bar && bar.getBoundingClientRect ? bar.getBoundingClientRect() : null;\n",
  "  var top = b ? Math.max(0, b.bottom) : 0;\n",
  "  return !!r && vh > 0 && r.top >= top - 1 && r.bottom <= vh + 1;\n",
  "}\n",
  "/* btn: the button pressed (its slot takes focus); without it, the first slot. */\n",
  "function getDecisionLink_(trainee, btn){\n",
  "  S.decisionLinks = S.decisionLinks || {};\n",
  "  var pressed = (btn && btn.closest && btn.closest('[data-dlink]')) || decisionLinkSlots_(",
  "trainee)[0] || null;\n",
  "  var cur = S.decisionLinks[trainee];\n",
  "  // Already asked for, or already here: drawn where it was pressed, never a button that d",
  "oes nothing.\n",
  "  if (cur && (cur.busy || cur.url)) { showDecisionLink_(trainee, pressed); return; }\n",
  "  S.decisionLinks[trainee] = { busy: true };\n",
  "  showDecisionLink_(trainee, pressed);\n",
  "  // The answer takes focus only if the person is still on the card they\n",
  "  // pressed (or focus was lost to the page), never from wherever they have\n",
  "  // moved on to. Joint review PJ22 (PJ13-LATE-ANSWER-STILL-SCROLLS): and only\n",
  "  // while that card is on the screen and the screen has not been painted\n",
  "  // again since the press, since focus scrolls to what takes it: after a\n",
  "  // scroll away (wheel or swipe) or another tab and back, the answer is drawn\n",
  "  // in the slot and its status line, and the page stays where it is.\n",
  "  var painted = PAINTS_;\n",
  "  var stillHere = function(){\n",
  "    var a = document.activeElement;\n",
  "    if (!pressed || PAINTS_ !== painted || decisionLinkSlots_(trainee).indexOf(pressed) < ",
  "0) return false;\n",
  "    if (a && a !== document.body && !pressed.contains(a)) return false;\n",
  "    var r = pressed.getBoundingClientRect ? pressed.getBoundingClientRect() : null;\n",
  "    var vh = window.innerHeight || (document.documentElement && document.documentElement.c",
  "lientHeight) || 0;\n",
  "    return !!r && vh > 0 && r.bottom > 0 && r.top < vh;\n",
  "  };\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      var here = stillHere();\n",
  "      S.decisionLinks[trainee] = (r && r.url) ? { url: r.url, prefilled: r.prefilled !== f",
  "alse }\n",
  "        : { error: 'The server answered without a link. Try again.' };\n",
  "      showDecisionLink_(trainee, here ? pressed : null, true);\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      var here = stillHere();\n",
  "      S.decisionLinks[trainee] = { error: (e && e.message) || String(e) };\n",
  "      showDecisionLink_(trainee, here ? pressed : null, true);\n",
  "    })\n",
  "    .decisionRecordLinkV1(trainee);\n",
  "}\n",
  "\n",
  "/* A column this screen depends on is missing. Doctrine: that is a defect to\n",
  "   report, never permission to read the one next to it and hope. */\n",
  "function warnRow(list){\n",
  "  var h = '';\n",
  "  (list||[]).forEach(function(w){\n",
  "    h += '<div class=\"note n-stop\"><b>Cannot read the record</b>'+esc(w)+'</div>';\n",
  "  });\n",
  "  return h;\n",
  "}\n",
  "\n",
  "/* The server's non-blocking notices (data.warnings) on the trainee, FTO and\n",
  "   supervisor screens, said plainly as a note. What reaches these screens is\n",
  "   a caution beside data that was read - today, that Drive would not say\n",
  "   whether the tracker is in the trash - not a missing column, so it does not\n",
  "   go under warnRow's red \"Cannot read the record\". The words are the\n",
  "   server's own. */\n",
  "function noticeRow(list){\n",
  "  var h = '';\n",
  "  (list||[]).forEach(function(w){\n",
  "    if (w) h += '<div class=\"note n-info\"><b>Note</b>'+esc(w)+'</div>';\n",
  "  });\n",
  "  return h;\n",
  "}\n",
  "\n",
  "/* Division and the Medical Director get warnings of both kinds in one list:\n",
  "   a column or tab their screen cannot read (warnRow), and the same caution\n",
  "   the other roles see (noticeRow). The caution is known by the server's own\n",
  "   opening words (portal/00_Config.gs, trashUnconfirmedWarningV1_); anything\n",
  "   else stays a failure to read, which is the safe way round. */\n",
  "var CAUTIONS_ = [/^The portal could not confirm the tracker is not in the Drive trash/,\n",
  "                 // a listed other spreadsheet that opened (portal/85_Merge.gs, otherBookS",
  "tateV1_)\n",
  "                 /^The portal could not confirm that .* is not in the Drive trash/,\n",
  "                 // rule U (D9): every concern is read, and all are kept open, so it is a ",
  "note\n",
  "                 / has no RESOLUTION \\(TCO\\) column, so no concern on it can be read as re",
  "solved/];\n",
  "function isCaution_(w){\n",
  "  for (var i = 0; i < CAUTIONS_.length; i++) if (CAUTIONS_[i].test(String(w || ''))) retur",
  "n true;\n",
  "  return false;\n",
  "}\n",
  "function warningsHtml_(list){\n",
  "  var fail = [], note = [];\n",
  "  (list||[]).forEach(function(w){ (isCaution_(w) ? note : fail).push(w); });\n",
  "  return warnRow(fail) + noticeRow(note);\n",
  "}\n",
  "\n",
  "/* ---------------- the record ---------------- */\n",
  "/* Current first, in full. Everything earlier below it, also in full. The\n",
  "   raw tabs are untouched; this is a reading of them, not a replacement. */\n",
  "\n",
  "function freshRow(list){\n",
  "  if (!list || !list.length) return '';\n",
  "  var h = '<div class=\"fresh\">';\n",
  "  list.forEach(function(f){\n",
  "    var never = f.ago === 'never';\n",
  "    h += '<span class=\"'+(never?'never':'')+'\">'+esc(f.title)+' <b>'+esc(f.ago)+'</b>'+\n",
  "         (f.count>1 ? ' <span style=\"color:var(--ink-3)\">('+f.count+')</span>' : '')+'</sp",
  "an>';\n",
  "  });\n",
  "  return h + '</div>';\n",
  "}\n",
  "\n",
  "/* A menu tool is working: say so on its row until the server answers. */\n",
  "function menuBusy_(row){\n",
  "  if (!row) return function(){};\n",
  "  var m = row.querySelector ? row.querySelector('.m') : null;\n",
  "  var before = m ? m.textContent : '';\n",
  "  row.disabled = true;\n",
  "  if (m) m.textContent = 'Working…';\n",
  "  return function(){ row.disabled = false; if (m) m.textContent = before; };\n",
  "}\n",
  "function refreshQueue(row){\n",
  "  if (writeBlocked_()) return;\n",
  "  var w = beginWrite_();\n",
  "  var done = menuBusy_(row);\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      // The row is put back now, not left for the re-render: if the refresh\n",
  "      // after this fails while the person is doing something else, the desk\n",
  "      // stays up and the row must not sit on \"Working…\" (review3 UI 1).\n",
  "      endWrite_(); done();\n",
  "      alert((r && r.message) || 'Done.');\n",
  "      reload({ from: w });\n",
  "    })\n",
  "    .withFailureHandler(function(e){ endWrite_(); done(); alert((e && e.message) || e); })",
  "\n",
  "    .refreshValidationQueueV1();\n",
  "}\n",
  "\n",
  "function syncMatrixEvidence(row){\n",
  "  if (writeBlocked_()) return;\n",
  "  if (!confirm('Recount the skills matrix from the evidence log, mark skills READY when th",
  "e bars are met, then refresh the sign-off queue?')) return;\n",
  "  var w = beginWrite_();\n",
  "  var done = menuBusy_(row);\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      // The row is put back now, not left for the re-render: if the refresh\n",
  "      // after this fails while the person is doing something else, the desk\n",
  "      // stays up and the row must not sit on \"Working…\" (review3 UI 1).\n",
  "      endWrite_(); done();\n",
  "      alert((r && r.message) || 'Done.');\n",
  "      reload({ from: w });\n",
  "    })\n",
  "    .withFailureHandler(function(e){ endWrite_(); done(); alert((e && e.message) || e); })",
  "\n",
  "    .syncMatrixFromEvidenceV1();\n",
  "}\n",
  "\n",
  "function openFormWait(i){\n",
  "  var list = (BOOT.data && BOOT.data.formWaiting && BOOT.data.formWaiting.list) || [];\n",
  "  var item = list[i];\n",
  "  if (!item) return;\n",
  "  var c = (S.ctx = { formMeta: item, form: null, err: '', from: 'main' });\n",
  "  S.screen = 'formWait';\n",
  "  var req = (S.formWaitReq = (S.formWaitReq || 0) + 1);\n",
  "  render();\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      if (req !== S.formWaitReq || S.screen !== 'formWait' || S.ctx !== c) return;\n",
  "      c.form = r; render();\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      if (req !== S.formWaitReq || S.screen !== 'formWait' || S.ctx !== c) return;\n",
  "      c.err = (e && e.message) || String(e); render();\n",
  "    })\n",
  "    .formResponseDetailV1(item.tab, item.row);\n",
  "}\n",
  "\n",
  "function paintFormWait(){\n",
  "  var c = S.ctx || {};\n",
  "  var meta = c.formMeta || {};\n",
  "  var back = '<button class=\"back\" onclick=\"S.screen=\\'main\\';render()\">&larr; Back</butto",
  "n>';\n",
  "  if (c.err) return paint(hero('Waiting response', meta.trainee || '', '')+back+\n",
  "    '<div class=\"note n-stop\"><b>Cannot open</b>'+esc(c.err)+'</div>');\n",
  "  if (!c.form) return paint(hero('Waiting response', meta.trainee || '', 'Reading the form",
  " response&hellip;')+back);\n",
  "\n",
  "  var p = c.form;\n",
  "  var h = hero(p.kind === 'skills' ? 'Skills log response' : 'Form response',\n",
  "    p.trainee || 'Unnamed trainee',\n",
  "    (p.when || p.stamp || 'no date')+(p.by ? ' · '+esc(p.by) : ''))+back;\n",
  "  // U4-a: read only, nothing here can be cleared and Sync is not offered\n",
  "  // (it is on the Menu tab, for a portal that writes).\n",
  "  var roWhy = canWrite() ? '' : esc(readOnlyWhy_('clear it from this desk'));\n",
  "  if (p.inLog){\n",
  "    h += '<div class=\"note n-ok\"><b>Matched in the evidence log</b>This response id is alr",
  "eady on file. '+\n",
  "         (roWhy || 'You can still clear it from the desk.')+'</div>';\n",
  "  } else if (p.dayHint){\n",
  "    h += '<div class=\"note n-warn\"><b>Same day has evidence</b>Something for this trainee ",
  "is on the log that day, but this response id is not linked. '+\n",
  "         (roWhy || 'Clear from the desk, or Sync matrix from evidence on the Menu tab if s",
  "kills are stuck.')+'</div>';\n",
  "  } else {\n",
  "    h += '<div class=\"note n-warn\"><b>Waiting on ingest</b>Still only on the form-response",
  " tab. '+\n",
  "         (roWhy ? roWhy+' In the tracker, run <b>catchUpUnprocessed</b> if ingest never fi",
  "red.'\n",
  "                : 'Clear it here, or run <b>catchUpUnprocessed</b> in the tracker if inges",
  "t never fired.')+'</div>';\n",
  "  }\n",
  "  h += '<div class=\"panel\"><div class=\"lab\">Tab</div><div style=\"font-size:.93rem\">'+esc(p",
  ".tab)+\n",
  "       ' · row '+esc(String(p.row))+'</div></div>';\n",
  "  (p.fields||[]).forEach(function(f){\n",
  "    h += '<div class=\"fld\"><div class=\"l\">'+esc(f.label)+'</div>'+\n",
  "         '<div class=\"v\">'+esc(f.value)+'</div></div>';\n",
  "  });\n",
  "  if (p.trainee){\n",
  "    h += '<button class=\"btn\" style=\"margin-top:16px\" onclick=\"openRecord('+jsStr(p.traine",
  "e)+')\">'+\n",
  "         'Open personnel record</button>';\n",
  "  }\n",
  "  if (canWrite() && !p.deskCleared){\n",
  "    h += '<div class=\"panel\" style=\"margin-top:14px\"><div class=\"lab\">Clear from this desk",
  " (required)</div>'+\n",
  "         '<textarea id=\"formReviewWhy\" placeholder=\"Why this can leave Waiting on you. Doe",
  "s not ingest or delete the form response.\"></textarea></div>'+\n",
  "         '<button class=\"btn\" id=\"fw-go\" onclick=\"clearFormWait()\">Clear from Waiting on y",
  "ou</button>';\n",
  "  }\n",
  "  h += '<div class=\"next\"><b>What this is</b>'+esc(p.note||'')+'</div>';\n",
  "  paint(h);\n",
  "}\n",
  "\n",
  "function clearFormWait(){\n",
  "  if (writeBlocked_()) return;\n",
  "  var c = S.ctx || {};\n",
  "  var p = c.form || c.formMeta;\n",
  "  if (!p) return;\n",
  "  var why = (el('formReviewWhy') && el('formReviewWhy').value || '').trim();\n",
  "  if (why.length < 8) { alert('Type why you are clearing this from the desk.'); return; }\n",
  "  var w = beginWrite_();\n",
  "  var b = el('fw-go');\n",
  "  if (b) { b.disabled = true; b.textContent = 'Saving…'; }\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      endWrite_();\n",
  "      alert((r && r.message) || 'Cleared.');\n",
  "      reload({ from: w });\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      endWrite_();\n",
  "      if (b) { b.disabled = false; b.textContent = 'Clear from Waiting on you'; }\n",
  "      alert((e && e.message) || e);\n",
  "    })\n",
  "    .reviewFormResponseV1(p.tab, p.row, why);\n",
  "}\n",
  "\n",
  "function openTraineeReport(name){\n",
  "  if (!name || S.reportBusy) return;\n",
  "  S.reportBusy = true;   // one report per tap, not one per tap of an impatient thumb\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(html){\n",
  "      S.reportBusy = false;\n",
  "      var w = window.open('', '_blank');\n",
  "      if (!w){ alert('Allow pop-ups to open the report, then Print → Save as PDF.'); retur",
  "n; }\n",
  "      w.document.open();\n",
  "      w.document.write(html);\n",
  "      w.document.close();\n",
  "    })\n",
  "    .withFailureHandler(function(e){ S.reportBusy = false; alert((e && e.message) || e); }",
  ")\n",
  "    .traineeReportHtmlV1(name);\n",
  "}\n",
  "\n",
  "function copyPortalLink(url){\n",
  "  var u = String(url || '').trim();\n",
  "  if (!u) return;\n",
  "  function ok(){ alert('Copied.\\n\\n' + u); }\n",
  "  if (navigator.clipboard && navigator.clipboard.writeText){\n",
  "    navigator.clipboard.writeText(u).then(ok).catch(function(){\n",
  "      window.prompt('Copy this portal link:', u);\n",
  "    });\n",
  "  } else {\n",
  "    window.prompt('Copy this portal link:', u);\n",
  "  }\n",
  "}\n",
  "\n",
  "function openSettle(i){\n",
  "  var list = (BOOT.data && BOOT.data.duplicateSubs) || [];\n",
  "  var item = list[i];\n",
  "  if (!item) return;\n",
  "  var c = (S.ctx = { settleMeta: item, settle: null, err: '', keepRow: '', from: 'main' })",
  ";\n",
  "  S.screen = 'settle';\n",
  "  var req = (S.settleReq = (S.settleReq || 0) + 1);\n",
  "  render();\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      if (req !== S.settleReq || S.screen !== 'settle' || S.ctx !== c) return;\n",
  "      c.settle = r; render();\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      if (req !== S.settleReq || S.screen !== 'settle' || S.ctx !== c) return;\n",
  "      c.err = (e && e.message) || String(e); render();\n",
  "    })\n",
  "    .duplicatePairDetailV1(item.trainee, item.tab, item.dupKey);\n",
  "}\n",
  "\n",
  "function paintSettle(){\n",
  "  var c = S.ctx || {};\n",
  "  var meta = c.settleMeta || {};\n",
  "  var back = '<button class=\"back\" onclick=\"S.screen=\\'main\\';render()\">&larr; Back</butto",
  "n>';\n",
  "  if (c.err) return paint(hero('Settle', meta.trainee || '', '')+back+\n",
  "    '<div class=\"note n-stop\"><b>Cannot open</b>'+esc(c.err)+'</div>');\n",
  "  if (!c.settle) return paint(hero('Settle', meta.trainee || '', 'Reading both sides&helli",
  "p;')+back);\n",
  "\n",
  "  var p = c.settle;\n",
  "  var hasLocal = (p.sides || []).some(function(s){ return Number(s.row) > 0; });\n",
  "  // PR6 (review RV3BI-N1): one response written twice, every doubled skill.\n",
  "  var many = !!(p.keys && p.keys.length > 1);\n",
  "  var h = hero('Settle', p.trainee,\n",
  "    esc(p.source)+(many ? ' · '+esc((p.skills || []).join(', ')) :\n",
  "                   (p.sides && p.sides[0] && p.sides[0].group ? ' · '+esc(p.sides[0].group",
  ") : '')))+back;\n",
  "  // Rule K1 (PR6, review RV3BI-N2): the two sides may be two people's. The\n",
  "  // caution, and no settle buttons: the server refuses a settlement anyway.\n",
  "  var k1 = p.ambiguous || meta.ambiguous;\n",
  "  if (k1) h += k1CautionHtml_(p.caution || meta.caution);\n",
  "  h += '<div class=\"note n-info\"><b>Both stay on file</b>'+esc(p.why)+\n",
  "       '. Your call is who stands for the record — nothing is deleted.</div>';\n",
  "  if (many){\n",
  "    h += '<div class=\"note n-info\" data-settle=\"response\"><b>One response, '+p.keys.length",
  "+' skills</b>'+\n",
  "         'This response was written twice, and each of these skills has a row from each wr",
  "ite: '+\n",
  "         esc((p.skills || []).join(', '))+'. One judgment settles all of them. '+\n",
  "         '\\u201cThis one stands\\u201d keeps the write the marked row belongs to.</div>';\n",
  "  }\n",
  "\n",
  "  (p.sides || []).forEach(function(s){\n",
  "    var local = Number(s.row) > 0;\n",
  "    var picked = local && String(c.keepRow) === String(s.row);\n",
  "    h += '<div class=\"rec'+(picked?' cur':'')+'\" style=\"margin-top:10px\">'+\n",
  "         '<div class=\"when\"><span>'+(local ? 'Row '+esc(String(s.row)) : 'Other book')+\n",
  "         ' · '+esc(s.when)+\n",
  "         (s.by ? ' · '+esc(s.by) : '')+\n",
  "         (s.book ? ' · in '+esc(s.book) : '')+'</span>'+\n",
  "         (picked ? '<b>Stands</b>' : '')+'</div>';\n",
  "    if (s.group) h += '<div class=\"h\" style=\"margin-top:5px\">'+esc(s.group)+'</div>';\n",
  "    (s.fields||[]).forEach(function(f){\n",
  "      h += '<div class=\"fld\"><div class=\"l\">'+esc(f.label)+'</div>'+\n",
  "           '<div class=\"v\">'+esc(f.value)+'</div></div>';\n",
  "    });\n",
  "    if (canWrite() && local && !k1){\n",
  "      h += '<button class=\"btn '+(picked?'':'ghost')+'\" style=\"margin-top:10px\" '+\n",
  "           'onclick=\"S.ctx.keepRow='+jsStr(String(s.row))+';render()\">'+\n",
  "           (picked ? 'This row stands' : 'Mark this row as the one that stands')+'</button",
  ">';\n",
  "    }\n",
  "    h += '</div>';\n",
  "  });\n",
  "\n",
  "  if (!canWrite()){\n",
  "    h += '<div class=\"flag\" style=\"--accent:var(--warn);margin-top:14px\">'+readOnlyWhy_('s",
  "ettle from Field Training')+'</div>';\n",
  "    return paint(h);\n",
  "  }\n",
  "  if (k1){\n",
  "    h += '<div class=\"note n-warn\" data-k1=\"settle\" style=\"margin-top:14px\"><b>Not offered",
  "</b>'+\n",
  "         'This name is on more than one active row of 01 TRAINEE MASTER, so this pair cann",
  "ot be settled until '+\n",
  "         'the master is corrected. Nothing has been written.</div>';\n",
  "    return paint(h);\n",
  "  }\n",
  "\n",
  "  if (!hasLocal){\n",
  "    h += '<div class=\"note n-warn\" style=\"margin-top:14px\"><b>No row on this book</b>'+\n",
  "         'Both sides live elsewhere. You can still mark Both stand or Not a conflict.</div",
  ">';\n",
  "  }\n",
  "\n",
  "  h += '<div class=\"panel\" style=\"margin-top:14px\"><div class=\"lab\">Your reason (required)",
  "</div>'+\n",
  "       '<textarea id=\"settleWhy\" placeholder=\"Why both stand, why this row, or why this is",
  " not a conflict.\" '+\n",
  "       'oninput=\"syncSettleBtns()\">'+esc(c.whyText||'')+'</textarea></div>';\n",
  "  h += '<button class=\"btn\" id=\"sbBoth\" disabled onclick=\"doSettle(\\'BOTH_STAND\\')\">Both s",
  "tand</button>';\n",
  "  if (hasLocal){\n",
  "    h += '<button class=\"btn\" id=\"sbKeep\" disabled onclick=\"doSettle(\\'KEEP_ROW\\')\">This o",
  "ne stands</button>';\n",
  "  }\n",
  "  h += '<button class=\"btn ghost\" id=\"sbNot\" disabled onclick=\"doSettle(\\'NOT_A_CONFLICT\\'",
  ")\">Not a conflict</button>';\n",
  "  h += '<div class=\"next\"><b>What this does</b>Writes your judgment to PORTAL SETTLEMENTS.",
  " '+\n",
  "       'Raw rows stay. Settle stops raising this pair.</div>';\n",
  "  paint(h);\n",
  "  syncSettleBtns();\n",
  "}\n",
  "\n",
  "function syncSettleBtns(){\n",
  "  var why = (el('settleWhy') && el('settleWhy').value || '').trim();\n",
  "  if (S.ctx) S.ctx.whyText = why;\n",
  "  var ok = why.length >= 8 && !sendHeld_();\n",
  "  var keepOk = ok && S.ctx && Number(S.ctx.keepRow) > 0;\n",
  "  if (el('sbBoth')) el('sbBoth').disabled = !ok;\n",
  "  if (el('sbNot')) el('sbNot').disabled = !ok;\n",
  "  if (el('sbKeep')) el('sbKeep').disabled = !keepOk;\n",
  "}\n",
  "\n",
  "function doSettle(decision){\n",
  "  if (writeBlocked_()) return;\n",
  "  var c = S.ctx || {};\n",
  "  var p = c.settle || c.settleMeta;\n",
  "  if (!p) return;\n",
  "  var why = (el('settleWhy') && el('settleWhy').value || '').trim();\n",
  "  if (why.length < 8) { alert('Type why. It goes on the permanent record in your name.'); ",
  "return; }\n",
  "  if (decision === 'KEEP_ROW' && !(Number(c.keepRow) > 0)) {\n",
  "    alert('Pick which row stands first.'); return;\n",
  "  }\n",
  "  var w = beginWrite_(); syncSettleBtns();\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      endWrite_();\n",
  "      alert((r && r.message) || 'Settled.');\n",
  "      reload({ from: w });\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      endWrite_(); syncSettleBtns();\n",
  "      var msg = (e && e.message) || String(e);\n",
  "      // JI9 (review JI3-PAGE-STALE): the item changed since this screen read\n",
  "      // it (or this page is older than the server): the pair is read again,\n",
  "      // so every skill it covers now is shown before any judgment. Pressing\n",
  "      // again on the old pair would only be refused again.\n",
  "      if (SETTLE_CHANGED_.test(String(msg).replace(/^(?:Error|Exception):\\s*/, '')) && S.s",
  "creen === 'settle' && S.ctx === c){\n",
  "        alert(msg + '\\n\\nThe pair will be read again, so you see what it covers now. Your ",
  "reason is kept; mark a row again if one stands.');\n",
  "        rereadSettle_(c);\n",
  "        return;\n",
  "      }\n",
  "      alert(msg);\n",
  "    })\n",
  "    .settleDuplicateV1(p.trainee, p.tab, p.dupKey, decision, why,\n",
  "                       c.keepRow || '', p.source || (c.settleMeta && c.settleMeta.source) ",
  "|| '',\n",
  "                       // JI3: the skills this screen showed; the server refuses if more a",
  "re open now.\n",
  "                       (p.keys || []).slice());\n",
  "}\n",
  "\n",
  "/* JI9 (review JI3-PAGE-STALE): the settle refusals that mean this screen's\n",
  "   pair is out of date (portal/87_Settle.gs, settleResponseGroupUnlockedV1_). */\n",
  "var SETTLE_CHANGED_ = /This item has changed since you opened it\\.|^Reload the page and tr",
  "y again\\./;\n",
  "/* The open Settle pair read again: the typed reason stays (c.whyText); the\n",
  "   marked row is cleared, since the item may now cover more skills. */\n",
  "function rereadSettle_(c){\n",
  "  var item = c.settleMeta || c.settle || {};\n",
  "  c.settle = null; c.err = ''; c.keepRow = '';\n",
  "  var req = (S.settleReq = (S.settleReq || 0) + 1);\n",
  "  render();\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      if (req !== S.settleReq || S.screen !== 'settle' || S.ctx !== c) return;\n",
  "      c.settle = r; render();\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      if (req !== S.settleReq || S.screen !== 'settle' || S.ctx !== c) return;\n",
  "      c.err = (e && e.message) || String(e); render();\n",
  "    })\n",
  "    .duplicatePairDetailV1(item.trainee, item.tab, item.dupKey);\n",
  "}\n",
  "\n",
  "/* The record is its own screen with its own context. The screen it was opened\n",
  "   from keeps its context in `prev`, and Back puts it back: a trainee or person\n",
  "   sheet returns exactly as it was (phase, counts, loaded forms), instead of\n",
  "   being re-drawn from the record's context, which has none of those. */\n",
  "function openRecord(name){\n",
  "  var c = { name: name, rec: null, from: S.screen, show: {}, prev: S.ctx };\n",
  "  S.ctx = c; S.screen = 'record'; render();\n",
  "  // An answer that arrives after Back belongs to a screen that is gone.\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){ if (S.ctx !== c) return; c.rec = r; render(); })\n",
  "    .withFailureHandler(function(e){ if (S.ctx !== c) return; c.err = (e && e.message) || ",
  "String(e); render(); })\n",
  "    .recordV1(name);\n",
  "}\n",
  "function backFromRecord(){\n",
  "  var c = S.ctx || {};\n",
  "  S.ctx = c.prev || null;\n",
  "  S.screen = (c.from && c.from !== 'record') ? c.from : 'main';\n",
  "  render();\n",
  "  var t = S.ctx;\n",
  "  if ((S.screen === 'trainee' || S.screen === 'person') && t && t.name && !t.detailLoaded ",
  "&& !t.detailError)\n",
  "    loadPersonDetail_(t.name, S.screen, t);\n",
  "}\n",
  "\n",
  "function paintRecord(){\n",
  "  var c = S.ctx || {};\n",
  "  var back = '<button class=\"back\" onclick=\"backFromRecord()\">&larr; Back</button>';\n",
  "  if (c.err) return paint(hero('The whole record', c.name, '')+back+\n",
  "    '<div class=\"note n-stop\"><b>Cannot open</b>'+esc(c.err)+'</div>');\n",
  "  if (!c.rec) return paint(hero('The whole record', c.name, 'Reading the record&hellip;')+",
  "back);\n",
  "\n",
  "  var r = c.rec;\n",
  "  // Rule K1: the notice and nothing else - no count, no \"Nothing on file\".\n",
  "  if (r.ambiguous && !r.sections.length && r.notice){\n",
  "    return paint(hero('The whole record', r.name, '')+back+warningsHtml_(r.warnings)+k1Not",
  "iceHtml_(r.notice));\n",
  "  }\n",
  "  var h = hero('The whole record', r.name,\n",
  "    r.total+(r.total===1?' submission on file':' submissions on file')+\n",
  "    '. Nothing has been removed.') + back;\n",
  "  h += k1CautionHtml_(r.caution);\n",
  "\n",
  "  if (r.partial) h += '<div class=\"note n-info\"><b>Part of the record</b>'+esc(r.scopeNote",
  ")+'</div>';\n",
  "  // A listed other spreadsheet left out of this record (D11) is said here too.\n",
  "  h += warningsHtml_(r.warnings);\n",
  "  if (r.duplicates) h += '<div class=\"note n-warn\"><b>'+r.duplicates+\n",
  "    ' possible duplicate'+(r.duplicates===1?'':'s')+'</b>Two submissions of the same kind ",
  "on the '+\n",
  "    'same day. Both are kept and both are shown. Which one stands is your call.</div>';\n",
  "  if (!r.sections.length) h += '<div class=\"note n-info\"><b>Nothing on file</b>No submissi",
  "ons '+\n",
  "    'have been recorded for this person yet.</div>';\n",
  "\n",
  "  r.sections.forEach(function(part){\n",
  "    h += sec(part.title, part.count);\n",
  "    h += '<p class=\"sub\" style=\"margin-top:-4px\">Most recent '+esc(part.newestAgo)+'</p>';",
  "\n",
  "    part.current.forEach(function(x){ h += recCard(x, true); });\n",
  "    if (part.earlier.length){\n",
  "      var open = !!(S.ctx.show||{})[part.key];\n",
  "      h += '<button class=\"more\" onclick=\"toggleEarlier(\\''+esc(part.key)+'\\')\">'+\n",
  "           (open ? 'Hide' : 'Show')+' '+part.earlier.length+' earlier '+\n",
  "           (part.earlier.length===1?'submission':'submissions')+'</button>';\n",
  "      if (open) part.earlier.forEach(function(x){ h += recCard(x, false); });\n",
  "    }\n",
  "  });\n",
  "\n",
  "  h += '<div class=\"next\"><b>Where this comes from</b>Every row is read straight from the ",
  "tab the '+\n",
  "       'form wrote it to. Nothing is edited, moved or deleted to build this screen.</div>'",
  ";\n",
  "  paint(h);\n",
  "}\n",
  "\n",
  "function toggleEarlier(key){\n",
  "  S.ctx.show = S.ctx.show || {};\n",
  "  S.ctx.show[key] = !S.ctx.show[key];\n",
  "  render();\n",
  "}\n",
  "\n",
  "function recCard(s, isCurrent){\n",
  "  var cls = 'rec' + (s.possibleDuplicate ? ' dup' : (isCurrent ? ' cur' : ''));\n",
  "  var h = '<div class=\"'+cls+'\"><div class=\"when\"><span>'+esc(s.when)+\n",
  "    (s.by ? ' &middot; '+esc(s.by) : '')+\n",
  "    (s.book ? ' &middot; in '+esc(s.book) : '')+'</span>'+\n",
  "    (isCurrent ? '<b>Current</b>' : '<span>'+esc(s.ago)+'</span>')+'</div>';\n",
  "  if (s.group) h += '<div class=\"h\" style=\"margin-top:5px\">'+esc(s.group)+'</div>';\n",
  "  if (s.possibleDuplicate) h += '<div class=\"m\" style=\"color:var(--stop);margin-top:5px\">'",
  "+\n",
  "    'Possible duplicate - another submission of this kind on the same day.</div>';\n",
  "  else if (s.settledDuplicate) h += '<div class=\"m\" style=\"color:var(--ink-3);margin-top:5",
  "px\">'+\n",
  "    'Settled — Division already recorded how this pair stands.</div>';\n",
  "  (s.fields||[]).forEach(function(f){\n",
  "    h += '<div class=\"fld\"><div class=\"l\">'+esc(f.label)+'</div>'+\n",
  "         '<div class=\"v\">'+esc(f.value)+'</div></div>';\n",
  "  });\n",
  "  return h + '</div>';\n",
  "}\n",
  "\n",
  "/* Re-read the desk. Each call is numbered (S.act, shared with beginWrite_),\n",
  "   and remembers the screen it was asked from - after a write, the screen\n",
  "   and context that write was sent from (reload({from: w})) - so its answer\n",
  "   can tell whether the person has moved on or started anything since.\n",
  "\n",
  "   reload({saved:true}) is only for a save that showed no message of its own\n",
  "   (\"Got it\", \"Record it\", approve/return when the server sent no text, Back\n",
  "   to my record after a filed reflection): if the re-read then fails, the\n",
  "   person is told the change was saved and only the re-read failed. Every\n",
  "   other caller has just shown the server's own message, which says what\n",
  "   happened - and it may be \"Nothing added\" - so it calls a plain reload(),\n",
  "   as does the stale-refusal path, where nothing was written: no claim\n",
  "   either way (review3 UI 3). */\n",
  "/* Take one refreshV1 answer into BOOT. A read that succeeded means nothing\n",
  "   on the page is stale any more. */\n",
  "function takeRefresh_(r){\n",
  "  r = r || {};\n",
  "  var before = BOOT.data;\n",
  "  BOOT.viewer = r.viewer || BOOT.viewer;\n",
  "  BOOT.data = r.data || {};\n",
  "  keepCoachDrafts_(before, BOOT.data);\n",
  "  BOOT.mode = r.mode || BOOT.mode;\n",
  "  takeMayWrite_(r);\n",
  "  if (r.portalUrl !== undefined) BOOT.portalUrl = r.portalUrl;\n",
  "  BOOT.error = r.error || '';\n",
  "  BOOT.errorCode = r.errorCode || '';\n",
  "  BOOT.deferred = false;\n",
  "  S.stale = false;\n",
  "  S.staleNow = false;\n",
  "  S.blockedTry = null;\n",
  "  S.updatedOn = '';   // the screen about to be painted is read as it is now\n",
  "}\n",
  "\n",
  "function reload(opt){\n",
  "  var saved = !!(opt && opt.saved);\n",
  "  var seq = ++S.act;\n",
  "  S.reloadSeq = seq;\n",
  "  // A read of the desk is on its way: Read the desk again stays off until it\n",
  "  // has answered (readingDesk_). Pressed meanwhile it would overtake this\n",
  "  // read, and after a write this read is the one that takes the write's own\n",
  "  // screen down; left up, a filed note sat in its box one keystroke from\n",
  "  // being filed again (review5 UI 1).\n",
  "  S.readingSeq = seq;\n",
  "  // A write's own refresh: its screen's send buttons stay off meanwhile (sendHeld_).\n",
  "  S.readFrom = (opt && opt.from) || null;\n",
  "  if (S.stale) showNotice_(stripHtml_());\n",
  "  // Where the person was: where the write that asked for this was sent from\n",
  "  // (beginWrite_), or else here. A person still there is shown the desk;\n",
  "  // one who has moved on keeps their screen (review4 UI 3).\n",
  "  var from = (opt && opt.from) || here_();\n",
  "  google.script.run.withSuccessHandler(function(r){\n",
  "    // A newer refresh is on its way; its answer is the one to show.\n",
  "    if (S.reloadSeq !== seq) return;\n",
  "    S.readingSeq = 0;\n",
  "    takeRefresh_(r);\n",
  "    // The person has moved on since this was asked for: a write started (and\n",
  "    // may still be in flight), or they are on another screen, or on one\n",
  "    // opened since - for something else, or the same thing again (movedOn_,\n",
  "    // review5 UI 3). Repainting would throw away what\n",
  "    // they typed there (review3 UI 4), so the desk underneath is updated and\n",
  "    // the strip under the bar says so. The desk itself holds nothing typed,\n",
  "    // so it is repainted unless a write has started from it; so is \"Could\n",
  "    // not refresh\". A tracker that cannot be read is said at once, whatever\n",
  "    // the screen.\n",
  "    var newer = S.act !== seq || S.busy;\n",
  "    var away = S.screen !== 'main' && S.screen !== 'refreshFailed' && movedOn_(from);\n",
  "    if (!BOOT.error && (newer || away)){\n",
  "      S.updatedOn = S.screen;\n",
  "      paintChrome_();\n",
  "      return;\n",
  "    }\n",
  "    S.screen = 'main'; render();\n",
  "  }).withFailureHandler(function(e){\n",
  "    var why = String((e && e.message) || e || 'unknown');\n",
  "    // A newer refresh is on its way and will say how it went.\n",
  "    if (S.reloadSeq !== seq) return;\n",
  "    S.readingSeq = 0;\n",
  "    // Either way, what is on screen may now be out of date, so no write\n",
  "    // starts from it until the desk has been read again (writeBlocked_).\n",
  "    S.stale = true;\n",
  "    S.staleWhy = why;\n",
  "    S.staleNow = false;\n",
  "    // The person has moved on - another screen or one opened since, or a\n",
  "    // write started (perhaps still in flight) since this refresh was asked\n",
  "    // for. Taking the screen\n",
  "    // over would throw away what they are doing, so it is only said, here\n",
  "    // and in the strip under the bar.\n",
  "    if (S.act !== seq || S.busy || movedOn_(from)){\n",
  "      showNotice_(stripHtml_());\n",
  "      // \"Saved\" is said only when nothing newer has started: over a write in\n",
  "      // flight, or one sent since, it would read as being about that one\n",
  "      // (review3 UI 2). With only navigation since, it names the earlier change.\n",
  "      alert('The desk could not be refreshed: '+why+'\\n\\n'+\n",
  "            (saved && S.act === seq && !S.busy ? 'Your earlier change was saved; only the ",
  "re-read after it failed. ' : '')+\n",
  "            'What is on screen may be out of date, so changes are paused until the desk ca",
  "n be read again '+\n",
  "            '(Read the desk again, at the top of the screen).');\n",
  "      return;\n",
  "    }\n",
  "    // The refresh failed, not whatever came before it - and what came before\n",
  "    // may have been a refusal (nothing written) as easily as a save. The\n",
  "    // screen still up is out of date (a stale decision, \"Refreshing…\", a menu\n",
  "    // tool on \"Working…\"), so it is replaced, with a way to read the desk again.\n",
  "    S.ctx = null;\n",
  "    S.refreshErr = why;\n",
  "    S.refreshSaved = saved;\n",
  "    S.screen = 'refreshFailed';\n",
  "    render();\n",
  "  }).refreshV1();\n",
  "}\n",
  "/* Said only straight after the re-read failed, on the screen it was asked\n",
  "   from: a write held on an out-of-date page stays on its own screen (see\n",
  "   writeBlocked_), so this screen is never about an earlier failure. */\n",
  "function paintRefreshFailed(){\n",
  "  paint(hero('Field Training', 'Could not refresh', '')+\n",
  "    '<div class=\"note n-stop\"><b>This screen could not be read again</b>'+esc(S.refreshErr",
  " || '')+'</div>'+\n",
  "    (S.refreshSaved\n",
  "      ? '<div class=\"note n-ok\"><b>Your change was saved</b>The server accepted it; only t",
  "he re-read after it '+\n",
  "        'failed. The desk is not shown until it can be read as it is now.</div>'\n",
  "      : '<div class=\"note n-info\"><b>What this means</b>Only the re-read failed. The messa",
  "ge you saw just before '+\n",
  "        'this still says what happened. The desk is not shown until it can be read as it i",
  "s now.</div>')+\n",
  "    '<button class=\"btn\" onclick=\"startLine()\">Try again</button>');\n",
  "}\n",
  "\n",
  "/* \"Read the desk again\", on the Out of date note. The desk is read again\n",
  "   underneath and the screen is left as it is - a form may hold what the\n",
  "   person typed, and that is never thrown away (review4 UI 1) - with the\n",
  "   \"Desk updated\" note, as when a refresh answers after the person moved on\n",
  "   (reload). On the desk itself nothing is typed, so the desk is repainted\n",
  "   as it is now. A failure leaves the page out of date and says so in the\n",
  "   same note. Once the read succeeds a write from the screen is sent again;\n",
  "   advance, release and close still carry what the screen showed\n",
  "   (interface C), so a sheet read before a change is refused by the server\n",
  "   rather than acted on twice. */\n",
  "/* A read of the desk is on its way - this one, or a refresh (reload), such\n",
  "   as the one after a write - and is the newest: its answer clears the note\n",
  "   or says the read failed, so Read the desk again is off until then. */\n",
  "function readingDesk_(){ return !!S.readingSeq && S.readingSeq === S.reloadSeq; }\n",
  "function readDeskAgain(){\n",
  "  // Not while a write is in flight: its own refresh reads the desk when it\n",
  "  // answers, and this older read must not land after it (review4 UI 2). Nor\n",
  "  // while that refresh, or any read, is still out: this one would overtake\n",
  "  // it and leave the write's own screen up (review5 UI 1).\n",
  "  if (S.busy || readingDesk_()) return;\n",
  "  var seq = S.reloadSeq = ++S.act;   // any refresh still pending is older than this one\n",
  "  S.readingSeq = seq;\n",
  "  S.readFrom = null;\n",
  "  showNotice_(stripHtml_());\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      if (S.reloadSeq !== seq) return;   // a newer read is on its way; its answer is the ",
  "one to show\n",
  "      S.readingSeq = 0;\n",
  "      takeRefresh_(r);\n",
  "      if (!BOOT.error && S.screen !== 'main' && S.screen !== 'refreshFailed'){\n",
  "        S.updatedOn = S.screen;\n",
  "        paintChrome_();\n",
  "        return;\n",
  "      }\n",
  "      S.screen = 'main'; render();\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      if (S.reloadSeq !== seq) return;\n",
  "      S.readingSeq = 0;\n",
  "      S.stale = true;\n",
  "      S.staleWhy = String((e && e.message) || e || 'unknown');\n",
  "      S.staleNow = true;\n",
  "      showNotice_(stripHtml_());\n",
  "    })\n",
  "    .refreshV1();\n",
  "}\n",
  "\n",
  "/* Open the desk afresh: on first load (a deferred boot), and Try again on\n",
  "   \"Could not refresh\", \"Could not open\" and a tracker that cannot be read.\n",
  "   The read is numbered like reload's: an answer older than a read asked for\n",
  "   since is ignored, so it can never put back the record from before a\n",
  "   change (review4 UI 2). */\n",
  "function startLine(){\n",
  "  showNotice_('');\n",
  "  var seq = S.reloadSeq = ++S.act;   // any refresh still pending is older than this one\n",
  "  paint(hero('Field Training', 'Opening…',\n",
  "    'Loading your desk. If Google asks for permission, allow it — then this page continues",
  ".'));\n",
  "  google.script.run\n",
  "    .withSuccessHandler(function(r){\n",
  "      if (S.reloadSeq !== seq) return;   // a newer read is on its way; its answer is the ",
  "one to show\n",
  "      takeRefresh_(r);\n",
  "      S.screen = 'main';\n",
  "      render();\n",
  "      // Inbox is heavy (FormApp / response tabs) — fill it in the background.\n",
  "      if (!BOOT.error && BOOT.viewer && BOOT.viewer.role === 'TRAINING_DIVISION') ensureDi",
  "visionInbox_();\n",
  "    })\n",
  "    .withFailureHandler(function(e){\n",
  "      if (S.reloadSeq !== seq) return;   // a newer read is on its way and will say how it",
  " went\n",
  "      var msg = String((e && e.message) || e || 'unknown');\n",
  "      paint(hero('Field Training', 'Could not open', '')+\n",
  "        '<div class=\"note n-stop\"><b>Blocked</b>'+esc(msg)+'</div>'+\n",
  "        '<div class=\"note n-info\"><b>Do this in order</b>'+\n",
  "        '1. Open the <b>SCEMS Portal</b> Apps Script editor.<br>'+\n",
  "        '2. Run <b>authorizePortalNow</b> — finish every Google permission screen '+\n",
  "        '(Advanced → Go to SCEMS Portal if shown).<br>'+\n",
  "        '3. Deploy → Manage deployments → Edit → <b>New version</b> → Deploy.<br>'+\n",
  "        '4. Settings must be: Execute as <b>Me</b>, Who has access: '+\n",
  "        '<b>Anyone with a Google account</b> (not Anyone).<br>'+\n",
  "        '5. Open the /exec link in an Incognito window signed into one account only.'+\n",
  "        '</div>'+\n",
  "        '<button class=\"btn\" onclick=\"startLine()\">Try again</button>');\n",
  "    })\n",
  "    .refreshV1();\n",
  "}\n",
  "\n",
  "watchBarPadding_();\n",
  "try {\n",
  "  if (BOOT.deferred) startLine();\n",
  "  else render();\n",
  "} catch (bootErr) {\n",
  "  try {\n",
  "    document.getElementById('view').innerHTML =\n",
  "      '<div class=\"hero\"><h1>Field Training could not start</h1>' +\n",
  "      '<p class=\"sub\">The page loaded but the script crashed while starting. ' +\n",
  "      'In the Apps Script editor run authorizePortalNow, then Deploy → New version.</p></d",
  "iv>' +\n",
  "      '<div class=\"note n-stop\"><b>Error</b>' + String((bootErr && bootErr.message) || boo",
  "tErr) + '</div>';\n",
  "  } catch (e2) {}\n",
  "}\n",
  "</script>\n",
  "</body>\n",
  "</html>\n"
].join('');


/* ======================================================================
 * END OF FILE
 *
 * If you cannot see this block at the bottom of Code.gs, the paste was
 * cut short. Select everything, delete it, and paste again.
 *
 * Or run portalPasteCheck from the Run dropdown; it says so either way.
 * ====================================================================== */

var PORTAL_BUILD = 'b7fd621a';

function portalPasteCheck() {
  var msg = (typeof PORTAL_PAGE_HTML === 'string' && PORTAL_PAGE_HTML.length > 1000)
    ? 'The paste is complete. ' + PORTAL.VERSION + ', build ' + PORTAL_BUILD +
      ', page is ' + PORTAL_PAGE_HTML.length + ' characters.'
    : 'The paste is INCOMPLETE. Select everything in this file, delete it, ' +
      'and paste the whole file again.';
  Logger.log(msg);
  return msg;
}
