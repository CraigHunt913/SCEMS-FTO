/**
 * SCEMS Field Training Tracker — 00_core
 *
 * Shared plumbing: the spreadsheet handle, dates, logging, locks, mail
 * budget.
 *
 *
 * What the blocks these came from used to say, kept because for several
 * of them it is the only record of why they exist:
 *
 *   Foundation layer: delivery mode, logging, sheet access, header-verified
 *   readers, batch writers, sanitization, locks, mail, identifiers, dates.
 *   RULES THIS FILE ENFORCES PROJECT-WIDE
 *   - Delivery mode is read from the SCEMS_LIVE_MODE script property at the
 *   moment of every send. A Properties failure means TEST mode. No code
 *   path may consult a load-time snapshot for delivery decisions.
 *   - A header mismatch is a reported defect, never an authorization to
 *   clear a sheet. verifyHeadersV20_1_() reports; nothing here erases.
 *   - Every user-supplied string written to a sheet passes through
 *   sanitizeCellV20_1_() so `=`, `+`, `-`, `@` prefixes cannot become
 *   executable formulas.
 *   - Locks are single-level. Acquiring a script lock while one is already
 *   held by this execution throws immediately (misuse), instead of
 *   deadlocking or stacking.
 */

/* ---------------------------------------------------------------- *
 *  Spreadsheet access
 * ---------------------------------------------------------------- */

function ss() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getSheetOrNullV20_1_(name) {
  try { return ss().getSheetByName(name); } catch (e) { return null; }
}

function requireSheetV20_1_(name) {
  var sh = getSheetOrNullV20_1_(name);
  if (!sh) throw new Error('Required sheet is missing: "' + name + '". Nothing was written.');
  return sh;
}

/* ---------------------------------------------------------------- *
 *  Delivery mode : single source of truth
 * ---------------------------------------------------------------- */

/** True when the stored flag says LIVE. Any Properties failure = test. */
function isLiveMode_() {
  try {
    return PropertiesService.getScriptProperties()
      .getProperty(LIVE_FLAG_KEY) === 'LIVE';
  } catch (e) {
    return false;
  }
}

function isTestMode_() {
  return !isLiveMode_();
}

/** Turns live delivery on. Confirmation dialog when a UI is present. */
function goLive() {
  var deny8 = editorOnlyV20_8_('goLive'); if (deny8) return deny8;
  var denyV20_2 = denyV20_2_('CHANGE DELIVERY MODE');
  if (denyV20_2) return denyV20_2;
  var ui = null;
  try { ui = SpreadsheetApp.getUi(); } catch (e) {}
  if (ui) {
    var warn =
      'GO LIVE\n\n' +
      'This stops rerouting mail to the test inbox. From the moment you\n' +
      'confirm, alerts go to real people:\n\n' +
      '   Division Chief of Training : ' + CONFIG.TCO_EMAIL + '\n' +
      '   Chief                      : ' + CONFIG.CHIEF_EMAIL + '\n' +
      '   Assistant Chief            : ' + CONFIG.ACHIEF_EMAIL + '\n' +
      '   Medical Director           : ' + CONFIG.MD_EMAIL + '\n' +
      '   Shift supervisors          : per shift, see 99_config\n\n' +
      'Overdue notices, urgent concerns, unsafe scores and 72-hour\n' +
      'breaches all start delivering.\n\nContinue?';
    if (ui.alert('Go Live', warn, ui.ButtonSet.YES_NO) !== ui.Button.YES) {
      Logger.log('Go-live cancelled. Still in test mode.');
      return 'Cancelled. Still in test mode.';
    }
  }
  PropertiesService.getScriptProperties().setProperty(LIVE_FLAG_KEY, 'LIVE');
  var msg = 'LIVE.\n\nMail is going to real recipients from now on.\n\n' +
            'Run whichMode() to confirm. Reverse at any time with backToTestMode().';
  Logger.log(msg);
  systemLog_('BLOCKER', 'GO LIVE : TEST MODE OFF',
    'Outbound mail is now delivering to real recipients. ' + SCEMS_VERSION);
  if (ui) ui.alert(msg);
  return msg;
}

/** Reverses go-live. Everything reroutes to the test inbox. */
function backToTestMode() {
  var deny8 = editorOnlyV20_8_('backToTestMode'); if (deny8) return deny8;
  var denyV20_2 = denyV20_2_('CHANGE DELIVERY MODE');
  if (denyV20_2) return denyV20_2;
  PropertiesService.getScriptProperties().setProperty(LIVE_FLAG_KEY, 'TEST');
  var msg = 'Back in TEST MODE.\n\nAll mail reroutes to ' + CONFIG.TEST_INBOX +
            '.\nNothing was lost. Delivery to real recipients has stopped.';
  Logger.log(msg);
  systemLog_('WARN', 'RETURNED TO TEST MODE', 'Mail rerouting to the test inbox. ' + SCEMS_VERSION);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) {}
  return msg;
}

/** Reports the stored flag, the effective mode, the recipients by role,
 *  and any conflict. There is no second copy of the truth to disagree
 *  with in v20.1, so the only reportable conflict is an unreadable
 *  Properties store — which itself forces test mode. */
function whichMode() {
  var deny8 = editorOnlyV20_8_('whichMode'); if (deny8) return deny8;
  var flag = '(unreadable)';
  var readable = true;
  try {
    flag = PropertiesService.getScriptProperties().getProperty(LIVE_FLAG_KEY) || '(never set)';
  } catch (e) { readable = false; }
  var live = isLiveMode_();
  var L = [];
  L.push('SCEMS ' + SCEMS_VERSION + ' mode check');
  L.push('');
  L.push('Stored flag     : ' + flag);
  L.push('Effective mode  : ' + (live ? 'LIVE' : 'TEST'));
  L.push('');
  if (live) {
    L.push('Delivery recipients by role:');
    L.push('  FTO Program Director       : ' + (CONFIG.FTO_PROGRAM_DIRECTOR || '(not set)'));
    L.push('  Division Chief of Training : ' + CONFIG.TCO_EMAIL);
    L.push('  Chief                      : ' + CONFIG.CHIEF_EMAIL);
    L.push('  Assistant Chief            : ' + CONFIG.ACHIEF_EMAIL);
    L.push('  Medical Director           : ' + CONFIG.MD_EMAIL);
    L.push('  Program copy               : ' + CONFIG.SUPERVISOR_EMAILS);
    Object.keys(SHIFT_SUPERVISORS_V19).forEach(function (s) {
      var v = SHIFT_SUPERVISORS_V19[s];
      L.push('  Shift ' + s + ' supervisor         : ' + v.email +
        (v.assist ? ' (+ ' + v.assist + ')' : ''));
    });
  } else {
    L.push('Everything reroutes to ' + CONFIG.TEST_INBOX + '.');
    L.push('Run goLive() when ready.');
  }
  if (!readable) {
    L.push('');
    L.push('CONFLICT: the Properties store could not be read. The system is');
    L.push('forcing TEST mode until it can. No mail reaches real recipients.');
  }
  var msg = L.join('\n');
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) {}
  return msg;
}

function whichModeV19() {
  var deny8 = editorOnlyV20_8_('whichModeV19'); if (deny8) return deny8;
  return whichMode();
}

/** Version report: source constant plus runtime facts. */
function versionReportV20_1() {
  var deny8 = editorOnlyV20_8_('versionReportV20_1'); if (deny8) return deny8;
  var msg = [
    'SCEMS source version : ' + buildLabelV20_8_(),
    'Writer version stamp : ' + SCEMS_WRITER_VERSION,
    'Effective mode       : ' + (isLiveMode_() ? 'LIVE' : 'TEST'),
    'Spreadsheet          : ' + ss().getId(),
    'Timezone             : ' + Session.getScriptTimeZone()
  ].join('\n');
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) {}
  return msg;
}

/* ---------------------------------------------------------------- *
 *  System log
 * ---------------------------------------------------------------- */

/** Appends one row to 18 SYSTEM LOG. Never throws into a caller: logging
 *  must not be able to break the operation being logged.
 *  v20.8 (round 5 TR33): returns true when the row was written to 18 SYSTEM
 *  LOG, false when it went to Logger instead (no 18 SYSTEM LOG, or the write
 *  failed). Callers that ignore the result are unchanged. */
function systemLog_(severity, event, detail) {
  try {
    var sh = getSheetOrNullV20_1_(TAB.LOG);
    if (!sh) { Logger.log('[' + severity + '] ' + event + ' : ' + detail); return false; }
    var row = Math.max(sh.getLastRow() + 1, 5);
    if (sh.getMaxRows() < row) sh.insertRowsAfter(sh.getMaxRows(), 20);
    sh.getRange(row, 1, 1, 5).setValues([[
      new Date(), String(severity || 'INFO'), String(event || ''),
      sanitizeCellV20_1_(String(detail || '').slice(0, 900)),
      Session.getActiveUser().getEmail() || '(unknown)'
    ]]);
    return true;
  } catch (e) {
    Logger.log('systemLog_ failed: ' + e + ' | ' + severity + ' ' + event + ' ' + detail);
    return false;
  }
}

/* ---------------------------------------------------------------- *
 *  Normalization, sanitization, identifiers, dates
 * ---------------------------------------------------------------- */

var STRAY_V19 = 'Â';

function stripStrayV19_(s) { return String(s).split(STRAY_V19).join(''); }

/** Display cleanup: trims and collapses interior whitespace.
 *  v20.8 (review5 finding 1): also removes the invisible zero-width characters
 *  U+200B, U+200C, U+200D and U+FEFF before the collapse. JS \s includes
 *  U+FEFF, so a U+FEFF between two letters became a space here while
 *  normalizeNameV20_1_ deletes it, and a caller that cleaned a name before
 *  normalising it built a different key from one that normalised the raw
 *  cell. normalizeNameV20_1_(cleanNameV20_1_(x)) === normalizeNameV20_1_(x)
 *  now holds for every x. */
function cleanNameV20_1_(s) {
  // the regex is inline (not a top-level var) so no load order can leave it undefined
  return stripStrayV19_(String(s == null ? '' : s)).replace(/[\u200B\u200C\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ').trim();
}

/** Join key: cleaned, case-folded. Names are for people; keys are for code.
 *  v20.8 (rule B' Normalise, shared with the portal): String; remove the stray
 *  U+00C2 and the zero-width characters U+200B, U+200C, U+200D and U+FEFF
 *  (invisible, so a key drops them); U+00A0 is a space; collapse internal
 *  whitespace; trim; lower-case. The zero-width characters used to survive
 *  (U+200B..U+200D) or become a space (U+FEFF), so a CURRENT PHASE pasted with
 *  a leading U+200B did not read as Phase 4. cleanNameV20_1_ removes the same
 *  zero-width characters (review5 finding 1), so cleaning first gives the
 *  same key. */
function normalizeNameV20_1_(s) {
  // the regex is inline (not a top-level var) so no load order can leave it undefined
  return cleanNameV20_1_(String(s == null ? '' : s).replace(/[\u200B\u200C\u200D\uFEFF]/g, '')).toLowerCase();
}

/** Formula-injection guard. A leading = + - @ or tab becomes a literal. */
function sanitizeCellV20_1_(v) {
  if (typeof v !== 'string') return v;
  return /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
}

/** New durable identifier. Prefix + UUID fragment; collision-checked by
 *  the writers that persist them. */
function newIdV20_1_(prefix) {
  return String(prefix) + '-' + Utilities.getUuid().slice(0, 18);
}

function parseDateSafeV20_1_(v) {
  if (v instanceof Date && !isNaN(v.getTime())) return v;
  if (v == null || v === '') return null;
  // v20.8 (A-D08): a date-only answer such as '2026-08-06' - what a Google
  // Forms date question returns - is a calendar day where the program runs.
  // new Date('2026-08-06') reads it as midnight UTC, which in Eastern time is
  // 8 PM the evening BEFORE, so every v20.x SHIFT DATE landed a day early.
  var ymd = /^\s*(\d{4})-(\d{2})-(\d{2})\s*$/.exec(String(v));
  if (ymd) {
    var dl = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
    return isNaN(dl.getTime()) ? null : dl;
  }
  var d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

/** v20.8 (rule B' R6, shared with the portal). The release rule's date reader,
 *  deliberately stricter than parseDateSafeV20_1_. A cell is readable as a date
 *  only when it holds a valid Date, or text in ISO form - yyyy-mm-dd,
 *  yyyy-mm-ddThh:mm or yyyy-mm-ddThh:mm:ss, local (script time zone) time -
 *  that names a real calendar date and time. Anything else returns null: other
 *  text ('11/10', '10/01/2026', a date with a space before the time), a plain
 *  number, an invalid Date, or an impossible date such as '2026-13-01' or
 *  '2026-10-00' (no roll-over). parseDateSafeV20_1_ reads '11/10' as
 *  2001-11-10 and 46000 as a moment in 1970, which opened the release window
 *  years early (fail open). It is used for the 12 DECISION QUEUE Raised time,
 *  PHASE START DATE and the 16 DECISIONS RAW TIMESTAMP; every other caller
 *  keeps parseDateSafeV20_1_. */
function readableDateV20_8_(v) {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
  if (typeof v !== 'string') return null;
  var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(v);
  if (!m) return null;
  var p = [1, 2, 3, 4, 5, 6].map(function (i) { return m[i] === undefined ? 0 : Number(m[i]); });
  var d = new Date(p[0], p[1] - 1, p[2], p[3], p[4], p[5]);
  if (isNaN(d.getTime()) || d.getFullYear() !== p[0] || d.getMonth() !== p[1] - 1 || d.getDate() !== p[2] ||
      d.getHours() !== p[3] || d.getMinutes() !== p[4] || d.getSeconds() !== p[5]) return null;
  return d;
}

function dateKeyV20_1_(d) {
  var x = parseDateSafeV20_1_(d);
  return x ? Utilities.formatDate(x, Session.getScriptTimeZone() || 'America/New_York', 'yyyy-MM-dd') : '';
}

/** True when the date is today or earlier (shift dates may not be future). */
function notFutureV20_1_(d) {
  var x = parseDateSafeV20_1_(d);
  if (!x) return false;
  var end = new Date(); end.setHours(23, 59, 59, 999);
  return x.getTime() <= end.getTime();
}

function isValidEmailV20_1_(s) {
  return /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(String(s || '').trim());
}

/* ---------------------------------------------------------------- *
 *  Locking : single-level only
 * ---------------------------------------------------------------- */

var LOCK_HELD_V20_1_ = { held: false, label: '' };

/** Runs fn under the script lock. Nested acquisition throws by design. */
function withScriptLockV20_1_(label, timeoutMs, fn) {
  if (LOCK_HELD_V20_1_.held) {
    throw new Error('Nested lock acquisition blocked: "' + label +
      '" requested while "' + LOCK_HELD_V20_1_.label + '" holds the lock.');
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(timeoutMs || 30000)) {
    throw new Error('Could not obtain the script lock for "' + label +
      '" within ' + (timeoutMs || 30000) + ' ms.');
  }
  LOCK_HELD_V20_1_.held = true;
  LOCK_HELD_V20_1_.label = label;
  try {
    return fn();
  } finally {
    LOCK_HELD_V20_1_.held = false;
    LOCK_HELD_V20_1_.label = '';
    lock.releaseLock();
  }
}

/** v20.8 (round 6b TR46). While not null, the alerts that code which can run
 *  under the script lock asks for (alertOrDeferV20_8_) are kept here, to be
 *  shown once the lock is let go (withScriptLockAlertsAfterV20_8_). */
var UI_ALERTS_DEFERRED_V20_8_ = null;

/** v20.8 (round 6b TR46). Shows `text` in an alert, as
 *  `try { SpreadsheetApp.getUi().alert(text); } catch (e) {}` did; or, inside
 *  withScriptLockAlertsAfterV20_8_, keeps it to be shown after the lock. */
function alertOrDeferV20_8_(text) {
  if (UI_ALERTS_DEFERRED_V20_8_) { UI_ALERTS_DEFERRED_V20_8_.push(String(text)); return; }
  try { SpreadsheetApp.getUi().alert(text); } catch (e) {}
}

/** v20.8 (round 6b TR46). withScriptLockV20_1_(label, timeoutMs, fn), but the
 *  alerts fn asks for through alertOrDeferV20_8_ are shown after the lock is
 *  let go, in the order asked, whether fn returned or threw: a modal alert
 *  never waits for the person while this execution holds the lock. */
function withScriptLockAlertsAfterV20_8_(label, timeoutMs, fn) {
  var outer = UI_ALERTS_DEFERRED_V20_8_, mine = [];
  UI_ALERTS_DEFERRED_V20_8_ = mine;
  try {
    return withScriptLockV20_1_(label, timeoutMs, fn);
  } finally {
    UI_ALERTS_DEFERRED_V20_8_ = outer;
    mine.forEach(function (m) { alertOrDeferV20_8_(m); });
  }
}

/* ---------------------------------------------------------------- *
 *  Header-verified reading and batch writing
 * ---------------------------------------------------------------- */

/** Reads a system table by its header row. Returns headers, a HEADER→index
 *  map (upper-cased keys), and data rows. Read-only. */
function readTableV20_1_(sheetName, headerRow) {
  var sh = getSheetOrNullV20_1_(sheetName);
  if (!sh) return { ok: false, problem: 'missing sheet', sheet: null, headers: [], col: {}, rows: [], firstDataRow: 0 };
  var hr = headerRow || 4;
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var headers = sh.getRange(hr, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h == null ? '' : h).trim();
  });
  var col = {};
  headers.forEach(function (h, i) { if (h) col[h.toUpperCase()] = i; });
  // v20.4: a renamed header still answers to its canonical name, so the 235
  // places that look a column up by name keep working after the rename.
  headers.forEach(function (h, i) {
    var canon = canonicalHeaderV20_4_(h, sheetName);
    if (canon && col[canon] === undefined) col[canon] = i;
  });
  var lastRow = sh.getLastRow();
  var rows = lastRow > hr
    ? sh.getRange(hr + 1, 1, lastRow - hr, lastCol).getValues()
    : [];
  return { ok: true, problem: '', sheet: sh, headers: headers, col: col, rows: rows, firstDataRow: hr + 1 };
}

/** Verifies that required headers exist. REPORTS ONLY. This function is
 *  the v20.1 replacement for every "header wrong → clear the sheet" path:
 *  a mismatch is returned to the caller as a defect, and the caller must
 *  refuse to write — never erase. */
function verifyHeadersV20_1_(sheetName, headerRow, requiredHeaders) {
  var t = readTableV20_1_(sheetName, headerRow);
  if (!t.ok) return { ok: false, missing: requiredHeaders.slice(), extra: [], problem: t.problem };
  var missing = [];
  requiredHeaders.forEach(function (h) {
    if (!(String(h).toUpperCase() in t.col)) missing.push(h);
  });
  return { ok: missing.length === 0, missing: missing, extra: [], problem: missing.length ? 'missing headers' : '' };
}

/** v20.8 (B-15 / A-R05). The last row below the header that holds real data.
 *  An unticked checkbox holds FALSE, so Sheets' getLastRow() counts a column
 *  of armed-but-empty checkboxes as data; 20 SKILL VALIDATION QUEUE was armed
 *  to its last physical row and every append landed below ~2,000 blank rows.
 *  A row counts as real when any cell holds something other than '' or FALSE.
 *  Returns headerRow when there is no data. Pass `rows` (values from
 *  headerRow+1 down) when the caller already read them. */
function lastRealRowV20_8_(sheet, headerRow, rows) {
  var hr = headerRow || 4;
  var vals = rows;
  if (!vals) {
    var last = sheet.getLastRow();
    if (last <= hr) return hr;
    vals = sheet.getRange(hr + 1, 1, last - hr, Math.max(sheet.getLastColumn(), 1)).getValues();
  }
  for (var i = vals.length - 1; i >= 0; i--) {
    var r = vals[i] || [];
    for (var j = 0; j < r.length; j++) {
      var v = r[j];
      if (v !== '' && v !== null && v !== undefined && v !== false) return hr + 1 + i;
    }
  }
  return hr;
}

/** v20.8 (B-15). READ-ONLY. Where a sheet's padding sits: rows below the
 *  header that hold only '' or FALSE (an unticked checkbox). `interior` lists
 *  each run of such rows that has a real row somewhere below it (appends never
 *  reuse those rows); `tail` counts the padding rows below the last real row.
 *  Returns { lastReal, lastRow, tail, interior: [{ from, to, rows }], interiorRows }. */
function paddingRunsV20_8_(sheet, headerRow) {
  var hr = headerRow || 4;
  var out = { lastReal: hr, lastRow: 0, tail: 0, interior: [], interiorRows: 0 };
  if (!sheet) return out;
  var last = sheet.getLastRow();
  out.lastRow = last;
  if (last <= hr) return out;
  var vals = sheet.getRange(hr + 1, 1, last - hr, Math.max(sheet.getLastColumn(), 1)).getValues();
  var runStart = 0;
  for (var i = 0; i < vals.length; i++) {
    var row = hr + 1 + i, r = vals[i] || [], real = false;
    for (var j = 0; j < r.length && !real; j++) {
      var v = r[j];
      if (v !== '' && v !== null && v !== undefined && v !== false) real = true;
    }
    if (real) {
      if (runStart) {
        out.interior.push({ from: runStart, to: row - 1, rows: row - runStart });
        out.interiorRows += row - runStart;
      }
      runStart = 0;
      out.lastReal = row;
    } else if (!runStart) {
      runStart = row;
    }
  }
  out.tail = last - out.lastReal;
  return out;
}

/** v20.8 (B-15): RECORD checkboxes go on real queue rows only, as they are
 *  written. Harmless when the queue has no RECORD column. */
function armQueueRecordBoxesV20_8_(sheet, firstRow, count) {
  if (!sheet || !count) return;
  try {
    var hdr = sheet.getRange(4, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0];
    var c = -1;
    hdr.forEach(function (h, i) { if (String(h || '').trim().toUpperCase() === 'RECORD') c = i; });
    if (c < 0) return;
    sheet.getRange(firstRow, c + 1, count, 1).insertCheckboxes();
  } catch (e) { systemLog_('WARN', 'QUEUE CHECKBOXES NOT ARMED', String(e)); }
}

/** v20.8.1 (Phase 3c T7). The tabs the portal also appends to, under its own
 *  project's lock: one row to these goes in with Sheet.appendRow
 *  (appendRowsHeaderMappedV20_1_). A function: TAB is defined after this file. */
function sharedAppendTabsV20_8_() {
  return [TAB.SKILL_VALIDATION, TAB.SKILL_SIGNOFF, TAB.ARCHIVE, TAB.ASSIGNMENTS];
}

/** v20.8.1 (Phase 3c T7). READ-ONLY. The row an appendRow of `row` landed on:
 *  searched from the bottom up (another execution may have appended after it),
 *  matching the cells in `cols` (the required headers' columns; a Date
 *  matches a Date within a second, as a sheet may not keep milliseconds).
 *  0 when it is not found in the last 200 rows. */
function appendedRowV20_8_(sh, headerRow, row, cols) {
  var keys = (cols || []).filter(function (c) { return c !== undefined && c >= 0; });
  var last = sh.getLastRow();
  if (!keys.length || last <= headerRow) return 0;
  var from = Math.max(headerRow + 1, last - 199);
  var vals = sh.getRange(from, 1, last - from + 1, Math.max(sh.getLastColumn(), row.length)).getValues();
  var same = function (a, b) {
    if (a instanceof Date || b instanceof Date) {
      return a instanceof Date && b instanceof Date && Math.abs(a.getTime() - b.getTime()) < 1000;
    }
    return String(a == null ? '' : a) === String(b == null ? '' : b);
  };
  for (var i = vals.length - 1; i >= 0; i--) {
    if (keys.every(function (c) { return same(vals[i][c], row[c]); })) return from + i;
  }
  return 0;
}

/** Appends objects as rows in ONE setValues call, mapping by header name.
 *  Refuses (throws) if any required header is absent — it never invents
 *  columns and never clears anything. Strings are sanitized. Returns the
 *  1-based first row written and the count. */
function appendRowsHeaderMappedV20_1_(sheetName, headerRow, objects, requiredHeaders) {
  if (!objects || !objects.length) return { firstRow: 0, count: 0 };
  var check = verifyHeadersV20_1_(sheetName, headerRow, requiredHeaders || []);
  if (!check.ok) {
    throw new Error('Refusing to write to "' + sheetName + '": missing header(s) ' +
      check.missing.join(', ') + '. Run applyMigrationV20_1() or repair the header row. No data was written.');
  }
  var t = readTableV20_1_(sheetName, headerRow);
  var sh = t.sheet;
  var width = t.headers.length;
  var out = objects.map(function (obj) {
    var row = new Array(width).fill('');
    Object.keys(obj).forEach(function (k) {
      var i = t.col[k.toUpperCase()];
      if (i !== undefined) row[i] = sanitizeCellV20_1_(obj[k]);
    });
    return row;
  });
  // v20.8 (B-15): on the skill queue, directly under the last REAL row, so
  // checkbox padding BELOW the last real row is skipped. A padding run with a
  // real row under it (the live queue: 99-2084, real row at 2085) is NOT
  // reused, so appends still land below it until that run is dealt with by
  // the governed step reconciliationPreviewV20_8 (item 6) describes.
  // Other tabs keep getLastRow(): a row of formulas that evaluate to '' reads
  // as empty and must never be written over.
  var lastUsed = sheetName === TAB.SKILL_VALIDATION
    ? lastRealRowV20_8_(sh, headerRow || 4, t.rows) : sh.getLastRow();
  // v20.8.1 (Phase 3c T7): the portal appends to 20, 21, 17 and 92 under its
  // own project's lock, which does not exclude this one. Between the
  // getLastRow above and a setValues below, a portal row could land on the
  // row this write then overwrites (a permanent sign-off the portal had
  // already reported as written). One row to one of those tabs is therefore
  // written with Sheet.appendRow, a single atomic append that lands below
  // whatever is there. On 20 only when no padding sits below the last real
  // row: with padding, the row still goes directly under the last real row
  // (B-15), where the portal's appendRow (below the padding) never lands.
  if (out.length === 1 && sharedAppendTabsV20_8_().indexOf(sheetName) >= 0 &&
      (sheetName !== TAB.SKILL_VALIDATION || lastUsed >= sh.getLastRow())) {
    sh.appendRow(out[0]);
    var at = appendedRowV20_8_(sh, headerRow || 4, out[0], (requiredHeaders || []).map(function (h) {
      return t.col[String(h).toUpperCase()]; }));
    if (sheetName === TAB.SKILL_VALIDATION) {
      if (at) armQueueRecordBoxesV20_8_(sh, at, 1);
      else systemLog_('WARN', 'QUEUE CHECKBOXES NOT ARMED', 'the appended row could not be found again; tick RECORD is not armed on it');
    }
    return { firstRow: at || sh.getLastRow(), count: 1 };
  }
  var start = Math.max(lastUsed + 1, (headerRow || 4) + 1);
  var needed = start + out.length - 1;
  if (sh.getMaxRows() < needed) sh.insertRowsAfter(sh.getMaxRows(), needed - sh.getMaxRows() + 20);
  var range = sh.getRange(start, 1, out.length, width);
  range.clearDataValidations();
  range.setValues(out);
  if (sheetName === TAB.SKILL_VALIDATION) armQueueRecordBoxesV20_8_(sh, start, out.length);
  return { firstRow: start, count: out.length };
}

/* ---------------------------------------------------------------- *
 *  Mail : every send decides mode at send time
 * ---------------------------------------------------------------- */

/** Cleans a recipient list: splits, validates, dedupes. */
function safeRecipientList_(to) {
  var seen = {};
  var clean = String(to == null ? '' : to).split(/[,;\s]+/).filter(function (a) {
    if (!isValidEmailV20_1_(a)) return false;
    var k = a.toLowerCase();
    if (seen[k]) return false;
    seen[k] = true;
    return true;
  });
  return clean.join(',');
}

function sendMail_(to, subject, body) {
  var clean = safeRecipientList_(to);
  if (!clean) {
    Logger.log('sendMail skipped, no valid recipient for: ' + subject);
    systemLog_('WARN', 'MAIL SKIPPED', subject);
    return;
  }
  try {
    if (isTestMode_()) {
      MailApp.sendEmail(CONFIG.TEST_INBOX, '[TEST MODE] ' + subject,
        'Would have gone to: ' + clean + '\n\n' + body);
      systemLog_('TEST', 'MAIL ROUTED TO TEST INBOX', subject + ' | intended: ' + clean);
      return;
    }
    MailApp.sendEmail(clean, subject, body);
    systemLog_('INFO', 'MAIL SENT', subject + ' | to: ' + clean);
  } catch (err) {
    systemLog_('ERROR', 'MAIL FAILED', subject + ' | ' + err);
    throw err;
  }
}

function sendHtmlMail_(to, subject, textBody, htmlBody) {
  var clean = safeRecipientList_(to);
  if (!clean) {
    systemLog_('WARN', 'MAIL SKIPPED', subject);
    return;
  }
  try {
    if (isTestMode_()) {
      MailApp.sendEmail({
        to: CONFIG.TEST_INBOX,
        subject: '[TEST MODE] ' + subject,
        body: 'Would have gone to: ' + clean + '\n\n' + textBody,
        htmlBody: htmlBody
      });
      systemLog_('TEST', 'MAIL ROUTED TO TEST INBOX', subject + ' | intended: ' + clean);
      return;
    }
    MailApp.sendEmail({ to: clean, subject: subject, body: textBody, htmlBody: htmlBody });
    systemLog_('INFO', 'MAIL SENT', subject + ' | to: ' + clean);
  } catch (err) {
    systemLog_('ERROR', 'MAIL FAILED', subject + ' | ' + err);
    throw err;
  }
}

function escHtmlV19_(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* ---------------------------------------------------------------- *
 *  Control dials : label-keyed, never fixed-row
 * ---------------------------------------------------------------- */

/** Reads a numeric dial from 00 README - CONTROL by its label in column A.
 *  Falls back to the supplied default and logs once if the label moved. */
function controlDialV20_1_(label, fallback) {
  var sh = getSheetOrNullV20_1_(TAB.CONTROL);
  if (sh) {
    var last = Math.min(sh.getLastRow(), 60);
    var vals = sh.getRange(1, 1, last, 2).getValues();
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][0] || '').trim() === label) {
        var n = Number(vals[i][1]);
        if (!isNaN(n) && n > 0) return n;
      }
    }
  }
  systemLog_('WARN', 'CONTROL DIAL FALLBACK', label + ' not found; using ' + fallback);
  return fallback;
}

/* ---------------------------------------------------------------- *
 *  Menu
 * ---------------------------------------------------------------- */




/* ---------------------------------------------------------------- *
 *  Mail quota
 * ---------------------------------------------------------------- */

/** Recipients held back from bulk mail so that safety alerts can always
 *  send. A consumer Google account allows 100 recipients a day; a Monday
 *  run of traineeStatusCards plus supervisorDigest can consume most of it,
 *  and the alerts that matter most — an unsafe skill outcome, a 72-hour
 *  breach — are the ones that happen later in the day.
 *
 *  Bulk senders call the guard below and stop when they would eat into the
 *  reserve. Alert paths deliberately do NOT call it: the reserve exists for
 *  them, and an alert that cannot send must fail loudly rather than politely
 *  decline. */
var MAIL_ALERT_RESERVE_V20_2 = 25;

/** True when one more bulk message may be sent. Logs once when it starts
 *  refusing, so a truncated run is never silent. */
function mailBudgetOkV20_2_(purpose, alreadySent) {
  var left = 0;
  try { left = MailApp.getRemainingDailyQuota(); } catch (e) { return true; }
  if (left > MAIL_ALERT_RESERVE_V20_2) return true;
  if (!alreadySent || alreadySent === 1) {
    systemLog_('ERROR', 'MAIL BUDGET EXHAUSTED',
      purpose + ' stopped: ' + left + ' recipient(s) left, holding ' +
      MAIL_ALERT_RESERVE_V20_2 + ' back for safety alerts.');
  }
  return false;
}

/** Wraps a bulk run: reports what did not go out instead of failing silently
 *  part-way through. */
function reportBulkTruncationV20_2_(purpose, sent, unsent) {
  if (!unsent.length) return;
  var msg = purpose + ' sent ' + sent + ' message(s) and STOPPED. ' + unsent.length +
    ' did not go out because the daily mail quota is nearly gone:\n\n  ' +
    unsent.slice(0, 30).join('\n  ') +
    (unsent.length > 30 ? '\n  …and ' + (unsent.length - 30) + ' more' : '') +
    '\n\nThe remaining quota is held back so unsafe-outcome and 72-hour ' +
    'breach alerts can still send today. Consumer Google accounts allow 100 ' +
    'recipients a day; Workspace accounts allow 1,500.';
  systemLog_('ERROR', 'BULK MAIL TRUNCATED', purpose + ' | ' + unsent.length + ' unsent');
  // This is the message that exists to tell you a send was cut short, and it
  // fires exactly when the daily quota is nearly gone - so the most likely
  // thing to stop it is the very condition it is reporting. Swallowing that
  // left the log saying the run was truncated and nothing saying the warning
  // about it never arrived either.
  // v20.8 (round 8, D7 / R10): through sendMail_, like every other alert, so in
  // TEST mode it goes to the test inbox and reaches nobody else. It called
  // MailApp directly, which mailed the real Division Chief of Training in TEST.
  try {
    sendMail_(CONFIG.TCO_EMAIL, 'SCEMS : ' + purpose + ' was truncated', msg);
  } catch (e) {
    systemLog_('ERROR', 'TRUNCATION ALERT UNDELIVERED',
      'The warning about ' + purpose + ' could not be sent either: ' +
      (e && e.message ? e.message : e) + '. The detail is in this log and in the ' +
      'execution transcript, and nowhere else.');
  }
  Logger.log(msg);
}

/* ---- ported from master (effective winner) ---- */
function parseDateV19_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return value;
  var parsed = new Date(String(value || ''));
  return isNaN(parsed.getTime()) ? null : parsed;
}

/* ---- ported from master (effective winner) ---- */
function dateKeyV19_(value) {
  if (!(value instanceof Date) || isNaN(value.getTime())) return '';
  return Utilities.formatDate(value, 'America/New_York', 'yyyy-MM-dd');
}

/* ---- ported from master (effective winner) ---- */
function dateMsV19_(value) {
  return value instanceof Date && !isNaN(value.getTime()) ? value.getTime() : 0;
}

/* ---- ported from master (effective winner) ---- */
function ensureSheetCapacityV19_(sh, rows, cols) {
  if (sh.getMaxRows() < rows) sh.insertRowsAfter(sh.getMaxRows(), rows - sh.getMaxRows());
  if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
}

function definedV19_(name) {
  try { return typeof eval(name) === 'function'; } catch (e) { return false; }
}

function uniqueCountV19_(values) {
  var seen = Object.create(null);   // Phase 3b T-N5: a value such as '__proto__' counts like any other
  values.forEach(function (v) {
    var key = String(v || '').trim();
    if (key) seen[key] = true;
  });
  return Object.keys(seen).length;
}

function yesV19_(value) {
  return /^(yes|true|y|1)$/i.test(String(value || '').trim());
}

function positiveIntV19_(value) {
  var n = Number(value);
  return isFinite(n) && n >= 1 && Math.floor(n) === n;
}

function rangesIntersect_(a, b) {
  return a.getRow() <= b.getLastRow() && a.getLastRow() >= b.getRow() &&
    a.getColumn() <= b.getLastColumn() && a.getLastColumn() >= b.getColumn();
}
