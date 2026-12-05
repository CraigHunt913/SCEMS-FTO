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
    // Phase 3c P1: a queue that was not read is a caution beside the release,
    // never silence. canClear is the rule as it was: this says what is not known.
    var queueWhy = queueUnreadV1_();
    if (queueWhy) out.warnings.push('Skill sign-offs still waiting on Division: not known. ' + queueWhy);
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
  // Phase 3c P1: without its TRAINEE or RECORD STATUS column no request can be
  // read as anybody's open one (queueUnreadV1_ says why): none is listed, and
  // the screens say "Not known" - not requests that name nobody.
  if (t.col['TRAINEE'] === undefined || t.col['RECORD STATUS'] === undefined) return [];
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

/** What is wrong with the evaluation tab, in a sentence, or ''.
 *  Phase 3c P2 (acceptance check 1): it names the fix as well, and every
 *  role's screen carries it (evalUnreadV1_), not only the Division desk. */
function evalHeaderProblemV1_() {
  var t = readTabAllV1_(PORTAL.TAB.EVAL);
  if (!t.ok) {
    return PORTAL.TAB.EVAL + ' is not in this spreadsheet, so no shift evaluation can be read: when anybody was ' +
      'last evaluated, and how many evaluations they have, is not known. If the tab was renamed, the owner of the ' +
      'tracker gives it back its name, ' + PORTAL.TAB.EVAL + '.';
  }
  var missing = [];
  if (headerIndexV1_(t, EVAL_TRAINEE_HEADERS_V1) < 0) missing.push('one naming the trainee');
  if (headerIndexV1_(t, EVAL_DATE_HEADERS_V1) < 0) missing.push('one holding the date');
  return missing.length
    ? PORTAL.TAB.EVAL + ' is missing ' + missing.join(' and ') + ', so nothing on ' +
      'these screens can say when anybody was last evaluated. Nothing is being guessed at. If a header in ' +
      'row ' + PORTAL.HEADER_ROW + ' was changed, the owner of the tracker puts it back.'
    : '';
}

/* ---------------- a tab that was not read is said, never a zero (Phase 3c P1, P2) ----------------
   Acceptance check 1: an unreadable or renamed tab is reported, never shown as
   zeros. 05 SKILLS PROGRESS (PT-PJ9, 'Not read'), 04 ('Not known') and 12
   DECISION QUEUE (PJ3, 'Not known') already were. 20 SKILL VALIDATION QUEUE,
   02 FTO SHIFT EVAL RAW and PORTAL COACHING were not: renamed, the Division
   desk said 'Queue clear', the FTO saw every trainee 'never evaluated', the
   supervisor every trainee 'hot', and the trainee 'No evaluation on file
   yet', with no word on any of those screens. Each helper below is '' when
   its tab was read (no rows is then a real answer), and otherwise one
   sentence that names the tab and what the owner does about it. The reads
   are the cached ones the screens make anyway. */

/** Why 20 SKILL VALIDATION QUEUE was not read, or ''. openQueueV1_ needs its
 *  TRAINEE and RECORD STATUS columns: without either, no row reads as OPEN. */
function queueUnreadV1_() {
  var tab = PORTAL.TAB.QUEUE;
  var t = readTabAllV1_(tab);
  if (!t.ok) {
    return tab + ' is not in this spreadsheet, so no skill sign-off request can be read: whether one is waiting ' +
      'is not known. If the tab was renamed, the owner of the tracker gives it back its name, ' + tab + '.';
  }
  var missing = ['TRAINEE', 'RECORD STATUS'].filter(function (h) { return t.col[h] === undefined; });
  return missing.length
    ? tab + ' has no ' + missing.join(' or ') + ' column, so no skill sign-off request can be read: whether ' +
      'one is waiting is not known. If a header in row ' + PORTAL.HEADER_ROW + ' was changed, the owner of the ' +
      'tracker puts ' + missing.join(' and ') + ' back.'
    : '';
}

/** Why 02 FTO SHIFT EVAL RAW was not read, or '' (never throws for a tab). */
function evalUnreadV1_() {
  return evalHeaderProblemV1_();
}

/** Why PORTAL COACHING was not read, or ''. The portal makes this tab itself
 *  (setUpStaging, goLive, the first note filed), so its absence is said only
 *  where it should be there: in LIVE or STAGING. In PRODUCTION (read only,
 *  before goLive) it is not made yet, which is not a fault. */
function coachingUnreadV1_() {
  var tab = PORTAL.TAB.COACHING;
  var t = readTabAllV1_(tab);
  if (t.ok) {
    return t.col['TRAINEE'] === undefined
      ? tab + ' has no TRAINEE column, so no coaching note can be matched to anybody: whether one is waiting is ' +
        'not known. If a header in row ' + PORTAL.HEADER_ROW + ' was changed, the owner of the portal puts TRAINEE back.'
      : '';
  }
  if (safeModeV1_() === PORTAL.MODE_PRODUCTION) return '';
  return tab + ' is not in this spreadsheet, so no coaching note can be read: whether one is waiting is not ' +
    'known. If the tab was renamed, the owner of the portal gives it back its name, ' + tab + '.';
}

/** The reasons above, in one list, '' left out. */
function unreadListV1_(list) {
  return (list || []).filter(function (w) { return !!w; });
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
  // Phase 3c P1, P2: a tab that was not read is said, and its counts are
  // 'Not known' (null), never the zeros an empty read gives.
  var queueWhy = queueUnreadV1_(), evalWhy = evalUnreadV1_(), coachWhy = coachingUnreadV1_();
  if (evalWhy) heat = { count: null, days: null, avg: null, lastEval: 'Not known' };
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
    // Phase 3c: why each of these was not read ('' when it was), and the same
    // sentences in warnings, which every role's screen shows.
    evalUnread: evalWhy,
    queueUnread: queueWhy,
    coachingUnread: coachWhy,
    warnings: unreadListV1_([evalWhy, queueWhy, coachWhy]),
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
  // Phase 3c P1, P2: an evaluation tab or queue that was not read gives 'Not
  // known' (null) on each trainee, and the reason in warnings - not 'never
  // evaluated' and '0 evals' on everybody, nor 0 waiting on Division.
  var evalWhy = evalUnreadV1_(), queueWhy = queueUnreadV1_();
  // Forms + freshness open FormApp / every source tab — load on openTrainee via personDetailV1.
  return {
    product: PORTAL.PRODUCT,
    name: viewer.name,
    evalUnread: evalWhy,
    queueUnread: queueWhy,
    warnings: unreadListV1_([evalWhy, queueWhy]),
    trainees: mine.map(function (t) {
      if (traineeK1V1_(t.name).ambiguous) {
        if (noticed[t.norm]) return null;
        noticed[t.norm] = true;
        return { name: t.name, ambiguous: true, notice: K1_NOTICE_V1, urgency: '' };
      }
      var heat = evalWhy ? { count: null, days: null, avg: null, lastEval: 'Not known' } : evalHeatForV1_(t.norm);
      var waiting = openQueueV1_().filter(function (q) { return q.norm === t.norm && !q.decision; });
      var urgency = '';
      if (!t.setupComplete) urgency = 'soon';
      else if (heat.days === null) urgency = '';        // not read: nothing is due on a guess
      else if (heat.days < 0 || heat.days > 7) urgency = 'due';
      else if (heat.days > 4) urgency = 'soon';
      return {
        name: t.name, level: t.level, levelKey: t.levelKey, phase: t.phase,
        dayInPhase: dayInPhaseV1_(t),
        lastEval: heat.lastEval,
        evalCount: heat.count,
        evalAvg: heat.avg,
        daysSinceEval: heat.days,
        waitingCount: queueWhy ? null : waiting.length,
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
               lastEval: evalUnreadV1_() ? 'Not known' : daysAgoTextV1_(lastEvalForV1_(x.t.norm)) };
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
  // Phase 3c P1: 20 SKILL VALIDATION QUEUE not read is 'Not known' on the
  // desk, with the reason, as PJ3 does for 12 DECISION QUEUE - never 'Queue
  // clear' or 'Ready to clear for the truck' over a queue nobody read.
  var queueWhy = queueUnreadV1_();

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
  // Phase 3c P2: 02 FTO SHIFT EVAL RAW not read gives no 'never evaluated' or
  // 'N days since an evaluation' finding (the desk's warning says why).
  var evalWhy = evalUnreadV1_();
  var people = active.map(function (t) {
    var last = evalWhy ? null : lastEvalForV1_(t.norm);
    var days = evalWhy ? null : (last ? Math.floor((new Date() - last) / 86400000) : -1);
    var why = '';
    if (ftoProblemV1_(t)) why = ftoProblemV1_(t);
    else if (/not responding|remediation|concern/i.test(t.status)) why = t.status;
    // days null: not read - no evaluation finding on a guess.
    else if (days !== null && days < 0) why = 'never evaluated';
    else if (days !== null && days > 14) why = days + ' days since an evaluation';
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
    queueCount: queueWhy ? null : open.length,
    queueRead: !queueWhy,
    queueWhy: queueWhy,
    staged: staged.map(function (q) {
      return { trainee: q.trainee, skill: q.skill, decision: q.decision,
               by: q.decidedBy, since: daysAgoTextV1_(q.since) };
    }),
    canAssignFto: mayWriteV1_(),
    warnings: [evalWhy, queueWhy].concat(dd.warnings).filter(function (w) { return !!w; }),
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
  // Phase 3c P2: an evaluation tab that was not read gives 'Not known' on
  // each trainee and the reason in warnings - not 'never evaluated' (and
  // 'hot') for everybody on the shift.
  var evalWhy = evalUnreadV1_();
  var trainees = mine.map(function (t) {
    if (k1Rows[t.norm].length > 1) {
      return { name: t.name, ambiguous: true, notice: K1_NOTICE_V1, urgency: '', why: '' };
    }
    var heat = evalWhy ? { count: null, days: null, avg: null, lastEval: 'Not known' } : evalHeatForV1_(t.norm);
    var why = '';
    var urgency = '';
    if (heat.days === null) { /* not read: nothing is said about evaluations on a guess */ }
    else if (heat.days < 0) { why = 'never evaluated'; urgency = 'due'; }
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
    evalUnread: evalWhy,
    warnings: (shift ? [] : ['Your shift setting could not be read: the portal\'s supervisor list (PORTAL_SUPERVISORS) ' +
      'gives your shift as blank, spaces or invisible characters, so no trainees are listed here. Ask the owner of ' +
      'this portal to set it.']).concat(unreadListV1_([evalWhy])),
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
    // Phase 3c P2: 02 not read is said here too (what raised an item is read from it).
    warnings: open.warnings.concat(dq.warnings).concat(unreadListV1_([evalUnreadV1_()])),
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
    // Phase 3c P2: the evaluation tab, or its trainee column, not read is said
    // under "What raised it" - not an item that silently lost what raised it.
    var evalNote = !t.ok
      ? PORTAL.TAB.EVAL + ' is not in this spreadsheet, so the shift evaluation that raised this item cannot be ' +
        'shown. If the tab was renamed, the owner of the tracker gives it back its name, ' + PORTAL.TAB.EVAL + '.'
      : (headerIndexV1_(t, EVAL_TRAINEE_HEADERS_V1) < 0
        ? PORTAL.TAB.EVAL + ' has no column naming the trainee, so the shift evaluation that raised this item ' +
          'cannot be found. Nothing is being guessed at.'
        : '');
    if (evalNote) out.push({ label: 'Shift evaluation not read', when: '', summary: evalNote });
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
