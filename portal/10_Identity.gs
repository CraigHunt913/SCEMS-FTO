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
