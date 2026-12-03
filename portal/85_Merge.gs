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
