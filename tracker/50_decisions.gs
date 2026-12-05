/**
 * SCEMS Field Training Tracker — 50_decisions
 *
 * The validation queue, the authority to decide, and the permanent
 * sign-off log.
 *
 *
 * What the blocks these came from used to say, kept because for several
 * of them it is the only record of why they exist:
 *
 *   The skill-validation queue, explicit decision recording, decision
 *   reconciliation by stable IDs, the stranded-decision migration, and
 *   atomic lifecycle changes (advancement, close/release).
 *   THE EXPLICIT-ACTION MODEL (replaces the per-cell race)
 *   1. Leadership picks DECISION and RATIONALE from the armed dropdowns.
 *   The edit handler stamps DECIDED BY and DECISION DATE for display
 *   and arms the RECORD checkbox. NOTHING IS RECORDED YET.
 *   2. Leadership ticks RECORD on the row (or runs "Record pending skill
 *   decisions" from the SCEMS menu to process every completed row).
 *   3. The server validates authority, queue state, completeness, dates,
 *   and duplicates against the row's REQUEST ID, then writes ONE
 *   immutable sign-off record and updates queue, matrix, audit, and
 *   notification state together.
 *   IDENTITY OF WORK
 *   - Every queue row carries a REQUEST ID (QR-…), assigned when the row
 *   is created and backfilled by migration for existing rows.
 *   - Every decision carries a DECISION ID (SD-…) and the REQUEST ID it
 *   answers. Reconciliation matches request-to-decision by ID and
 *   decision type — an older Approval can never satisfy a newer Return
 *   or Revoke.
 *   SCEMS v20.1.0h ADD-ON : advanceTraineeNow
 *   Prompt-driven wrapper for applyAdvancementV20_1 so a phase
 *   advancement can be applied without editing code. Everything it
 *   does goes through the existing atomic path: master phase +
 *   phase-start date + assignment history + audit log + notification
 *   under one lock. It refuses closed trainees, unknown phases,
 *   future dates, and anything past Phase 4 (governance, not code).
 *   SCEMS v20.1.0h ADD-ON : "Work my queue"
 */

function openQueueRowV19_(trainee, key) {
  var q = ss().getSheetByName(TAB.QUEUE);
  if (!q) return -1;
  // v20.8 (rule B' R2): every row from 5 down. It used to stop at row 300.
  var n = Math.max(q.getLastRow() - 4, 0);
  if (!n) return -1;
  var rows = q.getRange(5, 1, n, 9).getValues();
  var want = normalizeNameV20_1_(trainee);
  if (!want) return -1;        // round 8b (F8): a blank name (or only invisible characters) matches no row
  for (var i = 0; i < rows.length; i++) {
    // v20.8 (D-11): open means not closed by the one closure rule.
    if (normalizeNameV20_1_(rows[i][1]) === want && !decisionQueueRowClosedV20_8_(rows[i]) &&
        String(rows[i][2]).indexOf(key) >= 0) return 5 + i;
  }
  return -1;
}

/** v20.8 (rule B' R1). Does this phase text read as the release phase? The
 *  normalised text must match /^(p|phase)?\s*0*4\b/: 'Phase 4', '4', 'phase4',
 *  'P4', 'Phase 04' and 'Phase 4 (extended)' do; 'Phase 14', 'Phase 3' and
 *  '4th' do not. The number comes from DUAL_SIGNOFF_PHASE_V19. It is the one
 *  reading for CURRENT PHASE (R1) and for PHASE AT DECISION (R3). It used to be
 *  an exact match with 'phase 4', so a master cell reading '4' released on one
 *  key; in Phase 2d it read /^(phase\s*)?4\b/ for CURRENT PHASE only, so a
 *  stamp copied as '4' could never be a key. */
function dualSignoffPhaseV20_8_(phase) {
  var num = String(DUAL_SIGNOFF_PHASE_V19).replace(/\D+/g, '').replace(/^0+/, '');
  if (!num) return false;
  return new RegExp('^(p|phase)?\\s*0*' + num + '\\b').test(normalizeNameV20_1_(phase));
}

/** v20.8 (rule B' R1; owner decision D-2, 2026-12-02). The LEVEL values,
 *  normalised, that are released on the Training Division key alone. Every
 *  other LEVEL - Paramedic, blank, unreadable or unrecognised (e.g. 'EMT-P') -
 *  needs two keys (fail closed). */
var ONE_KEY_RELEASE_LEVELS_V20_8 = ['emt', 'advanced emt', 'aemt'];

/** v20.8 (rule B' R1; owner decision D-2). Does a trainee at this LEVEL and
 *  CURRENT PHASE need two release keys? Only when the phase reads as Phase 4
 *  (dualSignoffPhaseV20_8_) and LEVEL is not a one-key level (EMT, Advanced
 *  EMT, AEMT). A blank or unrecognised LEVEL in Phase 4 needs them (fail
 *  closed). Every comparison is normalised. 'AEMT' used to count as
 *  unrecognised and so needed two keys. */
function dualSignoffRequiredV20_8_(level, phase) {
  if (!dualSignoffPhaseV20_8_(phase)) return false;
  var lvl = normalizeNameV20_1_(level);
  if (DUAL_SIGNOFF_LEVELS_V19.some(function (l) { return normalizeNameV20_1_(l) === lvl; })) return true;
  return ONE_KEY_RELEASE_LEVELS_V20_8.indexOf(lvl) < 0;
}

/** v20.8 (rule B' R1 with rule K1, round 8). Does the trainee this master
 *  record describes need two release keys? A name the master cannot resolve to
 *  one row (rec.ambiguous: more than one row of the name and not exactly one of
 *  them active) needs them at any phase (fail closed); when the rows of the
 *  name disagree on LEVEL (rec.levelInDoubt) the level is treated as
 *  unrecognised, so the active row's CURRENT PHASE alone decides. */
function releaseRequiredForRecordV20_8_(rec) {
  if (!rec || rec.ambiguous) return true;
  return dualSignoffRequiredV20_8_(rec.levelInDoubt ? '' : rec.level, rec.phase);
}

/** v20.8 (rule K1). The words the release reasons use for a name that is on
 *  01 TRAINEE MASTER more than once (release-key-vectors.json R8). */
var DUPLICATE_TRAINEE_PHRASE_V20_8 = 'more than one trainee row matches this name';

function needsDualSignoffV19_(trainee, itemType) {
  if (normalizeNameV20_1_(itemType) !== 'advancement review') return false;
  var rec = traineeRecordV19_(trainee);
  // v20.8: fail CLOSED. If the trainee cannot be found, nobody can say the
  // release is not a two-key one, so it is treated as one. It used to return
  // false here, which let one signature close a Paramedic release whenever a
  // name differed by a space or sat below master row 44.
  // v20.8 (rule K1, round 8): the active row of the name, not the first row.
  return releaseRequiredForRecordV20_8_(rec);
}

/** Date and time for a release message, in the programme's time zone. */
function releaseWhenV20_8_(d) {
  try {
    return Utilities.formatDate(d, Session.getScriptTimeZone() || 'America/New_York', 'yyyy-MM-dd HH:mm');
  } catch (e) { return String(d); }
}

/** v20.8 (CONTRACT Phase 2c rule B'; owner decision D-2). The two-key release
 *  status of one trainee, read from 01 TRAINEE MASTER, 12 DECISION QUEUE and
 *  16 DECISIONS RAW. READ-ONLY. test/fixtures/release-key-vectors.json is the
 *  normative statement of the rule; the portal implements the same rule.
 *
 *    R1 required: LEVEL not a one-key level (EMT, Advanced EMT, AEMT) and
 *       CURRENT PHASE reading as Phase 4 (/^(p|phase)?\s*0*4\b/ on the
 *       normalised text). A trainee who cannot be found stays required (fail
 *       closed) and never completes.
 *    R2 window: Raised time of the FIRST open Advancement row on the queue
 *       (the row decisionAlerts_ closes); if that row's Raised time cannot be
 *       read, nothing counts. With no open row, local midnight of PHASE START
 *       DATE; else nothing counts. Inclusive.
 *    R3 per role, the NEWEST Advancement review filing in the window decides
 *       (on equal TIMESTAMPs the lower row): a key only if DECISION is
 *       Approved / Released, PHASE AT DECISION reads as Phase 4 (the R1
 *       reading) and FILED BY is not blank.
 *    R4 the two keys' FILED BY values must differ; if they are the same
 *       person, the Medical Director key does not count. v5: the same FILED BY
 *       once one leading title is removed, or the same verified email.
 *    R5 complete = required && division && medical.
 *    R6 Raised, PHASE START DATE and TIMESTAMP are read by readableDateV20_8_
 *       (a Date, or ISO text naming a real date and time); anything else is
 *       unreadable.
 *    R8 (rule K1, round 8) the trainee is the one active 01 TRAINEE MASTER row
 *       of the name (traineeRecordV19_); a name on more than one row with not
 *       exactly one active counts nothing at any phase, and a LEVEL the rows
 *       disagree on is treated as unrecognised. The reason then includes
 *       DUPLICATE_TRAINEE_PHRASE_V20_8.
 *    R9 (rule K2, round 8) the Medical Director key counts only from the
 *       Medical Director on record on 90 PERSON REGISTRY (signaturesOnFileV19_,
 *       medicalDirectorsOnRecordV20_8_); the reason then includes
 *       MD_NOT_ON_RECORD_PHRASE_V20_8.
 *
 *  Returns { required, division, medical, complete, why } plus, for the
 *  release messages: found, level, phase, candidates, masterRows, ambiguous,
 *  levelInDoubt, queueRow, windowStart, windowFrom,
 *  windowBlocked ('' | 'raised' | 'phaseStart': why no window could be set),
 *  filings (newest per role, each with key / whyNot), keys (role -> filing),
 *  sameFiler. `why` names each missing key and the reason. */
function releaseKeysV20_8_(trainee) {
  var TR = DUAL_ROLE_TRAINING_V19, MDR = DUAL_ROLE_MEDICAL_V19;
  var out = { required: true, division: false, medical: false, complete: false, why: '',
              found: false, level: '', phase: '', queueRow: -1, windowStart: null, windowFrom: '',
              windowBlocked: '', filings: {}, keys: {}, sameFiler: false };
  out.filings[TR] = null; out.filings[MDR] = null;
  var name = cleanNameV20_1_(trainee);
  out.queueRow = name ? openQueueRowV19_(name, 'Advancement') : -1;
  var rec = name ? traineeRecordV19_(name) : null;
  if (!rec) {
    out.why = (name ? name + ' is not on ' : 'The trainee name is blank, so it matches no row on ') + TAB.MASTER +
      '. The release is treated as a two-key ' + DUAL_SIGNOFF_LEVEL_V19 + ' release and cannot complete until ' +
      'the name on the filings matches the master (fail closed).';
    return out;
  }
  out.found = true; out.level = rec.level; out.phase = rec.phase;
  // v20.8 (rule K1, round 8): the master row is the active row of the name;
  // a name that cannot be resolved to one row counts nothing (fail closed).
  out.candidates = rec.candidates || 1; out.masterRows = rec.rows || [rec.row];
  out.ambiguous = !!rec.ambiguous; out.levelInDoubt = !!rec.levelInDoubt;
  var dupNote = out.candidates > 1
    ? DUPLICATE_TRAINEE_PHRASE_V20_8 + ' on ' + TAB.MASTER + ' (rows ' + out.masterRows.join(', ') + ')' : '';
  if (rec.ambiguous) {
    out.why = 'No filing can count: ' + dupNote + ', and ' +
      'none of them, or more than one, is active by PROGRAM STATUS, so the tracker cannot tell which is ' + rec.name +
      '. Close the rows that are not the current trainee (PROGRAM STATUS), or correct the names, then either role must ' +
      'file the Advancement review again (fail closed).';
    return out;
  }
  out.required = releaseRequiredForRecordV20_8_(rec);
  if (!out.required) return out;
  var activeRowNote = dupNote ? ' Note: ' + dupNote + '; row ' + rec.row + ', the one active row, is the trainee' +
    (rec.levelInDoubt ? ', and as the rows disagree on LEVEL it is treated as ' + DUAL_SIGNOFF_LEVEL_V19 : '') + '.' : '';

  // R2 : the window. The first open Advancement row decides it; only when
  // there is no such row does PHASE START DATE stand in. An open row whose
  // Raised time cannot be read is not "no row": nothing counts (fail closed).
  // v20.8 (Phase 2d): it used to fall back to PHASE START DATE here, which
  // could let keys filed before the review was raised complete the release.
  // v20.8 (rule B' R6): Raised and PHASE START DATE are read strictly
  // (readableDateV20_8_). The lenient reader took '11/10' as 2001-11-10 and a
  // plain number as a moment in 1970, which opened the window years early.
  var start = null, from = '';
  if (out.queueRow > 0) {
    var raised = readableDateV20_8_(ss().getSheetByName(TAB.QUEUE).getRange(out.queueRow, 1).getValue());
    if (!raised) {
      out.windowBlocked = 'raised';
      out.why = 'No filing can count: the open Advancement review for ' + rec.name + ' on ' + TAB.QUEUE + ' row ' +
        out.queueRow + ' has no Raised time (column A) the tracker can read, so it cannot tell which filings belong ' +
        'to this review. Enter the date it was raised in column A of that row, as a date or as text such as ' +
        '2026-11-10 or 2026-11-10T09:00 (fail closed).' + activeRowNote;
      return out;
    }
    start = new Date(raised.getTime());
    from = 'the open Advancement review on ' + TAB.QUEUE + ' row ' + out.queueRow + ' was raised (' + releaseWhenV20_8_(start) + ')';
  } else if (rec.phaseStart) {
    // a date-only text cell is already that local day (readableDateV20_8_);
    // a value with a time of day starts at local midnight of its day
    start = new Date(rec.phaseStart.getTime());
    start.setHours(0, 0, 0, 0);
    from = 'the PHASE START DATE on ' + TAB.MASTER + ' (' + releaseWhenV20_8_(start) + ')';
  }
  if (!start) {
    out.windowBlocked = 'phaseStart';
    out.why = 'No filing can count: there is no open Advancement review on ' + TAB.QUEUE +
      ' and the PHASE START DATE on ' + TAB.MASTER + ' is blank or unreadable for ' + rec.name +
      ', so the tracker cannot tell which filings belong to this ' + DUAL_SIGNOFF_PHASE_V19 + '. Enter it in ' +
      'column J as a date or as text such as 2026-10-01 (fail closed).' + activeRowNote;
    return out;
  }
  out.windowStart = start; out.windowFrom = from;

  // R3, R4
  var sig = signaturesOnFileV19_(name, start.getTime());
  if (!sig.ok) { out.why = sig.problem + activeRowNote; return out; }
  out.filings = sig.newest; out.keys = sig.keys;
  out.sameFiler = sig.sameFiler;
  out.division = !!sig.keys[TR];
  out.medical = !!sig.keys[MDR];
  out.complete = out.required && out.division && out.medical;      // R5
  if (out.complete) return out;

  var why = [];
  [TR, MDR].forEach(function (role) {
    if (sig.keys[role]) return;
    var f = sig.newest[role];
    if (!f) {
      why.push('no ' + role + ' key: there is no Advancement review filing in that role since ' + from);
    } else if (!f.key) {
      why.push('no ' + role + ' key: the newest Advancement review filing in that role since ' + from +
        ' (filed by ' + (f.by || 'a blank FILED BY') + ', ' + releaseWhenV20_8_(f.when) + ') ' + f.whyNot +
        (f.sameAsDivision ? '; it was also filed by the same person as the ' + TR + ' key, and one person cannot ' +
          'supply both keys' : ''));
    } else if (role === MDR && sig.sameFiler) {
      why.push('the ' + MDR + ' key does not count: it was filed by the same person as the ' + TR +
        ' key, and one person cannot supply both keys');
    }
  });
  out.why = why.join('; ') + '.' + activeRowNote;
  return out;
}

/* ---- ported round 4 : preflight + matrix metric helpers ---- */

function mergedRuleConflicts_() {
  var conflicts = [];
  ss().getSheets().forEach(function (sh) {
    var merged = sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).getMergedRanges();
    if (!merged.length) return;
    sh.getConditionalFormatRules().forEach(function (rule) {
      rule.getRanges().forEach(function (ruleRange) {
        merged.forEach(function (mergedRange) {
          if (rangesIntersect_(ruleRange, mergedRange)) {
            conflicts.push(sh.getName() + ' : ' + ruleRange.getA1Notation() +
              ' intersects merged ' + mergedRange.getA1Notation());
          }
        });
      });
    });
  });
  return conflicts;
}

/* ---------------------------------------------------------------- *
 *  Queue helpers
 * ---------------------------------------------------------------- */

function queueTableV20_1_() {
  return readTableV20_1_(TAB.SKILL_VALIDATION, 4);
}

/** Ensures every populated queue row has a REQUEST ID. Additive only;
 *  requires the REQUEST ID column (added by migration). */
function ensureQueueRequestIdsV20_1_() {
  var t = queueTableV20_1_();
  if (!t.ok || t.col['REQUEST ID'] === undefined) return 0;
  var sh = t.sheet, added = 0;
  t.rows.forEach(function (r, i) {
    if (!String(r[t.col['TRAINEE']] || '').trim()) return;
    if (String(r[t.col['REQUEST ID']] || '').trim()) return;
    sh.getRange(t.firstDataRow + i, t.col['REQUEST ID'] + 1).setValue(newIdV20_1_('QR'));
    added++;
  });
  return added;
}

/** v20.8 (round 6b TR46). What a guided queue loop says when another
 *  execution holds the script lock as it gives the queue its REQUEST IDs. */
var QUEUE_SAVING_ELSEWHERE_V20_8 = 'Someone else is saving; nothing was written. Try again in a minute.';

/** v20.8 (round 6 TR34). ensureQueueRequestIdsV20_1_ under the script lock,
 *  for callers that do not hold it: it writes to the rows of the queue it
 *  reads, so no re-sort may run in between. The lock is taken only when a row
 *  with a trainee has no REQUEST ID; otherwise nothing is written. */
function ensureQueueRequestIdsLockedV20_8_() {
  var t = queueTableV20_1_();
  if (!t.ok || t.col['REQUEST ID'] === undefined) return 0;
  var blank = t.rows.some(function (r) {
    return String(r[t.col['TRAINEE']] || '').trim() && !String(r[t.col['REQUEST ID']] || '').trim();
  });
  return blank ? withScriptLockV20_1_('queueRequestIds', 30000, ensureQueueRequestIdsV20_1_) : 0;
}

/** Re-resolves a queue row from its REQUEST ID. Row numbers are NOT stable
 *  across a call to recordDecisionForRowV20_1_: that rebuilds the matrix,
 *  which calls refreshSkillValidationQueueV19_, which re-sorts the queue by
 *  RECORD STATUS. Any batch that captured row numbers up front must re-derive
 *  each row immediately before writing to it. Returns 0 when the request is
 *  no longer on the sheet. */
function queueRowByRequestIdV20_1_(requestId) {
  var id = String(requestId || '').trim();
  if (!id) return 0;
  var t = queueTableV20_1_();
  if (!t.ok || t.col['REQUEST ID'] === undefined) return 0;
  for (var i = 0; i < t.rows.length; i++) {
    if (String(t.rows[i][t.col['REQUEST ID']] || '').trim() === id) return t.firstDataRow + i;
  }
  return 0;
}

/** Writes the four operator-owned decision cells on one queue row, mapped by
 *  header name rather than by fixed column number, so a column insert refuses
 *  instead of silently writing into the wrong cells. Rationale is sanitized:
 *  it is free text that recordDecisionForRowV20_1_ later reads back into the
 *  permanent sign-off record. v20.8 (round 6 TR34): `table` is optional, the
 *  queue table the caller has just read under the script lock; without it the
 *  queue is read here, as before. */
function writeQueueDecisionV20_1_(row, decision, decider, decisionDate, rationale, table) {
  var t = table || queueTableV20_1_();
  if (!t.ok) throw new Error('Queue not found; nothing written to row ' + row + '.');
  var need = ['DECISION', 'DECIDED BY', 'DECISION DATE', 'RATIONALE'];
  var idx = need.map(function (h) { return t.col[h]; });
  var missing = need.filter(function (h, i) { return idx[i] === undefined; });
  if (missing.length) {
    throw new Error('Refusing to write queue row ' + row + ': missing header(s) ' +
      missing.join(', ') + '. Repair the header row on "' + TAB.SKILL_VALIDATION + '".');
  }
  var sh = t.sheet;
  sh.getRange(row, idx[0] + 1).setValue(decision);
  sh.getRange(row, idx[1] + 1).setValue(decider);
  sh.getRange(row, idx[2] + 1).setValue(decisionDate || new Date());
  sh.getRange(row, idx[3] + 1).setValue(sanitizeCellV20_1_(String(rationale || '')));
}

/** v20.8 (round 4 TR24). Why the guided queue loops skip a request that
 *  someone else decided while this session was answering its prompts. */
var QUEUE_DECIDED_ELSEWHERE_V20_8 = 'decided by someone else while you were answering. Nothing was written for this row.';

/** v20.8 (round 5 TR27). Why the guided queue loops skip a request whose row
 *  is gone, or no longer holds the trainee and skill the decider was shown. */
var QUEUE_REQUEST_MOVED_V20_8 = 'this request moved or changed while you were answering. Nothing was written for this row.';

/** v20.8 (round 5 TR27). The row of one request in a queue table just read
 *  (queueTableV20_1_), found by its REQUEST ID, never by a row number kept
 *  from an earlier read: any writer holding the script lock can re-sort the
 *  queue (a decider's RECORD tick, a Skills Quick Log rebuild). `expect` is
 *  { requestId, trainee, skillId, skill } as the decider was shown it. Returns
 *  { row, r } only when exactly one row carries that REQUEST ID and it still
 *  names the same trainee (normalised), SKILL ID and SKILL (the first 40
 *  characters, as shown); otherwise null. */
function queueRequestRowV20_8_(t, expect) {
  var id = String(expect && expect.requestId || '').trim();
  if (!id || !t || !t.ok || t.col['REQUEST ID'] === undefined) return null;
  var hits = [];
  for (var i = 0; i < t.rows.length; i++) {
    if (String(t.rows[i][t.col['REQUEST ID']] || '').trim() === id) hits.push(i);
  }
  if (hits.length !== 1) return null;
  var r = t.rows[hits[0]];
  if (normalizeNameV20_1_(cleanNameV20_1_(r[t.col['TRAINEE']])) !== normalizeNameV20_1_(expect.trainee)) return null;
  if (String(r[t.col['SKILL ID']] || '').trim() !== String(expect.skillId || '').trim()) return null;
  if (expect.skill !== undefined && t.col['SKILL'] !== undefined &&
      String(r[t.col['SKILL']] || '').slice(0, 40) !== String(expect.skill)) return null;
  return { row: t.firstDataRow + hits[0], r: r };
}

/** v20.8 (round 6 TR36). The refusal when a REQUEST ID is on more than one
 *  row of a queue table just read (a hand copy; production has none):
 *  'REQUEST ID <id> is on two rows of 20 SKILL VALIDATION QUEUE (rows 6, 7);
 *  nothing recorded. Fix the duplicate there first.' '' when it is on one row
 *  or none. queueRequestRowV20_8_ finds no row for such an ID, so nothing is
 *  written to either row. READ-ONLY. */
function queueRequestDuplicateV20_8_(t, id) {
  var want = String(id || '').trim();
  if (!want || !t || !t.ok || t.col['REQUEST ID'] === undefined) return '';
  var rows = [];
  for (var i = 0; i < t.rows.length; i++) {
    if (String(t.rows[i][t.col['REQUEST ID']] || '').trim() === want) rows.push(t.firstDataRow + i);
  }
  if (rows.length < 2) return '';
  return 'REQUEST ID ' + want + ' is on ' + (['two', 'three', 'four'][rows.length - 2] || String(rows.length)) +
    ' rows of ' + TAB.SKILL_VALIDATION + ' (rows ' + rows.join(', ') + '); nothing recorded. Fix the duplicate there first.';
}

/** v20.8 (round 4 TR24, round 5 TR27, round 6 TR34). The guided queue loops
 *  (workMyQueueV20_1, approveTraineeOnViewV20_1) write a decision only to the
 *  request the decider answered, and only while it still waits for one. Under
 *  the script lock it reads the queue once, finds the request's row by REQUEST
 *  ID (queueRequestRowV20_8_), and writes the four decision cells there
 *  (writeQueueDecisionV20_1_, from that same read) only when RECORD STATUS is
 *  OPEN and DECISION is blank. Every writer that sorts or rewrites the queue's
 *  rows holds this lock too (round 6 TR34: the matrix rebuild from the menu,
 *  the editor and the runners included), so none can run in between. That is
 *  every writer in this project only: the portal is a separate Apps Script
 *  project, a script lock is per project, and the portal's own sign-off
 *  writes to the queue rows are not covered by this lock (round 6b TR45; the
 *  portal side is being fixed in the portal, PJ31). As a last check, the
 *  row is read again just before the cells are written: if it no longer
 *  holds this REQUEST ID, trainee and skill, or is no longer OPEN
 *  with a blank DECISION, nothing is written. Returns '' when it wrote them;
 *  else the reason, and then nothing was written: QUEUE_REQUEST_MOVED_V20_8
 *  when the request is not found, or no longer names the same trainee and
 *  skill; QUEUE_DECIDED_ELSEWHERE_V20_8 when it is no longer OPEN or already
 *  has a decision; and (round 6 TR36) queueRequestDuplicateV20_8_'s text when
 *  its REQUEST ID is on more than one row. */
function writeQueueDecisionIfOpenV20_8_(expect, decision, decider, decisionDate, rationale) {
  return withScriptLockV20_1_('queueDecisionDraft', 30000, function () {
    var t = queueTableV20_1_();
    if (!t.ok) throw new Error('Queue not found; nothing written for request ' + (expect && expect.requestId) + '.');
    var hit = queueRequestRowV20_8_(t, expect);
    // round 6 TR36: a REQUEST ID on two rows is named as a duplicate, not as moved
    if (!hit) return queueRequestDuplicateV20_8_(t, expect && expect.requestId) || QUEUE_REQUEST_MOVED_V20_8;
    var open = function (r) {
      var status = t.col['RECORD STATUS'] !== undefined ? String(r[t.col['RECORD STATUS']] || '').trim() : '';
      var drafted = t.col['DECISION'] !== undefined ? String(r[t.col['DECISION']] || '').trim() : '';
      return status === 'OPEN' && !drafted;
    };
    if (!open(hit.r)) return QUEUE_DECIDED_ELSEWHERE_V20_8;
    // round 6 TR34: the row once more, just before the writes
    var now = t.sheet.getRange(hit.row, 1, 1, Math.max(t.headers.length, 1)).getValues()[0];
    if (!queueRequestRowV20_8_({ ok: true, col: t.col, rows: [now], firstDataRow: hit.row }, expect)) return QUEUE_REQUEST_MOVED_V20_8;
    if (!open(now)) return QUEUE_DECIDED_ELSEWHERE_V20_8;
    writeQueueDecisionV20_1_(hit.row, decision, decider, decisionDate, rationale, t);
    return '';
  });
}

/** v20.8 (round 5 TR32). The FAILED line of a guided queue item: what went
 *  wrong, and whether its draft decision was left on the queue tab (the draft
 *  was written, then the single writer failed) or not written at all. */
function queueItemFailedLineV20_8_(label, err, drafted) {
  return label + ' FAILED: ' + err + (drafted
    ? ' Its draft decision was left on ' + TAB.SKILL_VALIDATION + ': finish it there with the RECORD checkbox, or clear it.'
    : ' Its draft decision was not written.');
}

/** v20.8 (round 5 TR32). The result lines of a guided queue session for its
 *  closing alert. Every line that is not "Recorded ..." comes first and is
 *  never cut: skips with a reason, the single writer's refusals, failures.
 *  Then the "Recorded ..." lines, whole, while the text stays within `budget`
 *  characters, and a count of any left out (each recorded decision is also on
 *  18 SYSTEM LOG as SKILL DECISION RECORDED). Before, the lines were kept in
 *  the order they happened and cut at `budget`, which could hide the reason a
 *  summary line pointed to. */
function queueSessionLinesV20_8_(problems, done, budget) {
  var lines = problems.slice(), used = lines.join('\n').length, shown = 0;
  while (shown < done.length && used + (lines.length ? 1 : 0) + done[shown].length <= budget) {
    used += (lines.length ? 1 : 0) + done[shown].length;
    lines.push(done[shown]);
    shown++;
  }
  if (shown < done.length) {
    lines.push('(' + (done.length - shown) + ' more "Recorded" line(s) not shown here; each is on ' + TAB.LOG +
      ' as SKILL DECISION RECORDED.)');
  }
  return lines.join('\n');
}

/** Loads the sign-off log indexed by decision ID and by request ID. */
function signoffIndexV20_1_() {
  var t = readTableV20_1_(TAB.SKILL_SIGNOFF, 4);
  var out = { ok: t.ok, byDecisionId: {}, byRequestId: {}, byPair: {}, rows: [] };
  if (!t.ok) return out;
  t.rows.forEach(function (r, i) {
    var id = String(r[t.col['DECISION ID']] || '').trim();
    if (!id) return;
    var rec = {
      row: t.firstDataRow + i,
      decisionId: id,
      trainee: cleanNameV20_1_(r[t.col['TRAINEE']]),
      skillId: String(r[t.col['SKILL ID']] || '').trim(),
      decision: String(r[t.col['DECISION']] || '').trim(),
      decidedBy: String(r[t.col['DECIDED BY']] || '').trim(),
      decisionDate: parseDateSafeV20_1_(r[t.col['DECISION DATE']]),
      requestId: t.col['REQUEST ID'] !== undefined ? String(r[t.col['REQUEST ID']] || '').trim() : ''
    };
    out.rows.push(rec);
    out.byDecisionId[id] = rec;
    if (rec.requestId) {
      if (!out.byRequestId[rec.requestId]) out.byRequestId[rec.requestId] = [];
      out.byRequestId[rec.requestId].push(rec);
    } else {
      // Pre-v20.1 decision: no request ID. Indexed by trainee+skill pair so
      // the reconciler can recognize history without calling it phantom.
      var pk = normalizeNameV20_1_(rec.trainee) + '||' + rec.skillId;
      if (!out.byPair[pk]) out.byPair[pk] = [];
      out.byPair[pk].push(rec);
    }
  });
  return out;
}

/* ---------------------------------------------------------------- *
 *  Decider authority
 * ---------------------------------------------------------------- */

/** The session user's verified email, or ''. Consumer-account editors may
 *  be invisible to Apps Script; that case is handled, not ignored. */
function sessionEmailV20_1_() {
  try { return String(Session.getActiveUser().getEmail() || '').trim().toLowerCase(); }
  catch (e) { return ''; }
}

/** v20.8 (Phase 3b TR2). The refusal a menu action gives when Google does not
 *  name the person at the keyboard. An action that records a decision in
 *  someone's name never falls back to a default name. */
function noSessionIdentityMessageV20_8_(what) {
  return 'Google did not say who you are, so this ' + what + ' was not recorded. Nothing was written.';
}

/** v20.8 (Phase 3b A1). The 93 ACCESS LOG KIND of the decision-recording
 *  authority check below. */
var RECORD_DECISION_ACCESS_KIND_V20_8 = 'RECORD SIGN-OFF DECISION';

/** Validates decision-recording authority. Hard-enforced when a session
 *  email is available; when the platform cannot reveal it, the decision
 *  is recorded only if DECIDED BY matches an authorized leader, and the
 *  record is flagged IDENTITY UNVERIFIED for the audit trail.
 *  v20.8 (Phase 3b A1, R2): every grant and every denial here is also one
 *  row on 93 ACCESS LOG (KIND RECORD_DECISION_ACCESS_KIND_V20_8), with the
 *  roles held and the identity tier, as the role gate writes its rows.
 *  `context` (optional) leads the row's DETAIL: the queue row and request.
 *  Who may record is unchanged. */
function deciderAuthorityV20_1_(decidedByText, context) {
  var id = identityV20_2_();
  var where = context ? String(context) + ' | ' : '';
  if (id.email) {
    var actor = resolveAuthorizedActorV20_1_(id.email);
    var authorized = actor.ok && (actor.roles.indexOf('PROGRAM_DIRECTOR') >= 0 ||
      actor.roles.indexOf('TRAINING_DIVISION') >= 0 ||
      actor.roles.indexOf('MEDICAL_DIRECTOR') >= 0 || actor.roles.indexOf('COMMAND') >= 0);
    accessLogRowV20_8_(RECORD_DECISION_ACCESS_KIND_V20_8, id.email, authorized,
      where + (authorized ? 'roles [' : 'held [') + actor.roles.join(',') + '] | identity ' + id.tier +
      (id.verified ? ' (verified)' : ' (attested: ' + id.note + ')'));
    return { allowed: authorized, verified: id.verified, email: id.email, tier: id.tier,
             note: authorized ? '' :
               'the account acting (' + id.email + ', ' + id.tier +
               ') is not an authorized decision-maker' };
  }
  // v20.2: the name-matching fallback is GONE. It granted sign-off authority
  // to anyone who typed "Medical Director" into DECIDED BY, which is how a
  // permanent record ends up credited to someone who never made the decision.
  // decidedByText is now display data only; it is deliberately not consulted.
  accessLogRowV20_8_(RECORD_DECISION_ACCESS_KIND_V20_8, '', false,
    where + 'no identity at any tier' + (id.note ? ' | ' + id.note : ''));
  return { allowed: false, verified: false, email: '', tier: '',
    note: 'nothing identifies who is acting. Run setOperatorAccountV20_2() once, or ' +
          'move the program to Workspace accounts. v20.2 will not attribute a ' +
          'permanent record to a name typed into a cell. See SPEC-v20.2.md.' };
}

/* ---------------------------------------------------------------- *
 *  The edit handler (PUBLIC — name preserved)
 * ---------------------------------------------------------------- */

function onSheetEdit(e) {
  var deny8 = eventTriggerOnlyV20_8_('onSheetEdit', e); if (deny8) return deny8;
  try {
    var sh = e.range.getSheet();
    // v20.8: a real edit event carries a Range; google.script.run cannot send one.
    TRIGGER_CONTEXT_V20_8_ = 'onSheetEdit';
    var name = sh.getName();

    // v20.3: the TRAINEES console owns its own ticks.
    if (consoleEditV20_3_(e, sh)) return;

    if (name === TAB.SKILL_VALIDATION && e.range.getRow() >= 5) {
      var row = e.range.getRow();
      var col = e.range.getColumn();
      if (col === 7) { // DECISION picked or cleared
        var decision = String(e.range.getValue() || '').trim();
        if (decision) {
          if (!String(sh.getRange(row, 8).getValue() || '').trim()) {
            var em = sessionEmailV20_1_();
            sh.getRange(row, 8).setValue(em || '(enter your name)');
          }
          if (!String(sh.getRange(row, 9).getValue() || '').trim()) {
            var today = new Date();
            today.setHours(0, 0, 0, 0);
            sh.getRange(row, 9).setValue(today);
          }
          try { ss().toast('Noted. Date is set to today — type over it if it happened another day. ' +
            'Pick a reason, then tick RECORD to make it official.', 'SCEMS', 8); } catch (t) {}
        } else {
          // Decision cleared: the operator's name and date are theirs — nothing is wiped.
          try { ss().toast('Decision cleared. Name and date kept — edit them any time.', 'SCEMS', 5); } catch (t4) {}
        }
        return; // NOTHING recorded from a decision pick.
      }
      if (col === QUEUE_RECORD_COL_V20_1 && String(e.value) === 'TRUE') {
        e.range.setValue(false);
        // v20.8 (round 6 TR35): the request as ticked, read now, before the script lock. The single writer finds
        // it again by its REQUEST ID under the lock and records nothing if it changed in between.
        var result = recordDecisionForRowV20_1_(row, queueTickedRequestV20_8_(row));
        try { ss().toast(result.slice(0, 190), 'SCEMS', 8); } catch (t2) {}
        return;
      }
      return; // Edits to other queue cells never trigger recording.
    }

    if (name === TAB.TRAINEE_SKILLS && e.range.getRow() === 4 &&
        (e.range.getColumn() === 3 || e.range.getColumn() === 5)) {
      refreshTraineeSkillsViewV19_(
        String(sh.getRange('C4').getValue() || ''),
        String(sh.getRange('E4').getValue() || ''));
      return;
    }

    if (name === TAB.MASTER && e.range.getColumn() === 1 && e.range.getRow() >= 5) {
      var who = String(e.range.getValue() || '').trim();
      if (who && who.indexOf(TEST_PREFIX) !== 0 && who.indexOf('EXAMPLE') !== 0) {
        syncNewTraineeV19_(who);
      }
      return;
    }

    if (name === TAB.SKILLS && e.range.getRow() === 2 && e.range.getColumn() === 23) {
      applySkillMatrixFilterV19_(String(e.range.getValue() || ''));
      return;
    }

    if (name === 'HOME') {
      var r = e.range.getRow(), c = e.range.getColumn();
      if (r === 10 && c === 11 && e.value === 'TRUE') {
        e.range.setValue(false); remindOverdue_(); return;
      }
      if (r < 26 || r > 27 || e.value !== 'TRUE') return;
      var idx = (r - 26) * 3 + (c - 2) / 3;
      if (idx % 1 !== 0) return;
      var views = JSON.parse(
        PropertiesService.getScriptProperties().getProperty('HOME_NAV') || '[]');
      if (!views[idx]) return;
      e.range.setValue(false);
      var target = views[idx][1];
      if (target === '@TIDY') { tidyForOperationsV20_8_(); return; }
      var vsh = getSheetOrNullV20_1_(target);
      if (vsh) { vsh.showSheet(); ss().setActiveSheet(vsh); }
      return;
    }

    if (name === TAB.AUDIT) {
      var r2 = e.range.getRow(), c2 = e.range.getColumn();
      if (r2 !== 2 || c2 !== 10 || e.value !== 'TRUE') return;
      sh.getRange(2, 10).setValue(false);
      systemLog_('WARN', 'AUDIT CLEAR-ALL BLOCKED', 'Use the named reviewer and action log on tab 13.');
      try { ss().toast('Bulk clearing is disabled. Enter the reviewer and action below.', 'SCEMS'); } catch (t3) {}
      return;
    }
  } catch (err) {
    systemLog_('ERROR', 'EDIT HANDLER FAILED', String(err));
  } finally {
    TRIGGER_CONTEXT_V20_8_ = '';
  }
}

/* ---------------------------------------------------------------- *
 *  Recording (the explicit action)
 * ---------------------------------------------------------------- */

/** v20.8 (round 8b, acceptance check 9). The 90 PERSON REGISTRY PERSON ID of
 *  the acting account, or '' when it cannot be named without guessing:
 *  exactly one ACTIVE registry row has this EMAIL (trimmed, any case), and
 *  that row has a PERSON ID. ACTIVE is the identity rule loadRegistryV20_1_
 *  applies (the registry's active test, which grants roles): a row is
 *  inactive when its ACTIVE cell is N or No in any case, read after the
 *  invisible characters (U+200B-U+200D, U+2060, U+FEFF, U+00C2, U+00AD) are
 *  removed, U+00A0 is read as a space and the text is trimmed
 *  (activeCellIsNoV20_8_, which loadRegistryV20_1_ uses too); a blank cell,
 *  or no ACTIVE column, is Y. (Round 8b cleanup T8a: it read only 'N' as
 *  inactive, so a row marked 'No' still counted here.) The K2 Medical
 *  Director reading (blank / y / yes) is a different, stricter rule and is
 *  not this one. No registry, no such row, more than one (one address on a
 *  LEADER row and an FTO row, even with the same PERSON ID), or a blank
 *  PERSON ID: ''. The shared table of cases is PERSONID_TABLE in
 *  test/tracker-cleanup-round8b.test.js. READ-ONLY. */
function registryPersonIdForEmailV20_8_(email) {
  var one = registryRowForEmailV20_8_(email);
  if (!one || one.col['PERSON ID'] === undefined) return '';
  var v = one.row[one.col['PERSON ID']];
  return String(v == null ? '' : v).trim();
}

/** v20.8 (Phase 3b TR3). The single active 90 PERSON REGISTRY row whose EMAIL
 *  is `email`, as { row, col }, or null: the rule registryPersonIdForEmailV20_8_
 *  documents above (no registry or no EMAIL column, no such row, or more than
 *  one: null). READ-ONLY. */
function registryRowForEmailV20_8_(email) {
  var e = String(email || '').trim().toLowerCase();
  if (!e) return null;
  var t = readTableV20_1_(TAB.REGISTRY, 4);
  if (!t.ok || t.col['EMAIL'] === undefined) return null;
  var hits = t.rows.filter(function (r) {
    if (String(r[t.col['EMAIL']] == null ? '' : r[t.col['EMAIL']]).trim().toLowerCase() !== e) return false;
    return t.col['ACTIVE'] === undefined || !activeCellIsNoV20_8_(r[t.col['ACTIVE']]);
  });
  return hits.length === 1 ? { row: hits[0], col: t.col } : null;
}

/** v20.8 (Phase 3b TR3). What a NEW 21 SKILL SIGN-OFF LOG row says in DECIDED BY
 *  (and so what the matrix shows as SIGNED BY).
 *
 *  The queue's DECIDED BY cell is typed by whoever is at the keyboard (or
 *  pre-filled and then typed over), so it is not evidence of who decided. When
 *  Google names the acting account (ACTIVE tier, verified), the permanent
 *  record names that account: the DISPLAY NAME of the single active registry
 *  row with that email, otherwise the email itself. If the typed cell was not
 *  blank and does not name that actor, it is kept beside it as
 *  " (typed: <typed text>)". The typed text names the actor when it equals the
 *  acting email, or when it equals the registry name once both are normalised
 *  and one leading title is removed (releaseFilerKeyV20_8_: 'Dr. Syn Lee' and
 *  'syn lee' are the same).
 *
 *  EFFECTIVE and OPERATOR tiers (Google named nobody) keep the attested stamp
 *  on the typed text, as before. Only new rows are written this way; existing
 *  rows are never rewritten. */
function permanentDecidedByV20_8_(typed, authority) {
  var text = String(typed == null ? '' : typed).trim();
  if (!authority || authority.tier !== 'ACTIVE' || !authority.verified || !authority.email) {
    return text + identityStampV20_2_(authority);
  }
  var email = String(authority.email).trim().toLowerCase();
  var one = registryRowForEmailV20_8_(email);
  var name = one && one.col['DISPLAY NAME'] !== undefined ? cleanNameV20_1_(one.row[one.col['DISPLAY NAME']]) : '';
  var actor = name || email;
  if (!text) return actor;
  var named = text.toLowerCase() === email ||
    (name && releaseFilerKeyV20_8_(text) !== '' && releaseFilerKeyV20_8_(text) === releaseFilerKeyV20_8_(name));
  return named ? actor : actor + ' (typed: ' + text + ')';
}

/** Records the decision on one queue row. Validates everything, writes
 *  ONE immutable sign-off record, then updates queue/matrix/audit/mail.
 *  Returns a human-readable result.
 *
 *  v20.8 (round 5 TR27): `expect` is optional. The guided queue loops pass
 *  the request the decider answered ({ requestId, trainee, skillId, skill,
 *  decision }). The row is then found again by that REQUEST ID in the queue
 *  read here, under this lock (queueRequestRowV20_8_), and `row` is not used:
 *  between the loop's draft write and this lock another writer may have
 *  re-sorted the queue. When the request is not found, no longer names the
 *  same trainee and skill, or its DECISION is not the one the decider chose,
 *  nothing is recorded and the reason is returned (and logged as SKILL
 *  DECISION BLOCKED). Callers without `expect` (the stranded migration, a
 *  witnessed skill) are unchanged.
 *
 *  v20.8 (round 6 TR34): the guided loops also pass `decidedBy` and
 *  `rationale`, the DECIDED BY and reason their draft wrote. When given, the
 *  row's DECIDED BY and reason must still be exactly those, so the single
 *  writer records only this session's own draft, never a draft another
 *  decider (or a hand edit) put on the row in between.
 *
 *  v20.8 (round 6 TR35): the RECORD checkbox passes the request as it was
 *  ticked (queueTickedRequestV20_8_, `via` 'tick'): its REQUEST ID, trainee,
 *  SKILL ID, SKILL, DECISION, DECIDED BY and reason, read when the edit event
 *  is handled. It is found again by REQUEST ID as above, and nothing is
 *  recorded when it is gone or names another trainee or skill, or when its
 *  DECISION, DECIDED BY or reason changed after the tick. A ticked row with no
 *  REQUEST ID (a new row before a guided loop or a record gives it one) is
 *  still found by the ticked row number, as before, but only while that row
 *  names the trainee, SKILL ID and SKILL that were ticked
 *  (queueTickedRowV20_8_).
 *
 *  v20.8 (round 6 TR36): a REQUEST ID found on more than one row is refused
 *  with its own text (queueRequestDuplicateV20_8_), not as moved or changed.
 *
 *  v20.8 (round 6b TR40): recordPendingDecisionsV20_1 passes each pending
 *  request as its one read of the queue saw it (queueReadRequestV20_8_, `via`
 *  'pending'), because each record before it rebuilds the matrix and re-sorts
 *  the queue. It is handled as a tick is: found again by REQUEST ID, or with no
 *  REQUEST ID by the row number only while that row names the same trainee,
 *  SKILL ID and SKILL; nothing is recorded when it moved out of reach or its
 *  DECISION, DECIDED BY or reason changed, and the refusal ends "Run this
 *  again."
 *
 *  v20.8 (round 6b TR44): the tick and recordPending also pass the DECISION
 *  DATE and EXPIRATION they read (`decisionDate`, `expiration`), and nothing is
 *  recorded when either changed after that read (queueDatesUnchangedV20_8_:
 *  compared as dates by getTime(), a blank equal only to a blank). The record
 *  then holds the five decision cells the tick or the run saw. The guided
 *  loops pass no dates (their own draft wrote today's), so they are unchanged.
 *
 *  Fix round 9b-2 (RV9B-1): `migrate` is given only by the stranded migration
 *  (applyStrandedDecisionsV20_1), as { requestId: the REQUEST ID it read }.
 *  The migration's tag (MIGRATION_TAG_V20_8) is then added to the row's reason
 *  on 20 here, under this lock, only once every check below has passed, and
 *  only while the row still holds that REQUEST ID. A row refused for any
 *  reason (the reason standard, authority, the evidence gate, the dates, the
 *  write hold, a missing REQUEST ID) is left exactly as it was, and the
 *  refusal says so. The 21 record carries the tag exactly as before. Until
 *  9b-2 the migration wrote the tag before this function ran its checks, so a
 *  row refused here kept a tag that read as migrated when it was not. */
function recordDecisionForRowV20_1_(row, expect, migrate) {
  return withScriptLockV20_1_('recordDecision', 30000, function () {
    var t = queueTableV20_1_();
    if (!t.ok) return 'Queue not found.';
    if (expect) {
      var tick8 = expect.via === 'tick';
      var pend8 = expect.via === 'pending';
      var hit = (tick8 || pend8) && !String(expect.requestId || '').trim() ? queueTickedRowV20_8_(t, row, expect)
        : queueRequestRowV20_8_(t, expect);
      // round 6 TR36: a REQUEST ID on two rows has its own refusal
      var dup8 = hit ? '' : queueRequestDuplicateV20_8_(t, expect.requestId);
      if (dup8) {
        systemLog_('WARN', 'SKILL DECISION BLOCKED', String(expect.requestId || '').trim() + ' | ' + dup8);
        return dup8;
      }
      // round 6 TR36: the sentence's own period goes too, so the refusal ends with one
      var why = !hit ? (tick8 ? 'it is gone or changed since you ticked RECORD'
          : pend8 ? 'it moved or changed after this run read the queue'
          : QUEUE_REQUEST_MOVED_V20_8.replace(/\. Nothing was written for this row\.$/, ''))
        : (t.col['DECISION'] === undefined || String(hit.r[t.col['DECISION']] || '').trim() !== String(expect.decision || ''))
          ? (tick8 ? 'its DECISION changed after you ticked RECORD'
            : pend8 ? 'its DECISION changed after this run read the queue'
            : 'its DECISION on ' + TAB.SKILL_VALIDATION + ' is no longer the one you chose')
          : !queueDraftIsTheSessionsV20_8_(t, hit.r, expect)
            ? (tick8 ? 'its DECIDED BY or reason changed after you ticked RECORD'
              : pend8 ? 'its DECIDED BY or reason changed after this run read the queue'
              : 'its DECIDED BY or reason on ' + TAB.SKILL_VALIDATION + ' is no longer your draft')
          // round 6b TR44: the dates the tick or the run read, too
          : !queueDatesUnchangedV20_8_(t, hit.r, expect)
            ? (tick8 ? 'its DECISION DATE or EXPIRATION changed after you ticked RECORD'
              : pend8 ? 'its DECISION DATE or EXPIRATION changed after this run read the queue'
              : 'its DECISION DATE or EXPIRATION on ' + TAB.SKILL_VALIDATION + ' is no longer your draft') : '';
      if (why) {
        var gone = 'Request ' + (String(expect.requestId || '').trim() || '(no REQUEST ID)') + ' (' +
          expect.trainee + ' / ' + expect.skill + ') NOT recorded: ' + why + '.' +
          (tick8 ? ' Check the row, then tick RECORD again.' : pend8 ? ' Run this again.' : '');
        systemLog_('WARN', 'SKILL DECISION BLOCKED', String(expect.requestId || '') + ' | ' + gone);
        return gone;
      }
      row = hit.row;
    }
    var sh = t.sheet;
    var width = Math.max(sh.getLastColumn(), QUEUE_RECORD_COL_V20_1);
    var r = sh.getRange(row, 1, 1, width).getValues()[0];

    var trainee = cleanNameV20_1_(r[t.col['TRAINEE']]);
    var skillId = String(r[t.col['SKILL ID']] || '').trim();
    var skill = String(r[t.col['SKILL']] || '').trim();
    var decision = String(r[t.col['DECISION']] || '').trim();
    var decidedBy = String(r[t.col['DECIDED BY']] || '').trim();
    var decisionDate = parseDateSafeV20_1_(r[t.col['DECISION DATE']]);
    var expiration = parseDateSafeV20_1_(r[t.col['EXPIRATION']]);
    var rationale = String(r[t.col['RATIONALE']] || '').trim();
    var status = String(r[t.col['RECORD STATUS']] || '').trim();
    var requestId = t.col['REQUEST ID'] !== undefined ? String(r[t.col['REQUEST ID']] || '').trim() : '';
    // Fix round 9b-2 (RV9B-1): what the migration's refusal says about the reason on 20.
    var migrateRaw = migrate ? String(r[t.col['RATIONALE']] || '') : '';
    var migrateNote = !migrate ? '' : ' Nothing written; its reason on ' + TAB.SKILL_VALIDATION + ' was left as it was' +
      (migrateRaw.indexOf(MIGRATION_TAG_V20_8) >= 0 ? '' : ', not tagged ' + MIGRATION_TAG_V20_8) + '.';
    // round 6 TR34, kept for the tag now written here: the row still holds the
    // request the migration read, or it is left alone.
    var migrateRid = migrate ? String(migrate.requestId || '').trim() : '';
    if (migrateRid && requestId !== migrateRid) {
      var movedMsg = 'Row ' + row + ' NOT recorded: request ' + migrateRid + ' is no longer on that row.' +
        migrateNote + ' Run this again.';
      systemLog_('WARN', 'SKILL DECISION BLOCKED', migrateRid + ' | ' + movedMsg);
      return movedMsg;
    }

    if (!trainee) return 'Row ' + row + ': empty row; nothing to record.';
    if (status !== 'OPEN') return 'Row ' + row + ' is ' + (status || 'blank') + ', not OPEN. Nothing recorded.';

    var problems = [];
    if (QUEUE_DECISIONS_V19.indexOf(decision) < 0) problems.push('choose an approved decision');
    if (!decidedBy) problems.push('DECIDED BY is empty');
    if (!decisionDate) problems.push('DECISION DATE is empty or unreadable');
    if (decisionDate && !notFutureV20_1_(decisionDate)) problems.push('DECISION DATE is in the future');
    // v20.8.1 (Phase 3c T4): the portal's reason standard (signoffReasonProblemV20_8_),
    // here at the single writer, so every tracker path into the log applies it. A
    // reason that is only the override marker, or one letter, is refused. The
    // tracker's own [direct entry] tag (recordSkillDirectV20_1) is not counted.
    // Fix round 9b (XV-1): nor is its [migrated v20.1] tag (the stranded
    // migration), every occurrence of either, so a row tagged by an earlier
    // run does not pass a later RECORD tick on the tag's letters.
    // Fix round 9b-2 (RV9B-6): a refusal says when a tag was not counted.
    var reason8 = trackerReasonProblemV20_8_(rationale);
    if (reason8) problems.push(reason8);
    if (expiration && decisionDate && expiration.getTime() < decisionDate.getTime()) {
      problems.push('EXPIRATION is before DECISION DATE');
    }
    if (!requestId) {
      ensureQueueRequestIdsV20_1_();
      var again = queueTableV20_1_();
      requestId = again.col['REQUEST ID'] !== undefined
        ? String(again.sheet.getRange(row, again.col['REQUEST ID'] + 1).getValue() || '').trim() : '';
      if (!requestId) problems.push('no REQUEST ID column — run applyMigrationV20_1() first');
    }
    var authority = deciderAuthorityV20_1_(decidedBy, 'queue row ' + row + (requestId ? ' | ' + requestId : ''));
    if (!authority.allowed) problems.push('authority check failed: ' + authority.note);
    // Round 8b cleanup (F1): the write guard, here at the single writer to the
    // permanent sign-off log, so every path that records (the RECORD checkbox,
    // recordPending, the stranded migration, the guided queue, tab 23, a
    // witnessed skill) is held while a PROGRAM STATUS of this name is in doubt.
    var hold8 = masterStatusWriteHoldV20_8_(trainee);
    if (hold8) problems.push(hold8.reason.replace(/\.$/, ''));
    // v20.2 SPEC-v20.2.md #2: this is the single writer to the permanent
    // sign-off log, and until now it never once consulted the evidence it was
    // certifying. An approval on a skill the matrix does not call READY FOR
    // VALIDATION is still allowed - judgement is the point of a decider - but
    // it must be typed, not defaulted, and it is stamped forever.
    var evGate = evidenceGateProblemV20_2_(decision, trainee, skillId, rationale);
    if (evGate) problems.push(evGate);
    if (problems.length) {
      var msg = 'Row ' + row + ' NOT recorded: ' + problems.join('; ') + '.' + migrateNote;
      systemLog_('WARN', 'SKILL DECISION BLOCKED', requestId + ' | ' + msg);
      return msg;
    }
    // Fix round 9b-2 (RV9B-1): the stranded migration's tag, only now that every
    // check has passed, written as the migration wrote it before (two spaces and
    // the tag after the reason, once), and recorded with it.
    if (migrate) {
      if (migrateRaw.indexOf(MIGRATION_TAG_V20_8) < 0) {
        migrateRaw += '  ' + MIGRATION_TAG_V20_8;
        sh.getRange(row, t.col['RATIONALE'] + 1).setValue(migrateRaw);
      }
      rationale = migrateRaw.trim();
    }

    var idx = signoffIndexV20_1_();
    var prior = idx.byRequestId[requestId] || [];
    var dup = prior.filter(function (p) { return p.decision === decision; });
    if (dup.length) {
      if (t.col['RECORD STATUS'] !== undefined) {
        sh.getRange(row, t.col['RECORD STATUS'] + 1).setValue(statusForDecisionV20_1_(decision));
      }
      return 'Row ' + row + ': this exact decision is already recorded (' + dup[0].decisionId +
             '). Status corrected; no duplicate written.';
    }
    var contradiction = prior.filter(function (p) { return p.decision !== decision; });
    var supersedes = '';
    if (contradiction.length) {
      supersedes = contradiction[contradiction.length - 1].decisionId;
    }

    // v20.2: when a decider overrides the evidence gate, the permanent record
    // says WHAT was overridden, not merely that something was. The marker leads
    // the rationale so it is visible without reading to the end of a paragraph.
    var overrodeGate = (decision === 'Approve sign-off' &&
      String(rationale).indexOf(OVERRIDE_MARKER_V20_2) >= 0);
    if (overrodeGate) {
      var wasReadiness = skillReadinessNowV20_2_(trainee, skillId) || 'not on the matrix';
      if (wasReadiness !== 'READY FOR VALIDATION') {
        rationale = OVERRIDE_MARKER_V20_2 + ' (matrix read "' + wasReadiness + '") ' +
          rationale.split(OVERRIDE_MARKER_V20_2).join('').trim();
      }
    }

    var decisionId = newIdV20_1_('SD');
    var record = {
      'DECISION ID': decisionId, 'TIMESTAMP': new Date(), 'TRAINEE': trainee,
      'SKILL ID': skillId, 'SKILL': skill, 'DECISION': decision,
      // v20.8 (Phase 3b TR3): the verified actor, not the self-typed cell (ACTIVE tier).
      'DECIDED BY': permanentDecidedByV20_8_(decidedBy, authority),
      'DECISION DATE': decisionDate, 'EXPIRATION': expiration || '',
      'RATIONALE': rationale, 'SOURCE QUEUE ROW': row,
      'STANDARD / CATALOG VERSION': String(CONFIG.SKILL_STANDARD || ''),
      'REQUEST ID': requestId, 'SUPERSEDES': supersedes,
      // round 8b (acceptance check 9): the registry PERSON ID when exactly one
      // active registry row has the acting email; otherwise the email, as before
      'DECIDED BY PERSON ID': registryPersonIdForEmailV20_8_(authority.email) || authority.email || '',
      'WRITER VERSION': SCEMS_WRITER_VERSION
    };
    appendRowsHeaderMappedV20_1_(TAB.SKILL_SIGNOFF, 4, [record],
      ['DECISION ID', 'TRAINEE', 'DECISION', 'REQUEST ID']);

    if (t.col['RECORD STATUS'] !== undefined) {
      sh.getRange(row, t.col['RECORD STATUS'] + 1).setValue(statusForDecisionV20_1_(decision));
    }
    try { rebuildSkillMatrixV19_(); } catch (e2) {
      systemLog_('ERROR', 'MATRIX REBUILD FAILED AFTER DECISION', decisionId + ' | ' + e2);
    }
    systemLog_('INFO', 'SKILL DECISION RECORDED',
      decisionId + ' | ' + requestId + ' | ' + trainee + ' | ' + skillId + ' | ' + decision +
      (supersedes ? ' | supersedes ' + supersedes : '') +
      (authority.verified ? '' : ' | IDENTITY UNVERIFIED'));
    if (!authority.verified) {
      sendMail_(CONFIG.TCO_EMAIL, 'Decision recorded without verified identity : ' + decisionId,
        trainee + ' / ' + skill + ' / ' + decision + ' recorded with DECIDED BY "' + decidedBy +
        '".\nThe platform did not reveal the editing account, so identity is attested, not verified.\n' +
        'If this was not you or your designee, run the revocation workflow.');
    }
    return 'Recorded ' + decisionId + ' : ' + trainee + ' / ' + skill + ' / ' + decision + '.';
  });
}

/** v20.8 (round 6 TR35). The request on queue row `row` as a RECORD tick
 *  sees it, read when the edit event is handled, before the script lock, as
 *  the `expect` of recordDecisionForRowV20_1_: { via: 'tick', requestId,
 *  trainee, skillId, skill (the first 40 characters, as queueRequestRowV20_8_
 *  compares it), decision, decidedBy, rationale }. Blank values when the queue
 *  or the row cannot be read (the single writer then reports that). READ-ONLY.
 *  Round 6b TR44: also decisionDate and expiration, the cells as read. */
function queueTickedRequestV20_8_(row) {
  var t = queueTableV20_1_();
  var r = (t.ok && t.rows[row - t.firstDataRow]) || [];
  var cell = function (h) { var v = t.ok && t.col[h] !== undefined ? r[t.col[h]] : ''; return v == null ? '' : v; };
  return { via: 'tick', requestId: String(cell('REQUEST ID')).trim(), trainee: cleanNameV20_1_(cell('TRAINEE')),
           skillId: String(cell('SKILL ID')).trim(), skill: String(cell('SKILL')).slice(0, 40),
           decision: String(cell('DECISION')).trim(), decidedBy: cell('DECIDED BY'), rationale: cell('RATIONALE'),
           decisionDate: cell('DECISION DATE'), expiration: cell('EXPIRATION') };
}

/** v20.8 (round 6 TR35). For a RECORD tick on a row with no REQUEST ID: the
 *  ticked row of a queue table just read under the lock, as { row, r }, only
 *  while it still names the ticked trainee (normalised), SKILL ID and SKILL
 *  (the first 40 characters); otherwise null. */
function queueTickedRowV20_8_(t, row, expect) {
  var r = t.rows[row - t.firstDataRow] || [];
  var cell = function (h) { return t.col[h] === undefined || r[t.col[h]] == null ? '' : r[t.col[h]]; };
  if (normalizeNameV20_1_(cleanNameV20_1_(cell('TRAINEE'))) !== normalizeNameV20_1_(expect.trainee)) return null;
  if (String(cell('SKILL ID')).trim() !== String(expect.skillId || '').trim()) return null;
  if (t.col['SKILL'] !== undefined && String(cell('SKILL')).slice(0, 40) !== String(expect.skill || '')) return null;
  return { row: row, r: r };
}

/** v20.8 (round 6b TR40). Row `r` of queue table `t`, as the caller's read
 *  saw it, as the `expect` of recordDecisionForRowV20_1_: { via, requestId,
 *  trainee, skillId, skill (the first 40 characters), decision, decidedBy,
 *  rationale, decisionDate, expiration (round 6b TR44) }, the fields
 *  queueTickedRequestV20_8_ gives for a tick. READ-ONLY. */
function queueReadRequestV20_8_(t, r, via) {
  var cell = function (h) { var v = t.col[h] !== undefined ? r[t.col[h]] : ''; return v == null ? '' : v; };
  return { via: via, requestId: String(cell('REQUEST ID')).trim(), trainee: cleanNameV20_1_(cell('TRAINEE')),
           skillId: String(cell('SKILL ID')).trim(), skill: String(cell('SKILL')).slice(0, 40),
           decision: String(cell('DECISION')).trim(), decidedBy: cell('DECIDED BY'), rationale: cell('RATIONALE'),
           decisionDate: cell('DECISION DATE'), expiration: cell('EXPIRATION') };
}

/** v20.8 (round 6 TR34). True unless `expect` names the DECIDED BY or the
 *  reason a guided session's draft wrote (expect.decidedBy, expect.rationale)
 *  and the queue row `r` (of table `t`) no longer holds exactly that. The
 *  apostrophe sanitizeCellV20_1_ puts before a leading = + - @ is not part of
 *  the value Sheets keeps, so it is ignored on both sides. */
function queueDraftIsTheSessionsV20_8_(t, r, expect) {
  var text = function (v) { return String(v == null ? '' : v).replace(/^'(?=[=+\-@\t\r])/, '').trim(); };
  var cell = function (h) { return t.col[h] === undefined ? '' : text(r[t.col[h]]); };
  if (expect.decidedBy !== undefined && cell('DECIDED BY') !== text(expect.decidedBy)) return false;
  if (expect.rationale !== undefined && cell('RATIONALE') !== text(expect.rationale)) return false;
  return true;
}

/** v20.8 (round 6b TR44). True unless `expect` carries the DECISION DATE or
 *  EXPIRATION its read saw (expect.decisionDate, expect.expiration) and the
 *  queue row `r` (of table `t`) now holds another. Compared as the single
 *  writer reads them (parseDateSafeV20_1_), by getTime(); a blank cell equals
 *  only a blank one, and a cell that does not read as a date is compared as
 *  its text. */
function queueDatesUnchangedV20_8_(t, r, expect) {
  var key = function (v) {
    if (v == null || String(v).trim() === '') return '';
    var d = parseDateSafeV20_1_(v);
    return d ? 't' + d.getTime() : 's' + String(v).trim();
  };
  var cell = function (h) { return t.col[h] === undefined ? '' : r[t.col[h]]; };
  if (expect.decisionDate !== undefined && key(cell('DECISION DATE')) !== key(expect.decisionDate)) return false;
  if (expect.expiration !== undefined && key(cell('EXPIRATION')) !== key(expect.expiration)) return false;
  return true;
}

function statusForDecisionV20_1_(decision) {
  if (decision === 'Return for more evidence') return 'RETURNED';
  if (decision === 'Revoke sign-off') return 'REVOKED';
  return 'RECORDED';
}

/** Menu action: records every OPEN row whose four fields are complete.
 *  One lock per row, the single writer's (round 6b TR45); sequential, no
 *  per-cell storms; per-row report.
 *
 *  v20.8 (round 6b TR40): the single writer takes the script lock for each
 *  row, and each record rebuilds the matrix, which re-sorts the queue, so the
 *  row numbers of this one read go stale. Each row is therefore handed over
 *  as this read saw it (REQUEST ID, trainee, SKILL ID, SKILL, DECISION,
 *  DECIDED BY, reason, and from round 6b TR44 DECISION DATE and EXPIRATION;
 *  queueReadRequestV20_8_), and the single writer finds it
 *  again by REQUEST ID under its lock. Only drafts this read saw are recorded;
 *  one that moved out of reach or changed is not, and its line ends "Run this
 *  again." Who is recorded as deciding is unchanged: the single writer's
 *  identity check on the account running this (TR3), with the typed DECIDED BY
 *  kept beside it when it names someone else. */
function recordPendingDecisionsV20_1() {
  var deny8 = editorOnlyV20_8_('recordPendingDecisionsV20_1'); if (deny8) return deny8;
  var t = queueTableV20_1_();
  if (!t.ok) return 'Queue not found.';
  var candidates = [];
  var read8 = {};   // round 6b TR40: each candidate as this read saw it, by row
  t.rows.forEach(function (r, i) {
    if (!String(r[t.col['TRAINEE']] || '').trim()) return;
    if (String(r[t.col['RECORD STATUS']] || '').trim() !== 'OPEN') return;
    if (!String(r[t.col['DECISION']] || '').trim()) return;
    if (!String(r[t.col['RATIONALE']] || '').trim()) return;
    candidates.push(t.firstDataRow + i);
    read8[t.firstDataRow + i] = queueReadRequestV20_8_(t, r, 'pending');
  });
  if (!candidates.length) {
    var none = 'No completed OPEN decisions to record.';
    try { SpreadsheetApp.getUi().alert(none); } catch (e) {}
    return none;
  }
  var out = [];
  candidates.forEach(function (row) {
    try { out.push(recordDecisionForRowV20_1_(row, read8[row])); }
    catch (e2) { out.push('Row ' + row + ' FAILED: ' + e2); }
  });
  var msg = 'RECORD PENDING DECISIONS\n\n' + out.join('\n');
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg.slice(0, 1400)); } catch (e3) {}
  return msg;
}

/* ---------------------------------------------------------------- *
 *  Reconciliation (PUBLIC name preserved) — ID-matched
 * ---------------------------------------------------------------- */

/** READ-ONLY. Queue vs sign-off log, matched by REQUEST ID and decision
 *  type. Reports phantom RECORDED rows, status lag, stranded rows, and
 *  type contradictions. Never "fixes" anything itself. */
function reconcileDecisionsV20() {
  var deny8 = editorOnlyV20_8_('reconcileDecisionsV20'); if (deny8) return deny8;
  var t = queueTableV20_1_();
  var idx = signoffIndexV20_1_();
  var L = ['QUEUE ↔ SIGN-OFF RECONCILIATION (ID-matched) — READ ONLY', ''];
  if (!t.ok || !idx.ok) return 'Queue or sign-off log not found.';
  var phantom = [], lag = [], stranded = [], badDate = [], mismatch = [], open = 0;
  var legacyMatched = 0, legacyRows = 0;

  t.rows.forEach(function (r, i) {
    var trainee = cleanNameV20_1_(r[t.col['TRAINEE']]);
    if (!trainee) return;
    var row = t.firstDataRow + i;
    var status = String(r[t.col['RECORD STATUS']] || '').trim();
    var decision = String(r[t.col['DECISION']] || '').trim();
    var skillId = String(r[t.col['SKILL ID']] || '').trim();
    var requestId = t.col['REQUEST ID'] !== undefined ? String(r[t.col['REQUEST ID']] || '').trim() : '';
    var dateOk = !!parseDateSafeV20_1_(r[t.col['DECISION DATE']]);
    var fieldsFilled = decision && String(r[t.col['DECIDED BY']] || '').trim() &&
                       String(r[t.col['RATIONALE']] || '').trim();
    if (!requestId) { legacyRows++; if (status === 'OPEN') open++; return; }
    var answers = idx.byRequestId[requestId] || [];
    var sameType = answers.filter(function (a) { return a.decision === decision; });
    var pairKey = normalizeNameV20_1_(trainee) + '||' + skillId;
    var legacySameType = (idx.byPair[pairKey] || []).filter(function (a) {
      return a.decision === decision; });

    if ((status === 'RECORDED' || status === 'RETURNED' || status === 'REVOKED') && !sameType.length) {
      if (legacySameType.length) {
        // Decided before v20.1: the record exists on the log without a
        // request ID. Recognized, not phantom. applyLinkDecisionsV20_1
        // writes the linkage so this bucket empties permanently.
        legacyMatched++;
      } else {
        phantom.push('row ' + row + ' ' + trainee + ' : status ' + status +
          ' but no ' + (decision || '(no decision)') + ' on the log for ' + requestId);
      }
    }
    if (status === 'OPEN') {
      open++;
      if (sameType.length) lag.push('row ' + row + ' ' + trainee + ' : ' + sameType[0].decisionId +
        ' exists; status never flipped');
      else if (fieldsFilled && dateOk) stranded.push('row ' + row + ' ' + trainee + ' : ' + decision);
      else if (fieldsFilled && !dateOk) badDate.push('row ' + row + ' ' + trainee +
        ' : all fields filled but DECISION DATE is unreadable — clear the date cell and re-pick it');
      else if (answers.length) {
        mismatch.push('row ' + row + ' ' + trainee + ' : log has ' + answers.map(function (a) {
          return a.decision; }).join('+') + ' but the row now asks ' + (decision || '(nothing)') +
          ' — an older decision does NOT satisfy this request');
      }
    }
  });

  L.push('Open requests            : ' + open);
  L.push('Legacy-matched (pre-v20.1, unlinked) : ' + legacyMatched +
    (legacyMatched ? '  → applyLinkDecisionsV20_1("LINK LEGACY") writes the linkage' : ''));
  L.push('');
  L.push('PHANTOM (status set, record missing) : ' + phantom.length);
  phantom.slice(0, 10).forEach(function (x) { L.push('   ' + x); });
  L.push('STATUS LAG (record exists)           : ' + lag.length);
  lag.slice(0, 10).forEach(function (x) { L.push('   ' + x); });
  L.push('STRANDED (complete, never recorded)  : ' + stranded.length);
  stranded.slice(0, 10).forEach(function (x) { L.push('   ' + x); });
  L.push('STRANDED, DATE UNREADABLE            : ' + badDate.length);
  badDate.slice(0, 10).forEach(function (x) { L.push('   ' + x); });
  L.push('TYPE CONTRADICTIONS                  : ' + mismatch.length);
  mismatch.slice(0, 10).forEach(function (x) { L.push('   ' + x); });
  L.push('');
  L.push((phantom.length || lag.length || stranded.length || badDate.length || mismatch.length)
    ? 'Run previewStrandedDecisionsV20_1() before any repair.'
    : 'The queue and the sign-off log agree.');
  var msg = L.join('\n');
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg.slice(0, 1400)); } catch (e) {}
  return msg;
}

/* ---------------------------------------------------------------- *
 *  Stranded-decision migration (previewed, auditable, ID-matched)
 * ---------------------------------------------------------------- */

/** READ-ONLY preview of every stranded decision with its proposed
 *  disposition and every governance flag (e.g. closed trainee). */
function previewStrandedDecisionsV20_1() {
  var deny8 = editorOnlyV20_8_('previewStrandedDecisionsV20_1'); if (deny8) return deny8;
  var t = queueTableV20_1_();
  if (!t.ok) return 'Queue not found.';
  // v20.8 round 8b (G2): closed = every master row of the name inactive; a re-enrolled trainee is not closed.
  var closed = closedTraineeNormsV20_8_(), onMaster = Object.create(null);
  masterTraineeRowsV20_1_().forEach(function (m) { onMaster[m.norm] = true; });
  // Round 8b cleanup (F1): a name with a PROGRAM STATUS in doubt is flagged and held.
  var holdOf = writeHoldLookupV20_8_();
  var idx = signoffIndexV20_1_();
  var L = ['STRANDED DECISION MIGRATION PREVIEW — READ ONLY. Nothing was written.', ''];
  var n = 0, refusedN = 0;
  t.rows.forEach(function (r, i) {
    var trainee = cleanNameV20_1_(r[t.col['TRAINEE']]);
    if (!trainee) return;
    if (String(r[t.col['RECORD STATUS']] || '').trim() !== 'OPEN') return;
    var decision = String(r[t.col['DECISION']] || '').trim();
    var decidedBy = String(r[t.col['DECIDED BY']] || '').trim();
    var date = parseDateSafeV20_1_(r[t.col['DECISION DATE']]);
    var rationale = String(r[t.col['RATIONALE']] || '').trim();
    if (!decision || !decidedBy || !date || !rationale) return;
    n++;
    var row = t.firstDataRow + i;
    var requestId = t.col['REQUEST ID'] !== undefined ? String(r[t.col['REQUEST ID']] || '').trim() : '(assigned on apply)';
    var flags = [];
    var tn = normalizeNameV20_1_(trainee);
    var hold8 = holdOf(trainee);
    if (hold8) flags.push('HELD : PROGRAM STATUS IN DOUBT — ' + hold8.reason +
      ' Apply skips this row, with or without "INCLUDE CLOSED".');
    else if (closed[tn]) flags.push('TRAINEE IS CLOSED/RELEASED — confirm with the Division Chief before recording');
    else if (!onMaster[tn]) flags.push('TRAINEE NOT ON THE ACTIVE MASTER — treated as closed; Division Chief confirmation required');
    var prior = requestId && idx.byRequestId[requestId] ? idx.byRequestId[requestId] : [];
    if (prior.length) flags.push('log already holds ' + prior.map(function (p) { return p.decision; }).join('+') + ' for this request');
    // Fix round 9b (XV-1): the apply step refuses a reason the standard refuses
    // (the tracker's own tags not counted), and leaves that row untagged.
    var reason9b = trackerReasonProblemV20_8_(rationale);
    if (reason9b) flags.push('REASON REFUSED : ' + reason9b + '. Apply does not record or tag this row.');
    L.push('row ' + row + ' | ' + requestId + ' | ' + trainee + ' | ' +
      String(r[t.col['SKILL']] || '').slice(0, 30) + ' | ' + decision + ' by ' + decidedBy +
      ' @ ' + dateKeyV20_1_(date));
    // Fix round 9b-2 (RV9B-5): a row whose reason apply refuses is not proposed for recording.
    if (reason9b) refusedN++;
    L.push(reason9b ? '   proposed: NONE — apply refuses this reason (FLAG below); the row is left as it is, not recorded'
      : '   proposed: record with the ORIGINAL decider, date, and rationale, annotated "migrated v20.1"');
    flags.forEach(function (f) { L.push('   FLAG: ' + f); });
  });
  L.push('');
  L.push(n ? n + ' stranded decision(s)' +
             (refusedN ? ', ' + refusedN + ' of them with a reason apply refuses (REASON REFUSED above: ' +
               'apply does not record or tag those)' : '') +
             '. Apply with applyStrandedDecisionsV20_1("RECORD STRANDED")' +
             ' — rows flagged for a closed trainee are SKIPPED unless the second argument is' +
             ' "INCLUDE CLOSED" after Division Chief confirmation.'
           : 'Nothing stranded.');
  var msg = L.join('\n');
  Logger.log(msg);
  return msg;
}

/** APPLY step. Requires the literal token. Records each stranded row via
 *  the validated path, preserving the original decider/date/rationale.
 *  Closed-trainee rows are skipped unless explicitly included. */
function applyStrandedDecisionsV20_1(confirmToken, includeClosedToken) {
  var deny8 = editorOnlyV20_8_('applyStrandedDecisionsV20_1'); if (deny8) return deny8;
  if (confirmToken !== 'RECORD STRANDED') {
    return 'Not run. Call applyStrandedDecisionsV20_1("RECORD STRANDED") after reviewing the preview.';
  }
  var includeClosed = includeClosedToken === 'INCLUDE CLOSED';
  // v20.8 (round 6 TR34): every write to the queue's rows here holds the script
  // lock (the single writer takes its own for each row it records).
  // round 6b TR41: when that lock is busy nothing is written, and the run ends
  // with its summary and its 18 row, as it does when a row fails. Round 6c
  // TR49: any other error is passed on (REQUEST IDs may already be written).
  try { ensureQueueRequestIdsLockedV20_8_(); } catch (eI) {
    if (!/Could not obtain the script lock/.test(String(eI))) throw eI;
    var busy = 'STRANDED DECISION MIGRATION\n\nNothing recorded: ' + eI + ' (nothing written). Run this again in a minute.';
    systemLog_('WARN', 'STRANDED DECISIONS MIGRATED', '0 processed, 0 skipped | ' + eI);
    Logger.log(busy);
    return busy;
  }
  var t = queueTableV20_1_();
  // v20.8 round 8b (G2): closed = every master row of the name inactive; a re-enrolled trainee is not closed.
  var closed = closedTraineeNormsV20_8_(), onMaster = Object.create(null);
  masterTraineeRowsV20_1_().forEach(function (m) { onMaster[m.norm] = true; });
  // Round 8b cleanup (F1): a name with a PROGRAM STATUS in doubt is skipped
  // before anything is written (the rationale note included), even when
  // "INCLUDE CLOSED" is given; recordDecisionForRowV20_1_ holds it as well.
  var holdOf = writeHoldLookupV20_8_();
  var done = [], skipped = [];
  t.rows.forEach(function (r, i) {
    var trainee = cleanNameV20_1_(r[t.col['TRAINEE']]);
    if (!trainee) return;
    if (String(r[t.col['RECORD STATUS']] || '').trim() !== 'OPEN') return;
    var decision = String(r[t.col['DECISION']] || '').trim();
    if (!decision || !String(r[t.col['DECIDED BY']] || '').trim() ||
        !r[t.col['DECISION DATE']] || !String(r[t.col['RATIONALE']] || '').trim()) return;
    var row = t.firstDataRow + i;
    var hold8 = holdOf(trainee);
    if (hold8) {
      skipped.push('row ' + row + ' ' + trainee + ' (held : PROGRAM STATUS IN DOUBT — ' + hold8.reason + ')');
      return;
    }
    var tn2 = normalizeNameV20_1_(trainee);
    if ((closed[tn2] || !onMaster[tn2]) && !includeClosed) {
      skipped.push('row ' + row + ' ' + trainee + ' (' +
        (closed[tn2] ? 'closed trainee' : 'not on the active master — treated as closed') +
        '; needs Division Chief confirmation)');
      return;
    }
    var sh = t.sheet;
    var rid = t.col['REQUEST ID'] !== undefined ? String(r[t.col['REQUEST ID']] || '').trim() : '';
    var still;
    try { still = withScriptLockV20_1_('strandedTag', 30000, function () {
      // round 6 TR34: the row still holds the request read above, or it is left alone
      return !rid || String(sh.getRange(row, t.col['REQUEST ID'] + 1).getValue() || '').trim() === rid;
    }); } catch (eT) {
      // round 6b TR41: a busy lock fails this row only, as a busy record does; the run goes on to its summary
      done.push('row ' + row + ' FAILED: ' + eT + ' (nothing written)');
      return;
    }
    if (!still) {
      skipped.push('row ' + row + ' ' + trainee + ' (request ' + rid + ' is no longer on that row; nothing written. Run this again)');
      return;
    }
    // Fix round 9b (XV-1) and 9b-2 (RV9B-1): the '  [migrated v20.1]' tag
    // (MIGRATION_TAG_V20_8) is no longer written here, before the single
    // writer's checks. The single writer adds it under its own lock only when
    // every check passes (the reason standard on the decider's own words, the
    // tracker's tags never counted; authority; the evidence gate; the dates;
    // the write hold), still on the request read above. A row it refuses, for
    // any of these, is reported here in its words and left exactly as it was:
    // a tag on a row that was not recorded would read as migrated when it was not.
    try { done.push(recordDecisionForRowV20_1_(row, null, { requestId: rid })); }
    catch (e2) { done.push('row ' + row + ' FAILED: ' + e2); }
  });
  var msg = 'STRANDED DECISION MIGRATION\n\nRecorded/attempted:\n' +
    (done.length ? done.join('\n') : ' none') +
    '\n\nSkipped:\n' + (skipped.length ? skipped.join('\n') : ' none') +
    '\n\nRollback: a migrated decision is immutable; to undo one, use the Revoke ' +
    'workflow, which writes a superseding record and preserves the audit trail.';
  systemLog_('WARN', 'STRANDED DECISIONS MIGRATED', done.length + ' processed, ' + skipped.length + ' skipped');
  Logger.log(msg);
  return msg;
}

/* ---------------------------------------------------------------- *
 *  Lifecycle : atomic advancement and close-out
 * ---------------------------------------------------------------- */

var PHASES_V20_1 = ['Phase 1', 'Phase 2', 'Phase 3', 'Phase 4'];

/** Applies an approved advancement atomically: master phase + phase-start
 *  date + assignment history + audit + notification, under one lock. */
function applyAdvancementV20_1(traineeName, decidedBy, effectiveDate, rationale) {
  var deny8 = editorOnlyV20_8_('applyAdvancementV20_1'); if (deny8) return deny8;
  return withScriptLockV20_1_('applyAdvancement', 30000, function () {
    var resolved = resolveTraineeV20_1_(traineeName);
    if (!resolved.ok || !resolved.record) {
      throw new Error('Advancement not applied: trainee did not resolve (' + resolved.reason + ').');
    }
    var rec = resolved.record;
    // Round 8b cleanup (T8c, the write guard): a PROGRAM STATUS in doubt on this
    // row or another row of the name (a single row included) writes nothing.
    var hold8 = masterStatusWriteHoldV20_8_(rec.name);
    if (hold8) {
      systemLog_('WARN', 'ADVANCEMENT HELD : PROGRAM STATUS IN DOUBT', rec.name + ' | ' + hold8.reason);
      throw new Error('Advancement not applied: ' + hold8.reason);
    }
    if (rec.closed) throw new Error('Advancement not applied: trainee is closed/released.');
    var i = PHASES_V20_1.indexOf(rec.phase);
    if (i < 0) throw new Error('Advancement not applied: current phase "' + rec.phase + '" is not a known phase.');
    if (i === PHASES_V20_1.length - 1) {
      throw new Error('Trainee is in ' + rec.phase + '; clearance beyond Phase 4 is a governance action, not an automated one.');
    }
    var newPhase = PHASES_V20_1[i + 1];
    var eff = parseDateSafeV20_1_(effectiveDate) || new Date();
    if (!notFutureV20_1_(eff)) throw new Error('Advancement not applied: effective date is in the future.');

    var t = readTableV20_1_(TAB.MASTER, 4);
    var sh = t.sheet;
    sh.getRange(rec.row, t.col['CURRENT PHASE'] + 1).setValue(newPhase);
    if (t.col['PHASE START DATE'] !== undefined) {
      sh.getRange(rec.row, t.col['PHASE START DATE'] + 1).setValue(eff);
    }
    try {
      appendRowsHeaderMappedV20_1_(TAB.ASSIGNMENTS, 4, [{
        'ASSIGNMENT ID': newIdV20_1_('AS'), 'PERSON ID': resolved.personId || '',
        'TRAINEE': rec.name, 'LEVEL': rec.level, 'ENTRY PROFILE': rec.entryProfile,
        'FTO': rec.fto, 'FTO PERSON ID': '', 'PHASE': newPhase, 'PHASE START': eff,
        'STATUS': 'ACTIVE', 'OPENED': new Date(), 'CLOSED': '',
        'SOURCE': 'advancement by ' + decidedBy, 'NOTES': rationale || ''
      }], ['ASSIGNMENT ID', 'TRAINEE']);
    } catch (e2) {
      systemLog_('WARN', 'ASSIGNMENT HISTORY UNAVAILABLE', 'advancement recorded without history row: ' + e2);
    }
    systemLog_('INFO', 'ADVANCEMENT APPLIED',
      rec.name + ' : ' + rec.phase + ' → ' + newPhase + ' effective ' + dateKeyV20_1_(eff) + ' by ' + decidedBy);
    sendMail_(CONFIG.TCO_EMAIL, 'Advancement applied : ' + rec.name + ' → ' + newPhase,
      rec.name + ' advanced from ' + rec.phase + ' to ' + newPhase + ' effective ' +
      dateKeyV20_1_(eff) + '.\nDecided by: ' + decidedBy + '\nRationale: ' + (rationale || '(none)') +
      '\n\nMaster, phase-start date, and assignment history were updated together.');
    return rec.name + ' advanced to ' + newPhase + '.';
  });
}

/** Menu action: closes or releases a trainee ATOMICALLY. Archives the
 *  FULL master row, clears the FULL row (every live field including
 *  PHASE START DATE), closes open queue items, cancels open skill-queue
 *  requests, and re-scopes the forms.
 *  v20.8 (Phase 3b T-N3, narrowed by TR6): an open clinical-disagreement
 *  item (clinicalDisagreementItemV20_8_, Q2) is left open: the Medical
 *  Director on record settles it by filing, even after the trainee is closed
 *  and archived (rule K2 in decisionAlerts_), never a System cleanup. Those
 *  items are listed in the result and in 18 SYSTEM LOG. Every other open item
 *  of the trainee, two-key Advancement reviews included, closes exactly as
 *  before T-N3 ("Closed : trainee released", System): T-N3 left open every
 *  item queueItemForMedicalDirectorV20_8_ selects, and an Advancement review
 *  AWAITING MEDICAL DIRECTOR could then never close (no filing counts for a
 *  name no longer on 01 TRAINEE MASTER). */
function closeTraineeV20_1() {
  if (!gateV20_2_('CLOSE TRAINEE')) return;
  var ui = SpreadsheetApp.getUi();
  var resp = ui.prompt('Archive / remove trainee from the program',
    'This archives the full master row and clears it (program exit — not graduation).\n' +
    'For successful completion / independent partner, use Field Training → Clear for the truck.\n\n' +
    'Exact trainee name as shown on 01 TRAINEE MASTER:', ui.ButtonSet.OK_CANCEL);
  if (resp.getSelectedButton() !== ui.Button.OK) return;
  var name = cleanNameV20_1_(resp.getResponseText());
  if (!name) return;
  var res = closeNamedTraineeV20_8_(name);
  ui.alert(res.message);
  return res.closed ? res.message : undefined;
}

/** v20.8.1 (Phase 3c T3). The close itself, for the trainee `name`: no prompt
 *  and no alert. closeTraineeV20_1 (the menu, after its CLOSE TRAINEE gate and
 *  name prompt) and the TRAINEES Release tick (consoleEditV20_3_, after the
 *  same gate and a Yes/No naming the ticked trainee) both call it, so the tick
 *  closes the ticked trainee and no other. Returns { closed, message }:
 *  `closed` is the master name actually closed, or '' when it was not closed
 *  in full, and `message` says what happened.
 *  Fix-up (review of T3): a step that fails AFTER the archive row was added
 *  is not thrown: the archive row (and, once cleared, the 01 row) cannot be
 *  taken back, so the result says what was done and what was not
 *  (closeIncompleteV20_8_): `closed` '', `incomplete` the name. A failure
 *  before the archive row (a busy lock included) wrote nothing and is
 *  thrown as before. */
function closeNamedTraineeV20_8_(name) {
  var resolved = resolveTraineeV20_1_(name);
  if (!resolved.ok || !resolved.record) {
    return { closed: '', message: 'Could not resolve "' + name + '": ' + resolved.reason +
      (resolved.ambiguous.length ? '\nCandidates: ' + resolved.ambiguous.join(', ') : '') };
  }
  // Round 8b cleanup (T8c, the write guard): a PROGRAM STATUS in doubt on this
  // row or another row of the name (a single row included) writes nothing.
  var hold8 = masterStatusWriteHoldV20_8_(resolved.record.name);
  if (hold8) {
    systemLog_('WARN', 'CLOSE HELD : PROGRAM STATUS IN DOUBT', resolved.record.name + ' | ' + hold8.reason);
    return { closed: '', message: 'Not closed: ' + hold8.reason + '\n\nNothing was archived or cleared.' };
  }
  var done = { archived: false, cleared: false, closedQ: 0, cancelled: 0 };
  var out;
  try {
  out = withScriptLockV20_1_('closeTrainee', 30000, function () {
    var rec = resolved.record;
    var t = readTableV20_1_(TAB.MASTER, 4);
    var sh = t.sheet;
    var width = t.headers.length;
    var full = sh.getRange(rec.row, 1, 1, width).getValues()[0];

    var evals = 0;
    try {
      var eng = getSheetOrNullV20_1_(TAB.ENGINE);
      if (eng) { var v = eng.getRange(rec.row, 7).getValue(); if (typeof v === 'number') evals = v; }
    } catch (e) {}
    appendRowsHeaderMappedV20_1_(TAB.ARCHIVE, 4, [{
      'DATE ARCHIVED': new Date(), 'TRAINEE': rec.name, 'LEVEL': rec.level,
      'ENTRY PROFILE': rec.entryProfile, 'FTO': rec.fto, 'PHASE AT EXIT': rec.phase,
      'FINAL STATUS': rec.setStatus || 'Closed / Released', 'EVALS LOGGED': evals,
      'NOTES': 'Full row archived by v20.1: ' + full.map(function (x) {
        return x instanceof Date ? dateKeyV20_1_(x) : String(x == null ? '' : x); }).join(' | ').slice(0, 350)
    }], ['DATE ARCHIVED', 'TRAINEE']);
    done.archived = true;

    sh.getRange(rec.row, 1, 1, width).clearContent(); // ENTIRE row: no date/state survives for the next trainee
    done.cleared = true;

    var q = getSheetOrNullV20_1_(TAB.QUEUE);
    var closedQ = 0, leftForMd = [];
    if (q) {
      var qv = q.getRange(5, 1, Math.max(q.getMaxRows() - 4, 1), 6).getValues();
      for (var k = 0; k < qv.length; k++) {
        if (cleanNameV20_1_(qv[k][1]) === rec.name && qv[k][1] && !qv[k][5]) {
          // Phase 3b T-N3 / TR6: only a clinical-disagreement item stays open for the Medical Director
          if (clinicalDisagreementItemV20_8_(qv[k])) {
            leftForMd.push(TAB.QUEUE + ' row ' + (5 + k) + ': ' + String(qv[k][DQ_COL_V20_8.ITEM] == null ? '' : qv[k][DQ_COL_V20_8.ITEM]).trim());
            continue;
          }
          q.getRange(5 + k, 6).setValue('Closed : trainee released');
          q.getRange(5 + k, 7).setValue('System');
          q.getRange(5 + k, 8).setValue(new Date());
          closedQ++; done.closedQ = closedQ;
        }
      }
    }
    var sq = queueTableV20_1_();
    var cancelled = 0;
    if (sq.ok) {
      sq.rows.forEach(function (r2, i2) {
        if (cleanNameV20_1_(r2[sq.col['TRAINEE']]) !== rec.name) return;
        if (String(r2[sq.col['RECORD STATUS']] || '').trim() !== 'OPEN') return;
        sq.sheet.getRange(sq.firstDataRow + i2, sq.col['RECORD STATUS'] + 1)
          .setValue('CANCELLED : TRAINEE CLOSED');
        cancelled++; done.cancelled = cancelled;
      });
    }
    // Phase 3b A2: the body, not the editor-only entry point. This runs behind
    // the CLOSE TRAINEE gate and a spreadsheet prompt, and the TRAINEES
    // release tick reaches it from the edit trigger.
    try { refreshDropdownsV20_8_(); } catch (e3) {
      systemLog_('WARN', 'FORM SYNC AFTER CLOSE FAILED', String(e3));
    }
    try { rebuildSkillMatrixV19_(); } catch (e4) {}
    // TR18: the name stays a choice on the Decision Record while the item is
    // open (refreshDropdownsV20_8_ above), and the note says what to do if
    // the Medical Director on record cannot file it.
    var mdNote = leftForMd.length
      ? leftForMd.length + ' clinical-disagreement item(s) left OPEN for the Medical Director on record (' +
        CLINICAL_LEFT_OPEN_HOW_V20_8 + '): ' + leftForMd.join('; ') + '. ' + CLINICAL_LEFT_OPEN_IF_NOT_V20_8 : '';
    systemLog_('INFO', 'TRAINEE CLOSED',
      rec.name + ' | full row archived and cleared | ' + closedQ + ' decision item(s) closed | ' +
      (mdNote ? mdNote + ' | ' : '') + cancelled + ' skill request(s) cancelled');
    if (mdNote) systemLog_('WARN', 'TRAINEE CLOSED : CLINICAL DISAGREEMENT LEFT OPEN', rec.name + ' | ' + mdNote);
    return 'Closed ' + rec.name + '. Full row archived and cleared (' + width +
      ' columns, phase-start date included). ' + closedQ + ' decision item(s) closed, ' +
      (mdNote ? mdNote + '. ' : '') +
      cancelled + ' open skill request(s) cancelled, forms re-scoped. History preserved.';
  });
  } catch (err) {
    if (!done.archived) throw err;   // nothing was written: thrown as before
    return closeIncompleteV20_8_(resolved.record.name, done, err);
  }
  return { closed: resolved.record.name, message: out };
}

/** Fix-up (review of T3). A close that failed after the archive row was
 *  added to 17 TRAINEE ARCHIVE. Says, on 18 SYSTEM LOG (ERROR 'TRAINEE CLOSE
 *  INCOMPLETE') and in the returned message, what was done and what was not,
 *  so no one reads it as "nothing was closed". Writes nothing else. */
function closeIncompleteV20_8_(name, done, err) {
  var what = done.cleared
    ? name + ' was archived to ' + TAB.ARCHIVE + ' and cleared from ' + TAB.MASTER + ', then the close failed: ' +
      err + '. ' + done.closedQ + ' decision item(s) on ' + TAB.QUEUE + ' were closed and ' + done.cancelled +
      ' open skill request(s) on ' + TAB.SKILL_VALIDATION + ' were cancelled before it failed; any others of ' +
      name + ' are still open there, and the forms were not re-scoped. Close or cancel those by hand.'
    : name + ' was archived to ' + TAB.ARCHIVE + ' (a new row), then clearing their row on ' + TAB.MASTER +
      ' failed: ' + err + '. They are still on ' + TAB.MASTER + ' and nothing else was changed.';
  systemLog_('ERROR', 'TRAINEE CLOSE INCOMPLETE', what.slice(0, 600));
  return { closed: '', incomplete: name, message: 'Not closed in full: ' + what };
}

/** Legacy menu name preserved; same safe implementation. */
function archiveTrainee() {
  var deny8 = editorOnlyV20_8_('archiveTrainee'); if (deny8) return deny8;
  return closeTraineeV20_1();
}

/* ---------------------------------------------------------------- *
 *  Legacy decision linker : labels pre-v20.1 sign-off rows with the
 *  REQUEST ID of the queue row they answered. One-time, previewed,
 *  ambiguity-refusing. It writes ONLY into the empty REQUEST ID column
 *  of historical rows — never touches any other cell.
 * ---------------------------------------------------------------- */

function legacyLinkPlanV20_1_() {
  var t = queueTableV20_1_();
  var idx = signoffIndexV20_1_();
  var plan = { links: [], ambiguous: [], unmatched: [] };
  if (!t.ok || !idx.ok) return plan;
  var claimed = {};
  t.rows.forEach(function (r, i) {
    var trainee = cleanNameV20_1_(r[t.col['TRAINEE']]);
    if (!trainee) return;
    var status = String(r[t.col['RECORD STATUS']] || '').trim();
    if (status !== 'RECORDED' && status !== 'RETURNED' && status !== 'REVOKED') return;
    var requestId = t.col['REQUEST ID'] !== undefined ? String(r[t.col['REQUEST ID']] || '').trim() : '';
    if (!requestId) return;
    var decision = String(r[t.col['DECISION']] || '').trim();
    if ((idx.byRequestId[requestId] || []).some(function (a) { return a.decision === decision; })) return;
    var pairKey = normalizeNameV20_1_(trainee) + '||' + String(r[t.col['SKILL ID']] || '').trim();
    var candidates = (idx.byPair[pairKey] || []).filter(function (a) {
      return a.decision === decision && !claimed[a.row];
    });
    var row = t.firstDataRow + i;
    if (candidates.length === 1) {
      claimed[candidates[0].row] = true;
      plan.links.push({ queueRow: row, trainee: trainee, decision: decision,
                        requestId: requestId, signoffRow: candidates[0].row,
                        decisionId: candidates[0].decisionId });
    } else if (candidates.length > 1) {
      plan.ambiguous.push('queue row ' + row + ' ' + trainee + ' : ' + candidates.length +
        ' same-type legacy decisions match — left unlinked for human review');
    } else {
      plan.unmatched.push('queue row ' + row + ' ' + trainee + ' : ' + decision +
        ' — no unclaimed legacy decision matches (genuine phantom)');
    }
  });
  return plan;
}

/** READ-ONLY preview of the legacy linkage. */
function previewLinkDecisionsV20_1() {
  var deny8 = editorOnlyV20_8_('previewLinkDecisionsV20_1'); if (deny8) return deny8;
  var plan = legacyLinkPlanV20_1_();
  var L = ['LEGACY DECISION LINK PREVIEW — READ ONLY. Nothing was written.', ''];
  L.push('Will link : ' + plan.links.length);
  plan.links.slice(0, 45).forEach(function (x) {
    L.push('   queue row ' + x.queueRow + ' ' + x.trainee + ' → ' + x.decisionId +
           ' (sign-off row ' + x.signoffRow + ')');
  });
  L.push('Ambiguous : ' + plan.ambiguous.length);
  plan.ambiguous.forEach(function (x) { L.push('   ' + x); });
  L.push('Unmatched : ' + plan.unmatched.length);
  plan.unmatched.forEach(function (x) { L.push('   ' + x); });
  L.push('');
  L.push('Apply with applyLinkDecisionsV20_1("LINK LEGACY").');
  var msg = L.join('\n');
  Logger.log(msg);
  return msg;
}

/** APPLY: writes each REQUEST ID into its matched legacy sign-off row's
 *  empty REQUEST ID cell. Nothing else changes. */
function applyLinkDecisionsV20_1(confirmToken) {
  var deny8 = editorOnlyV20_8_('applyLinkDecisionsV20_1'); if (deny8) return deny8;
  if (confirmToken !== 'LINK LEGACY') {
    return 'Not run. Review previewLinkDecisionsV20_1(), then call applyLinkDecisionsV20_1("LINK LEGACY").';
  }
  return withScriptLockV20_1_('linkLegacyDecisions', 30000, function () {
    var plan = legacyLinkPlanV20_1_();
    var so = readTableV20_1_(TAB.SKILL_SIGNOFF, 4);
    if (!so.ok || so.col['REQUEST ID'] === undefined) return 'Sign-off REQUEST ID column missing.';
    var written = 0;
    plan.links.forEach(function (x) {
      var cell = so.sheet.getRange(x.signoffRow, so.col['REQUEST ID'] + 1);
      if (!String(cell.getValue() || '').trim()) { cell.setValue(x.requestId); written++; }
    });
    systemLog_('INFO', 'LEGACY DECISIONS LINKED',
      written + ' linked, ' + plan.ambiguous.length + ' ambiguous, ' + plan.unmatched.length + ' unmatched');
    return 'Linked ' + written + ' legacy decision(s). Ambiguous: ' + plan.ambiguous.length +
           '. Unmatched: ' + plan.unmatched.length + '. Run reconcileDecisionsV20() to confirm.';
  });
}

/* ---------------------------------------------------------------- *
 *  Solo-operator fast path : approve everything that is ready
 * ---------------------------------------------------------------- */

/** ONE-CLICK APPROVAL for the routine case. Takes every OPEN queue row
 *  that has NO decision picked yet, sets Approve sign-off with the
 *  standard rationale, and records each through the full validated path
 *  (request IDs, duplicate checks, immutable records, audit log — nothing
 *  is skipped). Rows needing a Return or Revoke keep the deliberate
 *  per-row flow on purpose: exceptions deserve friction; routine doesn't.
 *  Closed-trainee rows are left alone (they go through the stranded
 *  workflow). Shows a count and asks once before doing anything. */
function approveAllReadyV20_1() {
  var deny8 = editorOnlyV20_8_('approveAllReadyV20_1'); if (deny8) return deny8;
  // SPEC-v20.2.md #4 — bulk approval of permanent clinical records cannot
  // survive the rule this release exists to draw. It wrote "Evidence
  // thresholds met, FTO recommendation accepted" under a named decider,
  // in one keystroke, for every open request at once, without ever reading
  // the evidence it was asserting.
  var m = 'RETIRED in v20.2. Bulk sign-off is gone: a permanent record of ' +
          'clinical competency is not something to approve in a batch.\n\n' +
          'Use "Work my queue", which asks about one request at a time and ' +
          'requires a reason you actually chose. It is slower on purpose.';
  systemLog_('WARN', 'RETIRED FUNCTION CALLED', 'approveAllReadyV20_1');
  try { SpreadsheetApp.getUi().alert(m); } catch (e) {}
  Logger.log(m); return m;
}

function advanceTraineeNow() {
  if (!gateV20_2_('ADVANCE TRAINEE')) return;
  var ui = SpreadsheetApp.getUi();

  var r1 = ui.prompt('Advance a trainee (1 of 3)',
    'Exact trainee name as shown on 01 TRAINEE MASTER:', ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  var name = String(r1.getResponseText() || '').trim();
  if (!name) return;

  var resolved = resolveTraineeV20_1_(name);
  if (!resolved.ok || !resolved.record) {
    ui.alert('Could not resolve "' + name + '": ' + resolved.reason +
      (resolved.ambiguous && resolved.ambiguous.length
        ? '\nCandidates: ' + resolved.ambiguous.join(', ') : ''));
    return;
  }
  var rec = resolved.record;
  var i = PHASES_V20_1.indexOf(rec.phase);
  if (rec.closed) { ui.alert(rec.name + ' is closed/released. No advancement.'); return; }
  // Round 8b cleanup (F1): applyAdvancementV20_1 holds it (T8c); say so before asking anything more.
  var hold8 = masterStatusWriteHoldV20_8_(rec.name);
  if (hold8) { ui.alert(rec.name + ' : no advancement. ' + hold8.reason); return; }
  if (i < 0) { ui.alert('Current phase "' + rec.phase + '" is not a known phase. Fix the master row first.'); return; }
  if (i === PHASES_V20_1.length - 1) {
    ui.alert(rec.name + ' is already in ' + rec.phase + '.\n\nClearance beyond Phase 4 is a ' +
      'governance action — use SCEMS menu > Close / release a trainee when the program is complete.');
    return;
  }
  var nextPhase = PHASES_V20_1[i + 1];

  var r2 = ui.prompt('Advance a trainee (2 of 3)',
    'Effective date (example 8/13/2026).\nLeave BLANK for today:', ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  var effText = String(r2.getResponseText() || '').trim();
  var eff = effText ? parseDateSafeV20_1_(effText) : new Date();
  if (!eff) { ui.alert('Could not read that date. Nothing was changed. Try again like 8/13/2026.'); return; }

  // v20.8 (round 3 TR17): the rationale is typed; there is no canned one.
  var r3 = ui.prompt('Advance a trainee (3 of 3)',
    'Rationale for the record. Type it (required):',
    ui.ButtonSet.OK_CANCEL);
  if (r3.getSelectedButton() !== ui.Button.OK) return;
  var rationale = String(r3.getResponseText() || '').trim();
  if (!rationale) { ui.alert('Type the rationale. Nothing was written.'); return; }

  // v20.8 (Phase 3b TR2): no default decider; refuse when Google names no one.
  var decider = sessionEmailV20_1_();
  if (!decider) { ui.alert(noSessionIdentityMessageV20_8_('advancement')); return; }
  var confirmMsg = rec.name + '\n\n' + rec.phase + '  ->  ' + nextPhase +
    '\nEffective : ' + dateKeyV20_1_(eff) +
    '\nDecided by : ' + decider +
    '\nRationale : ' + rationale +
    '\n\nMaster row, phase-start date, assignment history, audit log and ' +
    'notification all update together. Proceed?';
  if (ui.alert('Confirm advancement', confirmMsg, ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) {
    return;
  }

  try {
    var out = applyAdvancementV20_1(rec.name, decider, eff, rationale);
    ui.alert(out);
  } catch (e) {
    ui.alert('NOT APPLIED.\n\n' + String(e && e.message ? e.message : e));
  }
}

function workMyQueueV20_1() {
  if (!gateV20_2_('WORK QUEUE')) return;
  var ui = SpreadsheetApp.getUi();
  // every item needs a stable ID to re-find its row; round 6b TR46: a busy lock writes nothing and says so
  try { ensureQueueRequestIdsLockedV20_8_(); } catch (eI) {
    if (!/Could not obtain the script lock/.test(String(eI))) throw eI;
    ui.alert(QUEUE_SAVING_ELSEWHERE_V20_8);
    return QUEUE_SAVING_ELSEWHERE_V20_8;
  }
  var t = queueTableV20_1_();
  if (!t.ok) { ui.alert('Queue tab not found.'); return; }

  // v20.8 round 8b (G2): closed = every master row of the name inactive; a re-enrolled trainee is not closed.
  var closed = closedTraineeNormsV20_8_(), onMaster = Object.create(null);
  masterTraineeRowsV20_1_().forEach(function (m) { onMaster[m.norm] = true; });

  // Round 8b cleanup (F1): a name with a PROGRAM STATUS in doubt is not
  // offered; it is listed with the reason (recordDecisionForRowV20_1_ holds it too).
  var holdOf = writeHoldLookupV20_8_(), held = [];
  var items = [], drafts = [];
  t.rows.forEach(function (r, i) {
    var trainee = cleanNameV20_1_(r[t.col['TRAINEE']]);
    if (!trainee) return;
    if (String(r[t.col['RECORD STATUS']] || '').trim() !== 'OPEN') return;
    var tn = normalizeNameV20_1_(trainee);
    if (closed[tn] || !onMaster[tn]) return; // stranded workflow owns these
    var row = t.firstDataRow + i;
    var skill = String(r[t.col['SKILL']] || '').slice(0, 40);
    var hold8 = holdOf(trainee);
    if (hold8) {
      held.push(trainee + ' — ' + skill + ' (row ' + row + '): ' + hold8.reason);
      return;
    }
    if (String(r[t.col['DECISION']] || '').trim()) {
      drafts.push(trainee + ' — ' + skill + ' (row ' + row + ' already has a draft decision; ' +
        'finish it on the tab with the RECORD checkbox, or clear it)');
      return;
    }
    items.push({ row: row, trainee: trainee, skill: skill,
                 skillId: String(r[t.col['SKILL ID']] || '').trim(),
                 requestId: t.col['REQUEST ID'] !== undefined
                   ? String(r[t.col['REQUEST ID']] || '').trim() : '' });
  });

  var heldNote = held.length
    ? '\n\nHeld, not offered (PROGRAM STATUS IN DOUBT):\n' + held.join('\n') : '';
  if (!items.length) {
    ui.alert((held.length ? 'Nothing can be offered now.' : 'Queue is clear. Nothing needs you.') +
      (drafts.length ? '\n\nDraft(s) in progress:\n' + drafts.join('\n') : '') + heldNote);
    return;
  }

  // v20.8 (Phase 3b TR2): no default decider; refuse when Google names no one.
  var decider = sessionEmailV20_1_();
  if (!decider) { ui.alert(noSessionIdentityMessageV20_8_('decision')); return; }
  // v20.8 (round 5 TR32): results holds every line that is not "Recorded ...";
  // doneLines the "Recorded ..." lines (queueSessionLinesV20_8_ lists them after).
  var approved = 0, returned = 0, skippedN = 0, notRecorded = 0, failed = 0, results = [], doneLines = [], stopped = false;

  for (var k = 0; k < items.length; k++) {
    var it = items[k];
    var choice = '';
    for (var tries = 0; tries < 3; tries++) {
      var resp = ui.prompt(
        'Work my queue  (' + (k + 1) + ' of ' + items.length + ')',
        it.trainee + ' — ' + it.skill +
        '\n\nType one letter, then OK:' +
        '\n  A = Approve sign-off' +
        '\n  R = Return for more evidence' +
        '\n  S = Skip for now' +
        '\n\n(Cancel stops here; everything already answered stays recorded.)',
        ui.ButtonSet.OK_CANCEL);
      if (resp.getSelectedButton() !== ui.Button.OK) { stopped = true; break; }
      choice = String(resp.getResponseText() || '').trim().toUpperCase().charAt(0);
      if (choice === 'A' || choice === 'R' || choice === 'S') break;
      choice = '';
    }
    if (stopped) break;
    if (!choice || choice === 'S') { skippedN++; continue; }

    var rationale;
    if (choice === 'A') {
      rationale = approvalRationalePromptV20_2_(ui, it.trainee + ' \u2014 ' + it.skill,
        it.trainee, it.skillId);
      if (!rationale) { skippedN++; continue; }
    } else {
      // v20.8 (round 3 TR17): the reason is typed; a blank answer skips the
      // item and writes nothing (there is no canned reason).
      var r2 = ui.prompt('Return : ' + it.trainee,
        'What should the FTO add? (this becomes the official reason on the record)\n' +
        'Type the reason (required). A blank answer skips this item and writes nothing.',
        ui.ButtonSet.OK_CANCEL);
      if (r2.getSelectedButton() !== ui.Button.OK) { skippedN++; continue; }
      rationale = String(r2.getResponseText() || '').trim();
      if (!rationale) {
        skippedN++;
        results.push(it.trainee + ' \u2014 ' + it.skill + ' SKIPPED: no reason was typed. Nothing was written.');
        continue;
      }
      // v20.8.1 (Phase 3c T4): the reason standard, before any draft is written.
      // Fix round 9b-2 (RV9B-2): the tracker's tags not counted, as at the single writer.
      var rp8 = trackerReasonProblemV20_8_(rationale);
      if (rp8) {
        skippedN++;
        results.push(it.trainee + ' \u2014 ' + it.skill + ' SKIPPED: ' + rp8 + '. Nothing was written.');
        continue;
      }
    }

    // Recording rebuilds the matrix, which re-sorts the queue, so the row
    // captured before this loop may now belong to a different request.
    var liveRow = it.requestId ? queueRowByRequestIdV20_1_(it.requestId) : 0;
    if (!liveRow) {
      skippedN++;
      results.push(it.trainee + ' — ' + it.skill + ' SKIPPED: request ' +
        (it.requestId || '(no REQUEST ID)') + ' could not be located on the queue.');
      continue;
    }
    try {
      // v20.8 (round 4 TR24): only a request still OPEN with no decision is
      // written; one decided meanwhile by someone else is skipped, untouched.
      // v20.8 (round 5 TR27): liveRow above was read before the lock, and any
      // writer holding the lock may re-sort the queue before this session
      // gets it. So the draft write and the single writer each find the row
      // again by REQUEST ID under the lock, and check it is still this trainee
      // and skill; liveRow is never written to.
      var want = { requestId: it.requestId, trainee: it.trainee, skillId: it.skillId, skill: it.skill,
                   decision: choice === 'A' ? 'Approve sign-off' : 'Return for more evidence',
                   // round 6 TR34: the single writer records only this session's own draft
                   decidedBy: decider, rationale: sanitizeCellV20_1_(String(rationale || '')) };
      var drafted = false;
      var elsewhere = writeQueueDecisionIfOpenV20_8_(want, want.decision, decider, new Date(), rationale);
      if (elsewhere) {
        skippedN++;
        results.push(it.trainee + ' \u2014 ' + it.skill + ' SKIPPED: ' + elsewhere);
        continue;
      }
      drafted = true;
      var recorded = String(recordDecisionForRowV20_1_(liveRow, want));
      // Counted only when the single writer recorded it.
      if (/^Recorded /.test(recorded)) { doneLines.push(recorded); if (choice === 'A') approved++; else returned++; }
      else { results.push(recorded); notRecorded++; }
    } catch (e) {
      failed++;                                                     // v20.8 (round 5 TR32)
      results.push(queueItemFailedLineV20_8_(it.trainee + ' — ' + it.skill, e, drafted));
    }
  }

  var homeNote = '';
  if (approved + returned > 0) {
    try { refreshHomeNowV20_1_(); homeNote = '\nHOME page updated.'; } catch (eH) {}
  }

  var summary = 'DONE.\n\nApproved : ' + approved + '\nReturned : ' + returned +
    '\nSkipped : ' + skippedN + (notRecorded ? '\nNot recorded : ' + notRecorded + ' (the reason is below)' : '') +
    (failed ? '\nFailed : ' + failed + ' (the reason is below)' : '') + homeNote +
    (drafts.length ? '\n\nDraft(s) left for the tab:\n' + drafts.join('\n') : '') + heldNote +
    (results.length + doneLines.length ? '\n\n' + queueSessionLinesV20_8_(results, doneLines, 900) : '');
  systemLog_('INFO', 'GUIDED QUEUE SESSION',
    approved + ' approved, ' + returned + ' returned, ' + skippedN + ' skipped' +
    (notRecorded ? ', ' + notRecorded + ' not recorded' : '') + (failed ? ', ' + failed + ' failed' : '') + ' via workMyQueueV20_1');
  ui.alert(summary);
}

/** Rebuild the HOME action panel + counter tiles right now. */
function refreshHomeNowV20_1() {
  var deny8 = editorOnlyV20_8_('refreshHomeNowV20_1'); if (deny8) return deny8;
  return refreshHomeNowV20_1_();
}

/** v20.8 (TRK-SEC): the work itself. refreshHomeNowV20_1() above is the editor/menu
 *  entry (editor-only); code, including the daily job, calls this one. */
function refreshHomeNowV20_1_() {
  var out = [];
  try { out.push(String(refreshActionPanelV19_())); }
  catch (e1) { out.push('Action panel refresh failed: ' + e1); }
  try { out.push(String(homeCountersV20_1_())); }
  catch (e2) { out.push('Counter tiles refresh failed: ' + e2); }
  // v20.8 (A-R10): the status line says where alerts are going (read only).
  try { out.push('HOME status line: ' + homeStatusLineV20_8_()); }
  catch (e4) { out.push('HOME status line not written: ' + e4); }
  try {
    if (PropertiesService.getScriptProperties().getProperty('QUEUE_LIVE_VIEW') === '1') {
      queueLiveFilterApplyV20_1_();
      out.push('Queue live view re-applied.');
    }
  } catch (e3) {}
  var msg = out.join('\n');
  Logger.log(msg);
  return msg;
}

/** Approve everything waiting for the trainee selected on tab 23. */
function approveTraineeOnViewV20_1() {
  if (!gateV20_2_('WORK QUEUE')) return;
  var ui = SpreadsheetApp.getUi();
  var view = ss().getSheetByName(TAB.TRAINEE_SKILLS);
  if (!view) { ui.alert('Tab 23 not found.'); return; }
  var picked = String(view.getRange('C4').getValue() || '').trim();
  if (!picked) {
    ui.alert('Pick a trainee in the dropdown at the top of tab 23 first, then run this again.');
    return;
  }
  var resolved = resolveTraineeV20_1_(picked);
  if (!resolved.ok || !resolved.record) {
    ui.alert('Could not resolve "' + picked + '": ' + resolved.reason);
    return;
  }
  var rec = resolved.record;
  if (rec.closed) { ui.alert(rec.name + ' is closed/released. Nothing to decide.'); return; }
  // Round 8b cleanup (F1): the write guard, before anything is offered.
  var hold8 = masterStatusWriteHoldV20_8_(rec.name);
  if (hold8) { ui.alert(rec.name + ' : nothing offered. ' + hold8.reason); return; }

  // every item needs a stable ID to re-find its row; round 6b TR46: a busy lock writes nothing and says so
  try { ensureQueueRequestIdsLockedV20_8_(); } catch (eI) {
    if (!/Could not obtain the script lock/.test(String(eI))) throw eI;
    ui.alert(QUEUE_SAVING_ELSEWHERE_V20_8);
    return QUEUE_SAVING_ELSEWHERE_V20_8;
  }
  var t = queueTableV20_1_();
  if (!t.ok) { ui.alert('Queue tab not found.'); return; }
  var items = [], drafts = [];
  t.rows.forEach(function (r, i) {
    if (normalizeNameV20_1_(cleanNameV20_1_(r[t.col['TRAINEE']])) !== normalizeNameV20_1_(rec.name)) return;
    if (String(r[t.col['RECORD STATUS']] || '').trim() !== 'OPEN') return;
    var row = t.firstDataRow + i;
    var skill = String(r[t.col['SKILL']] || '').slice(0, 40);
    if (String(r[t.col['DECISION']] || '').trim()) {
      drafts.push(skill + ' (row ' + row + ' has a draft decision — finish it on tab 20)');
      return;
    }
    items.push({ row: row, skill: skill, trainee: rec.name,
                 skillId: String(r[t.col['SKILL ID']] || '').trim(),
                 requestId: t.col['REQUEST ID'] !== undefined
                   ? String(r[t.col['REQUEST ID']] || '').trim() : '' });
  });

  if (!items.length) {
    ui.alert('Nothing is waiting for ' + rec.name + '.\n\nEvery skill is either not at its evidence ' +
      'threshold yet, or already decided.' +
      (drafts.length ? '\n\nDraft(s) in progress:\n' + drafts.join('\n') : ''));
    return;
  }

  // v20.8 (Phase 3b TR2): no default decider; refuse when Google names no one.
  var decider = sessionEmailV20_1_();
  if (!decider) { ui.alert(noSessionIdentityMessageV20_8_('decision')); return; }
  // v20.8 (round 5 TR32): results holds every line that is not "Recorded ...";
  // doneLines the "Recorded ..." lines (queueSessionLinesV20_8_ lists them after).
  var approved = 0, returned = 0, skippedN = 0, notRecorded = 0, failed = 0, results = [], doneLines = [], stopped = false;

  for (var k = 0; k < items.length; k++) {
    var it = items[k];
    var choice = '';
    for (var tries = 0; tries < 3; tries++) {
      var resp = ui.prompt(
        rec.name + '  (' + (k + 1) + ' of ' + items.length + ')',
        it.skill +
        '\n\nType one letter, then OK:' +
        '\n  A = Approve sign-off' +
        '\n  R = Return for more evidence' +
        '\n  S = Skip for now' +
        '\n\n(Cancel stops here; everything already answered stays recorded.)',
        ui.ButtonSet.OK_CANCEL);
      if (resp.getSelectedButton() !== ui.Button.OK) { stopped = true; break; }
      choice = String(resp.getResponseText() || '').trim().toUpperCase().charAt(0);
      if (choice === 'A' || choice === 'R' || choice === 'S') break;
      choice = '';
    }
    if (stopped) break;
    if (!choice || choice === 'S') { skippedN++; continue; }

    var rationale;
    if (choice === 'A') {
      rationale = approvalRationalePromptV20_2_(ui, it.trainee + ' \u2014 ' + it.skill,
        it.trainee, it.skillId);
      if (!rationale) { skippedN++; continue; }
    } else {
      // v20.8 (round 3 TR17): the reason is typed; a blank answer skips the
      // item and writes nothing (there is no canned reason).
      var r2 = ui.prompt('Return : ' + it.skill,
        'What should the FTO add? (this becomes the official reason on the record)\n' +
        'Type the reason (required). A blank answer skips this item and writes nothing.',
        ui.ButtonSet.OK_CANCEL);
      if (r2.getSelectedButton() !== ui.Button.OK) { skippedN++; continue; }
      rationale = String(r2.getResponseText() || '').trim();
      if (!rationale) {
        skippedN++;
        results.push(it.skill + ' SKIPPED: no reason was typed. Nothing was written.');
        continue;
      }
      // v20.8.1 (Phase 3c T4): the reason standard, before any draft is written.
      // Fix round 9b-2 (RV9B-2): the tracker's tags not counted, as at the single writer.
      var rp9 = trackerReasonProblemV20_8_(rationale);
      if (rp9) {
        skippedN++;
        results.push(it.skill + ' SKIPPED: ' + rp9 + '. Nothing was written.');
        continue;
      }
    }

    // Recording rebuilds the matrix, which re-sorts the queue, so the row
    // captured before this loop may now belong to a different request.
    var liveRow = it.requestId ? queueRowByRequestIdV20_1_(it.requestId) : 0;
    if (!liveRow) {
      skippedN++;
      results.push(it.skill + ' SKIPPED: request ' +
        (it.requestId || '(no REQUEST ID)') + ' could not be located on the queue.');
      continue;
    }
    try {
      // v20.8 (round 4 TR24, round 5 TR27): as in workMyQueueV20_1; the row is
      // found again by REQUEST ID under the lock, never written by liveRow.
      var want = { requestId: it.requestId, trainee: it.trainee, skillId: it.skillId, skill: it.skill,
                   decision: choice === 'A' ? 'Approve sign-off' : 'Return for more evidence',
                   // round 6 TR34: the single writer records only this session's own draft
                   decidedBy: decider, rationale: sanitizeCellV20_1_(String(rationale || '')) };
      var drafted = false;
      var elsewhere = writeQueueDecisionIfOpenV20_8_(want, want.decision, decider, new Date(), rationale);
      if (elsewhere) {
        skippedN++;
        results.push(it.skill + ' SKIPPED: ' + elsewhere);
        continue;
      }
      drafted = true;
      var recorded = String(recordDecisionForRowV20_1_(liveRow, want));
      if (/^Recorded /.test(recorded)) { doneLines.push(recorded); if (choice === 'A') approved++; else returned++; }
      else { results.push(recorded); notRecorded++; }
    } catch (e) {
      failed++;                                                     // v20.8 (round 5 TR32)
      results.push(queueItemFailedLineV20_8_(it.skill, e, drafted));
    }
  }

  var homeNote = '';
  if (approved + returned > 0) {
    try { refreshHomeNowV20_1_(); homeNote = '\nTab 20 live view and HOME updated.'; } catch (eH) {}
  }
  try {
    refreshTraineeSkillsViewV19_(picked, String(view.getRange('E4').getValue() || ''));
    if (approved + returned > 0) homeNote += '\nTab 23 repainted.';
  } catch (eV) {}

  var summary = rec.name + ' — DONE.\n\nApproved : ' + approved + '\nReturned : ' + returned +
    '\nSkipped : ' + skippedN + (notRecorded ? '\nNot recorded : ' + notRecorded + ' (the reason is below)' : '') +
    (failed ? '\nFailed : ' + failed + ' (the reason is below)' : '') + homeNote +
    (drafts.length ? '\n\nDraft(s) left on tab 20:\n' + drafts.join('\n') : '') +
    (results.length + doneLines.length ? '\n\n' + queueSessionLinesV20_8_(results, doneLines, 800) : '');
  systemLog_('INFO', 'TRAINEE VIEW APPROVAL SESSION',
    rec.name + ' : ' + approved + ' approved, ' + returned + ' returned, ' + skippedN + ' skipped' +
    (notRecorded ? ', ' + notRecorded + ' not recorded' : '') + (failed ? ', ' + failed + ' failed' : ''));
  ui.alert(summary);
}
