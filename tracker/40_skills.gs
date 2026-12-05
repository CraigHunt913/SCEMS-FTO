/**
 * SCEMS Field Training Tracker — 40_skills
 *
 * The skill catalogue, the evidence, the matrix, and what readiness means.
 *
 *
 * What the blocks these came from used to say, kept because for several
 * of them it is the only record of why they exist:
 *
 *   Skill-evidence ingestion: server-side validation, the batched
 *   idempotent evidence writer, and the grid-form submit handler.
 *   INTEGRITY RULES ENFORCED HERE
 *   - Idempotency: form ID + response ID. A retried trigger writes ZERO
 *   additional events.
 *   - Every event carries source form ID and title, source response ID,
 *   and writer version (columns added by migration; the writer refuses
 *   to write when they are missing rather than writing partial rows).
 *   - Validation runs BEFORE any ACCEPTED value exists. Rejected
 *   submissions retain their full payload with VALIDATION RESULT
 *   'REJECTED : reason' — quarantined data, never a skeleton row.
 *   - All events for one response are written in ONE batch, and derived
 *   views rebuild ONCE per response.
 *   - No fuzzy repetition matching: a repetitions line that does not match
 *   exactly one tapped skill counts as one and is reported.
 *   SCEMS v20.1.0h ADD-ON : Record a skill I witnessed
 *   Tab 20 was only ever fed by the form pipeline, so there was no
 *   legal way for the director to put a directly-observed skill on
 *   the record. This adds that door — through the FULL validated
 *   path, not around it.
 */

/* ---- ported from zz (effective winner) ---- */
/** Four numbers instead of a paragraph. */
function compactEvidenceV19_(trainee, skillId) {
  var m = ss().getSheetByName(TAB.SKILLS);
  if (!m || m.getLastRow() < 5) return '';
  var data = m.getRange(5, 1, m.getLastRow() - 4, 20).getValues();
  var want = normalizeNameV20_1_(trainee);     // v20.8 (A-R09): the same key on both sides
  if (!want) return '';                        // G5: a blank name matches no row
  for (var i = 0; i < data.length; i++) {
    if (normalizeNameV20_1_(data[i][0]) !== want) continue;
    if (String(data[i][9]).trim() !== String(skillId).trim()) continue;
    return (Number(data[i][10]) || 0) + '  /  ' + (Number(data[i][11]) || 0) +
           '  /  ' + (Number(data[i][12]) || 0) + '  /  ' + (Number(data[i][13]) || 0);
  }
  return '';
}

/* ---- ported from master (effective winner) ---- */
/** (internal) PERSON ID per evidence data row, by header, or [] when the log
 *  has no PERSON ID column. Index i is data row i (sheet row 5 + i). */
function evidenceTraineePersonIdsV20_8_(evidence, count) {
  if (!count) return [];
  try {
    var hdr = evidence.getRange(4, 1, 1, Math.max(evidence.getLastColumn(), 1)).getValues()[0];
    var c = -1;
    hdr.forEach(function (h, i) { if (String(h || '').trim().toUpperCase() === 'PERSON ID') c = i; });
    if (c < 0) return [];
    return evidence.getRange(5, c + 1, count, 1).getValues().map(function (r) { return String(r[0] || '').trim(); });
  } catch (e) { return []; }
}

/** Phase 3b T-N9. Who owns each 19 SKILL EVIDENCE LOG data row: the key the
 *  skill matrix counts it under. v20.8 (A-R09): a row that carries a PERSON
 *  ID of a TRAINEE row on 90 PERSON REGISTRY belongs to that person's
 *  registry name; every other row belongs to its TRAINEE cell, trimmed,
 *  inner spaces collapsed and case-folded, so "Syn  Trainee" and
 *  "syn trainee" are one person. Returns one normalised key per row of
 *  `evRows` (data row i is sheet row 5 + i), '' for a row that is no one's.
 *  computeSkillMatrixV20_8_ and the 23 TRAINEE SKILLS views
 *  (traineeEventsV19_) both use it, so a row appears in exactly the views
 *  of the person whose matrix counts it. `traineeCol` is the TRAINEE
 *  column in `evRows` (default 3). */
function evidenceRowOwnersV20_8_(evidence, evRows, traineeCol) {
  var tc = traineeCol === undefined || traineeCol < 0 ? 3 : traineeCol;
  var evPersonIds = evidenceTraineePersonIdsV20_8_(evidence, evRows.length);
  // Phase 3b T-N5 (as R5): no prototype, so a PERSON ID such as
  // '__proto__' or 'constructor' is an ordinary key.
  var normByPid = Object.create(null);
  try {
    var reg = loadRegistryV20_1_();
    if (reg.ok) reg.rows.forEach(function (p) {
      if (p.type === 'TRAINEE' && p.norm) normByPid[p.personId] = normalizeNameV20_1_(p.norm);
    });
  } catch (eReg) {}
  return evRows.map(function (r, i) {
    var pid = evPersonIds[i] || '';
    return (pid && normByPid[pid]) || normalizeNameV20_1_(r[tc]);
  });
}

/** v20.8 round 8 (check 6). The rows rebuildSkillMatrixV19_ would write, in
 *  sheet order, computed from 01 TRAINEE MASTER, 15 SKILL CATALOG (ACTIVE),
 *  ACCEPTED rows on 19 SKILL EVIDENCE LOG and 21 SKILL SIGN-OFF LOG. READ-ONLY:
 *  the rebuild and previewSkillMatrixRebuildV20_8 share it, so the preview
 *  reports exactly what the rebuild would write. */
function computeSkillMatrixV20_8_() {
  var S = ss();
  var matrix = S.getSheetByName(TAB.SKILLS);
  var evidence = S.getSheetByName(TAB.SKILL_EVIDENCE);
  var signoff = S.getSheetByName(TAB.SKILL_SIGNOFF);
  if (!matrix || !evidence || !signoff) throw new Error('Skills v19 sheets are incomplete. Run installSkillsV19().');
  var trainees = masterTraineeMapV19_();
  var catalog = catalogObjectsV19_(true).filter(function (c) { return c.active; });
  var evRows = evidence.getLastRow() >= 5
    ? evidence.getRange(5, 1, evidence.getLastRow() - 4, 20).getValues() : [];
  var soRows = signoff.getLastRow() >= 5
    ? signoff.getRange(5, 1, signoff.getLastRow() - 4, 12).getValues() : [];
  // Phase 3b T-N5 (as R5): no prototype, so a name or PERSON ID such as
  // '__proto__' or 'constructor' is an ordinary key.
  var eventsByKey = Object.create(null), decisionsByKey = Object.create(null);
  // v20.8 (A-R09): join on a key, not on the raw cell (evidenceRowOwnersV20_8_:
  // the PERSON ID's registry name, else the normalised TRAINEE cell).
  var owners = evidenceRowOwnersV20_8_(evidence, evRows, 3);
  evRows.forEach(function (r, i) {
    var who = owners[i];
    if (!who) return;                     // G5: evidence with no trainee name is no one's
    var key = who + '||' + String(r[7]).trim();
    (eventsByKey[key] = eventsByKey[key] || []).push(r);
  });
  soRows.forEach(function (r) {
    if (!normalizeNameV20_1_(r[2])) return;   // G5: a sign-off with no trainee name is no one's
    var key = normalizeNameV20_1_(r[2]) + '||' + String(r[3]).trim();
    (decisionsByKey[key] = decisionsByKey[key] || []).push(r);
  });
  var output = [];
  Object.keys(trainees).sort().forEach(function (name) {
    var person = trainees[name];
    catalog.filter(function (c) { return skillApplicableV19_(c, person.level); })
      .sort(function (a, b) { return (a.domain + '|' + a.skill).localeCompare(b.domain + '|' + b.skill); })
      .forEach(function (c) {
        var key = normalizeNameV20_1_(name) + '||' + String(c.id).trim();
        var allEvents = eventsByKey[key] || [];
        var accepted = allEvents.filter(function (r) { return String(r[18]) === 'ACCEPTED'; });
        var legacy = allEvents.filter(function (r) { return String(r[18]).indexOf('LEGACY IMPORT') === 0; });
        var progressEvents = accepted.filter(function (r) { return String(r[12]) === 'Successful'; });
        var successful = progressEvents.filter(function (r) {
          return String(r[11]) === 'P' || String(r[11]) === 'I';
        });
        var independent = successful.filter(function (r) { return String(r[11]) === 'I'; });
        var stage = '';
        progressEvents.forEach(function (r) {
          if (stageRankV19_(r[11]) > stageRankV19_(stage)) stage = String(r[11]);
        });
        if (!stage && legacy.length) {
          legacy.forEach(function (r) {
            if (stageRankV19_(r[11]) > stageRankV19_(stage)) stage = String(r[11]);
          });
        }
        var lastEvidence = latestByTimestampV19_(accepted.length ? accepted : legacy, 2) ||
          latestByTimestampV19_(accepted.length ? accepted : legacy, 1);
        var lastAnyAccepted = latestByTimestampV19_(accepted, 1);
        var latestOutcome = lastAnyAccepted ? String(lastAnyAccepted[12] || '') : (lastEvidence ? String(lastEvidence[12] || '') : '');
        var decisions = decisionsByKey[key] || [];
        var latestDecision = latestByTimestampV19_(decisions, 1);
        var decision = latestDecision ? String(latestDecision[5] || '') : '';
        var expiration = latestDecision ? latestDecision[8] : '';
        var expired = decision === 'Approve sign-off' && expiration instanceof Date &&
          expiration.getTime() < new Date().setHours(0, 0, 0, 0);
        var decisionMs = latestDecision ? dateMsV19_(latestDecision[1]) : 0;
        var lastAcceptedMs = lastAnyAccepted ? Math.max(dateMsV19_(lastAnyAccepted[1]), dateMsV19_(lastAnyAccepted[2])) : 0;
        var expirationMs = expiration instanceof Date ? expiration.getTime() : 0;
        var revalidationEvidence = expired && lastAcceptedMs > expirationMs;
        var signed = decision === 'Approve sign-off' && !expired;
        var latestUnsafe = latestOutcome === 'Unsuccessful / unsafe';
        var unsafeAfterDecision = accepted.some(function (r) {
          if (String(r[12]) !== 'Unsuccessful / unsafe') return false;
          return Math.max(dateMsV19_(r[1]), dateMsV19_(r[2])) > decisionMs;
        });
        var state = {
          approved: c.status === 'APPROVED',
          legacySignoff: signed && latestDecision &&
            String(latestDecision[6] || '').indexOf('Legacy record') === 0,
          signed: signed,
          expired: expired && !revalidationEvidence,
          latestUnsafe: latestUnsafe,
          latestUnsafeAfterSignoff: signed && unsafeAfterDecision,
          returnedWithoutNewEvidence:
            (decision === 'Return for more evidence' || decision === 'Revoke sign-off') &&
            lastAcceptedMs <= decisionMs,
          legacyOnly: !accepted.length && legacy.length > 0,
          successful: successful.length,
          independent: independent.length,
          distinctDates: uniqueCountV19_(successful.map(function (r) { return dateKeyV19_(r[2]); })),
          distinctFtos: uniqueCountV19_(successful.map(function (r) { return r[6]; })),
          minSuccess: c.minSuccess,
          minIndependent: c.minIndependent,
          minDates: c.minDates,
          minFtos: c.minFtos,
          stage: stage
        };
        var readiness = skillReadinessV19_(state);
        var signoffStatus = expired ? 'EXPIRED' : (signed ? 'SIGNED OFF' : '');
        var note = 'Requires ' + c.minSuccess + ' successful / ' + c.minIndependent +
          ' independent / ' + c.minDates + ' date(s) / ' + c.minFtos + ' FTO(s).';
        if (latestDecision && latestDecision[9]) note += ' Latest decision: ' + latestDecision[9];
        output.push([
          // v20.8 (A-R09): the master cell as written (the engine's COUNTIFS
          // matches it); every join above uses the normalised key.
          person.raw || name, c.skill, stage, lastEvidence ? lastEvidence[2] : '',
          lastEvidence ? lastEvidence[6] : '', person.level, readiness, signoffStatus,
          c.domain, c.id, successful.length, independent.length,
          state.distinctDates, state.distinctFtos, latestOutcome,
          lastAnyAccepted ? lastAnyAccepted[10] : (lastEvidence ? lastEvidence[10] : ''),
          signed && latestDecision ? latestDecision[6] : '',
          signed && latestDecision ? latestDecision[7] : '',
          expiration || '', note
        ]);
      });
  });
  return { output: output, trainees: trainees, catalog: catalog };
}

function rebuildSkillMatrixV19_() {
  var S = ss();
  var matrix = S.getSheetByName(TAB.SKILLS);
  var evidence = S.getSheetByName(TAB.SKILL_EVIDENCE);
  var signoff = S.getSheetByName(TAB.SKILL_SIGNOFF);
  if (!matrix || !evidence || !signoff) throw new Error('Skills v19 sheets are incomplete. Run installSkillsV19().');
  ensureSheetCapacityV19_(matrix, 3000, 23);
  var selected = String(matrix.getRange('W2').getValue() || '');
  var computed = computeSkillMatrixV20_8_();
  var output = computed.output, trainees = computed.trainees, catalog = computed.catalog;
  // v20.2 — never clear the matrix down to nothing.
  //
  // This clears up to 3,000 rows and then writes `output` only when it has
  // rows. An empty roster, a catalog with no ACTIVE skills, or a level
  // lookup that came back blank therefore wiped the matrix, and everything
  // downstream reads an empty matrix as fact: refreshSkillValidationQueueV19_
  // cancelled the whole open queue as "criteria changed", and the v20.2
  // evidence gate refuses every approval as "not on the matrix".
  //
  // Computing nothing while the sheet holds something is not a valid
  // rebuild — it is a failed read. Say so and leave the previous matrix
  // standing.
  if (!output.length) {
    var hadRows = matrix.getLastRow() >= 5;
    var why = 'Matrix rebuild produced 0 rows. Trainees on the master: ' +
      Object.keys(trainees).length + '. Active catalog skills: ' + catalog.length + '. ' +
      (hadRows ? 'The existing matrix was LEFT IN PLACE rather than cleared.'
               : 'The matrix was already empty; nothing changed.');
    systemLog_('ERROR', 'MATRIX REBUILD PRODUCED NOTHING', why);
    if (hadRows) {
      try { sendMail_(CONFIG.TCO_EMAIL, 'SCEMS : matrix rebuild produced nothing', why +
        '\n\nCheck 01 TRAINEE MASTER for trainees and 15 SKILL CATALOG for rows marked ' +
        'ACTIVE. Nothing was cancelled and no records were touched.'); } catch (e) {}
      return;
    }
  }

  ensureSheetCapacityV19_(matrix, Math.max(3000, output.length + 4), 23);
  matrix.getDataRange().getMergedRanges().forEach(function (r) { r.breakApart(); });
  matrix.getRange(5, 1, matrix.getMaxRows() - 4, 20).clearContent();
  matrix.getRange(4, 1, 1, 20).setValues([SKILL_MATRIX_HEADERS_V19]);
  if (output.length) matrix.getRange(5, 1, output.length, 20).setValues(output);
  matrix.getRange('W2').setValue(selected);
  rewriteEngineSkillMetricV19_();
  refreshSkillValidationQueueV19_();
  applySkillsLayoutV19_();
  if (selected) applySkillMatrixFilterV19_(selected);
}

/* ---------------------------------------------------------------- *
 *  v20.8 round 8 (check 6) : what a matrix rebuild would change
 *
 *  05 SKILLS PROGRESS is a derived view. It is rebuilt only when an accepted
 *  skills submission arrives (onSkillsGridSubmitV20), a sign-off decision is
 *  recorded, a name is typed into 01 TRAINEE MASTER column A (onSheetEdit ->
 *  syncNewTraineeV19_), or someone runs the rebuild from the menu. A trainee
 *  added any other way (a script, the portal, a paste that the 20-second
 *  roster-sync throttle skipped) gets no rows until one of those happens, and
 *  a row written by any other writer stays wrong until then. Nothing said so.
 *
 *  skillMatrixDiffV20_8_ compares the matrix with what the rebuild would
 *  write; previewSkillMatrixRebuildV20_8 reports it; dailyChecks logs when
 *  they differ. None of these three rebuilds anything.
 *
 *  v20.8 (Phase 3b TR5): the rebuild itself is routine, existing behaviour.
 *  Every accepted skills submission, every recorded sign-off decision (the
 *  RECORD tick, the guided queue, tab 23, a witnessed skill), every new name
 *  on 01 TRAINEE MASTER column A and every trainee closure rebuilds the whole
 *  matrix, and the queue refresh that follows re-sorts 20 SKILL VALIDATION
 *  QUEUE (sortQueueByTraineeV20_, skipped while an OPEN row holds a draft).
 *  That needs no approval and nothing here changes it. The governed step,
 *  with the owner's approval and a backup first, is only a MANUAL run of
 *  rebuildSkillMatrix() on production outside those events, and the queue
 *  padding cleanup (reconciliationPreviewV20_8 item 6).
 * ---------------------------------------------------------------- */

/** Readiness values that hold a skill for a person's review or decision. */
var SKILL_HOLD_STATES_V20_8 = ['SIGNED OFF - REVIEW REQUIRED', 'LEGACY SIGN-OFF REVIEW REQUIRED',
  'REVALIDATION REQUIRED', 'MORE EVIDENCE REQUIRED', 'NEEDS REVIEW', 'LEGACY REVIEW REQUIRED',
  'CATALOG APPROVAL REQUIRED'];
/** Readiness values the validation queue opens a row for (refreshSkillValidationQueueV19_). */
var SKILL_QUEUE_STATES_V20_8 = ['READY FOR VALIDATION', 'SIGNED OFF - REVIEW REQUIRED', 'LEGACY SIGN-OFF REVIEW REQUIRED'];

/** READ-ONLY. Compares 05 SKILLS PROGRESS with computeSkillMatrixV20_8_().
 *  Rows are matched by normalised trainee + SKILL ID. Returns counts, and
 *  for holds and sign-offs that would not survive, tab row + SKILL ID only. */
function skillMatrixDiffV20_8_() {
  var matrix = ss().getSheetByName(TAB.SKILLS);
  var comp = computeSkillMatrixV20_8_();          // throws when the skills sheets are missing
  var now = matrix.getLastRow() >= 5 ? matrix.getRange(5, 1, matrix.getLastRow() - 4, 20).getValues() : [];
  var cell = function (v) {
    return v instanceof Date ? 'D' + v.getTime() : String(v == null ? '' : v).trim();
  };
  var keyOf = function (r) { return normalizeNameV20_1_(r[0]) + '||' + cell(r[9]); };
  // A hold or sign-off is KEPT when READINESS and SIGN-OFF read the same after
  // the rebuild and SIGNED BY / SIGNED DATE / EXPIRATION are unchanged or were
  // blank and are filled in from 21 SKILL SIGN-OFF LOG.
  var SAME_COLS = [6, 7], DETAIL_COLS = [16, 17, 18];
  var d = {
    rowsNow: 0, rowsAfter: comp.output.length, add: 0, change: 0, leave: 0, remove: 0, duplicateNow: 0,
    fields: {}, transitions: {}, traineesWithNoRows: 0, rowsForTraineesWithNoRows: 0,
    holdsNow: 0, holdsKept: 0, signoffsNow: 0, signoffsKept: 0, detailsFilled: 0, notKept: [],
    duplicateHolds: 0, duplicateSignoffs: 0, duplicateHeld: [],
    readyNow: 0, readyAfter: 0, queueWouldOpen: 0, queueWouldCancel: 0,
    trainees: Object.keys(comp.trainees).length, activeSkills: comp.catalog.length
  };
  var cur = Object.create(null), curTrainees = Object.create(null);   // Phase 3b T-N5: name-keyed, no prototype
  now.forEach(function (r, i) {
    if (!cell(r[0]) && !cell(r[9])) return;
    d.rowsNow++;
    var k = keyOf(r);
    if (cur[k]) {
      // v20.8 round 8b (F6): the rebuild writes one row per trainee and SKILL
      // ID. A hold or sign-off on a second row is not in the kept counts below,
      // so it is counted and listed here instead of passing as 'ALL KEPT'.
      d.duplicateNow++;
      var dr6 = cell(r[6]), ds7 = cell(r[7]);
      var dHold = SKILL_HOLD_STATES_V20_8.indexOf(dr6) >= 0;
      var dSigned = dr6 === 'SIGNED OFF' || ds7 === 'SIGNED OFF' || ds7 === 'EXPIRED';
      if (dHold) d.duplicateHolds++;
      if (dSigned) d.duplicateSignoffs++;
      if (dHold || dSigned) d.duplicateHeld.push('row ' + (5 + i) + ' ' + cell(r[9]) + ' (' + (dr6 || ds7) + ')');
      return;
    }
    cur[k] = { r: r, row: 5 + i };
    curTrainees[normalizeNameV20_1_(r[0])] = true;
    if (String(r[6]) === 'READY FOR VALIDATION') d.readyNow++;
  });
  var after = Object.create(null), noRowTrainees = Object.create(null);
  comp.output.forEach(function (r) {
    var k = keyOf(r);
    after[k] = r;
    if (String(r[6]) === 'READY FOR VALIDATION') d.readyAfter++;
    var c = cur[k];
    if (!c) {
      d.add++;
      var who = normalizeNameV20_1_(r[0]);
      if (!curTrainees[who]) { noRowTrainees[who] = true; d.rowsForTraineesWithNoRows++; }
      return;
    }
    var diff = false;
    for (var j = 0; j < 20; j++) {
      if (cell(c.r[j]) === cell(r[j])) continue;
      diff = true;
      var h = SKILL_MATRIX_HEADERS_V19[j] || ('column ' + (j + 1));
      d.fields[h] = (d.fields[h] || 0) + 1;
    }
    if (cell(c.r[6]) !== cell(r[6])) {
      var t = (cell(c.r[6]) || '(blank)') + ' -> ' + (cell(r[6]) || '(blank)');
      d.transitions[t] = (d.transitions[t] || 0) + 1;
    }
    if (diff) d.change++; else d.leave++;
  });
  d.traineesWithNoRows = Object.keys(noRowTrainees).length;
  Object.keys(cur).forEach(function (k) {
    var c = cur[k], a = after[k];
    if (!a) d.remove++;
    var readiness = cell(c.r[6]), so = cell(c.r[7]);
    var isHold = SKILL_HOLD_STATES_V20_8.indexOf(readiness) >= 0;
    var isSigned = readiness === 'SIGNED OFF' || so === 'SIGNED OFF' || so === 'EXPIRED';
    if (!isHold && !isSigned) return;
    var kept = !!a && SAME_COLS.every(function (j) { return cell(c.r[j]) === cell(a[j]); }) &&
      DETAIL_COLS.every(function (j) { return !cell(c.r[j]) || cell(c.r[j]) === cell(a[j]); });
    if (kept && DETAIL_COLS.some(function (j) { return !cell(c.r[j]) && cell(a[j]); })) d.detailsFilled++;
    if (isHold) { d.holdsNow++; if (kept) d.holdsKept++; }
    if (isSigned) { d.signoffsNow++; if (kept) d.signoffsKept++; }
    if (!kept) d.notKept.push('row ' + c.row + ' ' + cell(c.r[9]) + ' (' + (readiness || so) + ' -> ' +
      (a ? (cell(a[6]) || '(blank)') : 'row removed') + ')');
  });
  // the validation queue the rebuild would refresh (counts only)
  var open = Object.create(null);
  var q = readTableV20_1_(TAB.SKILL_VALIDATION, 4);
  if (q.ok && q.col['TRAINEE'] !== undefined && q.col['SKILL ID'] !== undefined && q.col['RECORD STATUS'] !== undefined) {
    q.rows.forEach(function (r) {
      if (String(r[q.col['RECORD STATUS']]).trim() !== 'OPEN') return;
      open[normalizeNameV20_1_(r[q.col['TRAINEE']]) + '||' + cell(r[q.col['SKILL ID']])] = true;
    });
  }
  var readyKeys = Object.create(null);
  comp.output.forEach(function (r) {
    if (SKILL_QUEUE_STATES_V20_8.indexOf(String(r[6])) < 0) return;
    var k = keyOf(r);
    readyKeys[k] = true;
    if (!open[k]) d.queueWouldOpen++;
  });
  Object.keys(open).forEach(function (k) { if (!readyKeys[k]) d.queueWouldCancel++; });
  return d;
}

/** READ-ONLY. When 05 SKILLS PROGRESS differs from what a rebuild would
 *  write: { d, off, summary } in counts. null when they agree or the skills
 *  sheets are not installed. */
function skillMatrixDriftV20_8_() {
  var S = ss();
  if (!S.getSheetByName(TAB.SKILLS) || !S.getSheetByName(TAB.SKILL_EVIDENCE) || !S.getSheetByName(TAB.SKILL_SIGNOFF)) return null;
  var d = skillMatrixDiffV20_8_();
  var off = d.add + d.change + d.remove;
  if (!off) return null;
  var summary = 'add ' + d.add + ' (' + d.traineesWithNoRows + ' trainee(s) with no rows) / change ' + d.change +
    ' / remove ' + d.remove + ' / leave ' + d.leave + ' | holds kept ' + d.holdsKept + ' of ' + d.holdsNow +
    ' | sign-offs kept ' + d.signoffsKept + ' of ' + d.signoffsNow;
  return { d: d, off: off, summary: summary };
}

/** Daily (from dailyChecks): when 05 SKILLS PROGRESS differs from what a
 *  rebuild would write, one WARN row on 18 SYSTEM LOG, in counts. Never
 *  rebuilds. Returns the diff, or null when they agree or the skills sheets
 *  are not installed.
 *  v20.8 round 8b (F4): log-only. It also mailed the Division Chief of
 *  Training every day, which is new behaviour beyond the listed item and spent
 *  mail quota held for safety alerts; the health check carries the line. */
function skillMatrixDriftCheckV20_8_() {
  var dr = skillMatrixDriftV20_8_();
  if (!dr) return null;
  systemLog_('WARN', 'SKILL MATRIX OUT OF DATE', dr.summary);
  return dr.d;
}

/** v20.8 round 8b (F4). The health check's line for skills-matrix drift:
 *  [] when the matrix matches a rebuild. Counts only; writes nothing. */
function skillMatrixHealthItemsV20_8_() {
  var dr = skillMatrixDriftV20_8_();
  if (!dr) return [];
  return [{ sev: 'WARN', headline: TAB.SKILLS + ' does not match what a rebuild from the evidence and sign-off logs ' +
    'would write (' + dr.off + ' row(s)): ' + dr.summary + '. Nothing was changed. The next accepted skills submission, ' +
    'recorded decision or new master name rebuilds it anyway (existing behaviour); running rebuildSkillMatrix() by hand ' +
    'on production now is a governed step: the owner\'s approval and a backup copy first.', run: 'previewSkillMatrixRebuildV20_8' }];
}

/** EDITOR-ONLY, READ-ONLY. What rebuildSkillMatrix() would do to
 *  05 SKILLS PROGRESS, in counts: rows it would add, change, leave and
 *  remove, which fields and readiness values change, and whether every hold
 *  and sign-off on the matrix now would be kept. Nothing is written, except
 *  (TR13) the liveness start row of a new build (one start row, rarely two;
 *  the earliest counts) and its script property when no execution of that
 *  build has written them yet, once the editor-only gate has passed. The
 *  header says so (TR26). */
function previewSkillMatrixRebuildV20_8() {
  var deny8 = editorOnlyV20_8_('previewSkillMatrixRebuildV20_8'); if (deny8) return deny8;
  armLivenessStartV20_8_('the skill matrix rebuild preview');
  var L = ['SKILL MATRIX REBUILD PREVIEW — ' + SCEMS_VERSION + ' — READ ONLY, NOTHING IS CHANGED ' + LIVENESS_WRITE_EXCEPTION_V20_8, ''];
  var d;
  try { d = skillMatrixDiffV20_8_(); } catch (e) {
    L.push('Could not compute the rebuild: ' + (e && e.message ? e.message : e));
    L.push('', 'NOTHING WAS CHANGED.');
    var m0 = L.join('\n'); Logger.log(m0); return m0;
  }
  var list = function (o) {
    var ks = Object.keys(o).sort(function (a, b) { return o[b] - o[a] || (a < b ? -1 : 1); });
    return ks.length ? ks.map(function (k) { return k + ' ' + o[k]; }).join('; ') : 'none';
  };
  L.push('Computed from 01 TRAINEE MASTER (' + d.trainees + ' trainee(s)), 15 SKILL CATALOG (' + d.activeSkills +
    ' ACTIVE skill(s)), ACCEPTED rows on ' + TAB.SKILL_EVIDENCE + ' and ' + TAB.SKILL_SIGNOFF + '.');
  L.push('');
  L.push('1. ROWS : ' + d.rowsNow + ' on 05 SKILLS PROGRESS now, ' + d.rowsAfter + ' after a rebuild.');
  L.push('      add ' + d.add + ' (' + d.rowsForTraineesWithNoRows + ' of them for ' + d.traineesWithNoRows +
    ' trainee(s) with no rows at all) / change ' + d.change + ' / leave ' + d.leave + ' / remove ' + d.remove +
    (d.duplicateNow ? ' / ' + d.duplicateNow + ' duplicate row(s) now, collapsed to one' : '') + '.');
  L.push('      Fields that change: ' + list(d.fields) + '.');
  L.push('      Readiness changes: ' + list(d.transitions) + '.');
  L.push('');
  var allKept = d.holdsKept === d.holdsNow && d.signoffsKept === d.signoffsNow;
  // v20.8 round 8b (G4): a hold or sign-off on a duplicate row is not in the
  // counts, so the headline never reads 'ALL KEPT.' while any sits there; it
  // says how many are not covered.
  var headline = !d.duplicateHeld.length ? (allKept ? 'ALL KEPT. ' : 'NOT ALL KEPT. ')
    : (allKept ? 'KEPT ON SINGLE ROWS; ' : 'NOT ALL KEPT; ') + d.duplicateHeld.length +
      ' DUPLICATE ROW(S) WITH A HOLD OR SIGN-OFF NOT COVERED (listed below). ';
  L.push('2. HOLDS AND SIGN-OFFS : ' + headline +
    d.holdsKept + ' of ' + d.holdsNow + ' hold(s) and ' + d.signoffsKept + ' of ' + d.signoffsNow +
    ' sign-off(s) on the matrix now would read the same after a rebuild (readiness and sign-off unchanged; signed by,' +
    ' signed date and expiration unchanged or, where blank now, filled in from ' + TAB.SKILL_SIGNOFF + ': ' + d.detailsFilled + ' row(s)).');
  if (d.notKept.length) {
    L.push('      Would change (tab row and SKILL ID; review each against ' + TAB.SKILL_SIGNOFF + ' before any rebuild): ' +
      d.notKept.slice(0, 25).join('; ') + (d.notKept.length > 25 ? '; ... (' + d.notKept.length + ' in all)' : '') + '.');
  }
  if (d.duplicateHeld.length) {
    L.push('      ' + d.duplicateHolds + ' hold(s) and ' + d.duplicateSignoffs + ' sign-off(s) sit on ' + d.duplicateHeld.length +
      ' duplicate row(s) (a second row for the same trainee and SKILL ID; a rebuild writes one row for each) and are ' +
      'not covered by the counts above. Review each against ' +
      TAB.SKILL_SIGNOFF + ' before any rebuild: ' + d.duplicateHeld.slice(0, 25).join('; ') +
      (d.duplicateHeld.length > 25 ? '; ... (' + d.duplicateHeld.length + ' in all)' : '') + '.');
  }
  L.push('      A hold or sign-off comes from ' + TAB.SKILL_SIGNOFF + '; the rebuild reads it and writes nothing to it.');
  L.push('');
  L.push('3. VALIDATION QUEUE : READY FOR VALIDATION ' + d.readyNow + ' now, ' + d.readyAfter + ' after. The queue refresh that');
  L.push('      follows a rebuild would open ' + d.queueWouldOpen + ' row(s) on 20 SKILL VALIDATION QUEUE and find ' +
    d.queueWouldCancel + ' OPEN row(s) no longer ready (its sweep refuses to cancel more than ' + QUEUE_SWEEP_MAX_V20_2 +
    ' rows, or half the open queue, at once).');
  L.push('');
  L.push('4. GOVERNED STEP : running rebuildSkillMatrix() by hand on production rewrites 05 SKILLS PROGRESS and refreshes');
  L.push('      (and re-sorts) the validation queue. It needs the owner\'s approval and a backup copy of the workbook first.');
  L.push('      Nothing here runs it, and no job runs it automatically. The same rebuild and queue re-sort already run on');
  L.push('      their own, as existing behaviour, after every accepted skills submission, every recorded decision (the RECORD');
  L.push('      tick), every new name on 01 TRAINEE MASTER column A and every trainee closure; this preview is what the next');
  L.push('      of those would write.');
  L.push('');
  L.push('NOTHING WAS CHANGED.');
  var msg = L.join('\n');
  Logger.log(msg);
  return msg;
}

/* ---- ported from master (effective winner) ---- */
function skillReadinessV19_(state) {
  if (!state.approved) return 'CATALOG APPROVAL REQUIRED';
  if (state.legacySignoff) return 'LEGACY SIGN-OFF REVIEW REQUIRED';
  if (state.signed && state.latestUnsafeAfterSignoff) return 'SIGNED OFF - REVIEW REQUIRED';
  if (state.signed) return 'SIGNED OFF';
  if (state.expired) return 'REVALIDATION REQUIRED';
  if (state.returnedWithoutNewEvidence) return 'MORE EVIDENCE REQUIRED';
  if (state.latestUnsafe) return 'NEEDS REVIEW';
  if (state.legacyOnly) return 'LEGACY REVIEW REQUIRED';
  if (state.successful >= state.minSuccess &&
      state.independent >= state.minIndependent &&
      state.distinctDates >= state.minDates &&
      state.distinctFtos >= state.minFtos) return 'READY FOR VALIDATION';
  if (!state.stage) return 'NOT STARTED';
  return 'IN PROGRESS';
}

/* ---- ported from master (effective winner) ---- */
function latestByTimestampV19_(rows, timestampIndex) {
  if (!rows.length) return null;
  return rows.slice().sort(function (a, b) {
    return dateMsV19_(b[timestampIndex]) - dateMsV19_(a[timestampIndex]);
  })[0];
}

/* ---- ported from master (effective winner) ---- */
function catalogMapsV19_(includeUnapproved) {
  var byId = Object.create(null), byName = Object.create(null);   // Phase 3b T-N5: SKILL ID / name keyed, no prototype
  catalogObjectsV19_(includeUnapproved).forEach(function (c) {
    byId[c.id] = c;
    byName[normalizeSkillNameV19_(c.skill)] = c;
  });
  return { byId: byId, byName: byName };
}

/* ---- ported from master (effective winner) ---- */
function catalogObjectsV19_(includeUnapproved) {
  var sh = ss().getSheetByName(TAB.CATALOG);
  if (!sh || String(sh.getRange('A4').getValue()) !== 'SKILL ID' || sh.getLastRow() < 5) return [];
  return sh.getRange(5, 1, sh.getLastRow() - 4, 17).getValues()
    .filter(function (r) { return r[0] && r[2]; })
    .map(function (r, i) {
      return {
        row: i + 5,
        id: String(r[0]).trim(),
        domain: String(r[1]).trim(),
        skill: String(r[2]).trim(),
        emt: yesV19_(r[3]),
        aemt: yesV19_(r[4]),
        paramedic: yesV19_(r[5]),
        active: yesV19_(r[6]),
        context: String(r[7] || '').trim(),
        minSuccess: Number(r[8]) || 0,
        minIndependent: Number(r[9]) || 0,
        minDates: Number(r[10]) || 0,
        minFtos: Number(r[11]) || 0,
        authority: String(r[12] || '').trim(),
        standard: String(r[13] || '').trim(),
        effective: r[14],
        retire: r[15],
        status: String(r[16] || '').trim()
      };
    })
    .filter(function (c) {
      return includeUnapproved || (c.active && c.status === 'APPROVED');
    });
}

/* ---- ported from master (effective winner) ---- */
function normalizeSkillNameV19_(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/* ---- ported from master (effective winner) ---- */
function skillDomainV19_(skill) {
  var s = normalizeSkillNameV19_(skill);
  if (/airway|intubat|laryng|bvm|opa|npa|suction|oxygen|cpap|cric|surgical airway/.test(s)) return 'Airway / Ventilation';
  if (/12-lead|defib|cardioversion|pacing|cpr|aed|cardiac/.test(s)) return 'Cardiology / Resuscitation';
  if (/\biv\b|\bio\b|vascular|fluid therapy/.test(s)) return 'Vascular Access';
  if (/medication|nitrous|controlled substance|waste|witness/.test(s)) return 'Medication / Pharmacology';
  if (/hemorrhage|tourniquet|splint|spinal|trauma|needle decompression/.test(s)) return 'Trauma';
  if (/assessment|vital|blood glucose|scene size|safety/.test(s)) return 'Assessment';
  if (/radio|epcr|documentation|stretcher|stair chair|olmc/.test(s)) return 'Operations / Communication';
  return 'General Clinical';
}

/* ---- ported from master (effective winner) ---- */
function skillApplicableV19_(catalog, level) {
  if (!catalog) return false;
  if (level === 'EMT') return catalog.emt;
  if (level === 'Advanced EMT') return catalog.aemt;
  if (level === 'Paramedic') return catalog.paramedic;
  return false;
}

/* ---- ported from master (effective winner) ---- */
function applySkillMatrixFilterV19_(trainee) {
  var sh = ss().getSheetByName(TAB.SKILLS);
  if (!sh) return;
  var filter = sh.getFilter();
  if (!filter) filter = sh.getRange(4, 1, Math.max(sh.getMaxRows() - 3, 2), 20).createFilter();
  if (trainee) {
    filter.setColumnFilterCriteria(1,
      SpreadsheetApp.newFilterCriteria().whenTextEqualTo(trainee).build());
  } else {
    filter.setColumnFilterCriteria(1, null);
  }
}

/* ---- ported from master (effective winner) ---- */
function syncSkillQuickLogFormV19_() {
  var form = getStoredFormV19_(SKILL_FORM_TITLE_V19);
  if (!form) return;
  var choices = approvedSkillChoicesV19_();
  var trainees = traineeList_(), ftos = ftoList_();
  form.getItems(FormApp.ItemType.LIST).forEach(function (it) {
    var item = it.asListItem(), title = item.getTitle();
    if (title === 'FTO name' && ftos.length) item.setChoiceValues(ftos);
    if (title === 'Trainee' && trainees.length) item.setChoiceValues(trainees);
    if (title === 'Skill') item.setChoiceValues(choices.length ? choices : ['CATALOG APPROVAL REQUIRED']);
  });
  var ready = choices.length > 0 && !skillCatalogIssuesV19_().length && trainees.length && ftos.length;
  try { form.setAcceptingResponses(!!ready); } catch (e) {}
  systemLog_(ready ? 'INFO' : 'WARN', 'SKILL FORM SYNC',
    ready ? choices.length + ' approved skill choices loaded.' : 'Form closed: catalog, trainee roster, or FTO roster is not deployment-ready.');
}

/* ---- ported constant ---- */
/* NOTE FOR REVIEWERS: the original source embeds an ~8KB base64 PNG here.

   It is inert image data and was replaced with a short placeholder so the

   file stays readable. Every code path that touches it is unchanged. */

function hideSkillIdColumnV19_(sh) {
  if (!sh) return;
  var map = {};
  map[TAB.SKILL_VALIDATION] = 3;
  map[TAB.SKILL_EVIDENCE] = 8;
  map[TAB.SKILL_SIGNOFF] = 4;
  var col = map[sh.getName()];
  if (col) { try { sh.hideColumns(col); } catch (e) {} }
}

function phaseMinimumsV19_() {
  var out = { 'EMT': 5, 'Advanced EMT': 6, 'Paramedic': 8 };
  try {
    var sh = ss().getSheetByName(TAB.CONTROL);
    var grid = sh.getRange(1, 1, Math.min(sh.getLastRow(), 40), 3).getValues();
    for (var r = 0; r < grid.length; r++) {
      var label = String(grid[r][0] || '').trim();
      var val = Number(grid[r][1]);
      if (!val) continue;
      if (label === 'EMT' || label === 'Advanced EMT' || label === 'Paramedic') {
        out[label] = val;
      }
    }
  } catch (e) {}
  return out;
}

function rewriteEngineSkillMetricV19_() {
  var eng = ss().getSheetByName(TAB.ENGINE);
  if (!eng) return;
  var matrix = "'" + TAB.SKILLS + "'";
  for (var r = 5; r <= 44; r++) {
    eng.getRange(r, 14).setFormula(
      '=IF($A' + r + '="","",COUNTIFS(' + matrix + '!$A$5:$A$3000,$A' + r + ',' +
      matrix + '!$G$5:$G$3000,"READY FOR VALIDATION"))');
  }
  eng.getRange('N4').setValue('SKILLS READY FOR VALIDATION');
}

function skillCatalogIssuesV19_() {
  var issues = [];
  var sh = ss().getSheetByName(TAB.CATALOG);
  if (!sh || String(sh.getRange('A4').getValue()) !== 'SKILL ID') {
    return ['Skills v19 catalog is not installed.'];
  }
  var rows = catalogObjectsV19_(true);
  var ids = Object.create(null), names = Object.create(null), activeCount = 0;   // Phase 3b T-N5
  rows.forEach(function (c) {
    if (ids[c.id]) issues.push('Duplicate Skill ID on catalog row ' + c.row + ': ' + c.id + '.');
    ids[c.id] = true;
    var nameKey = normalizeSkillNameV19_(c.skill);
    if (names[nameKey]) issues.push('Duplicate active skill name on catalog row ' + c.row + ': ' + c.skill + '.');
    names[nameKey] = true;
    if (!c.active) return;
    activeCount++;
    if (!/^SK-[A-Z0-9-]+$/.test(c.id)) issues.push('Catalog row ' + c.row + ' has an invalid Skill ID.');
    if (!c.domain) issues.push('Catalog row ' + c.row + ' has no domain.');
    if (!c.emt && !c.aemt && !c.paramedic) issues.push('Catalog row ' + c.row + ' is not assigned to any certification level.');
    var allowedContexts = catalogContextsV19_(c.context);
    var knownContexts = ['Patient care','Simulation','Skills lab','Other approved training'];
    if (!allowedContexts.length || allowedContexts.some(function (v) {
      return knownContexts.indexOf(v) < 0;
    })) {
      issues.push('Catalog row ' + c.row + ' has an invalid allowed-context list.');
    }
    if (!positiveIntV19_(c.minSuccess) || !positiveIntV19_(c.minIndependent) ||
        !positiveIntV19_(c.minDates) || !positiveIntV19_(c.minFtos)) {
      issues.push('Catalog row ' + c.row + ' has an invalid evidence threshold.');
    }
    if (c.minIndependent > c.minSuccess) {
      issues.push('Catalog row ' + c.row + ' requires more Independent reps than total successful reps.');
    }
    if (!c.authority) issues.push('Catalog row ' + c.row + ' has no sign-off authority.');
    if (!c.standard || c.standard.indexOf('SET_ME') >= 0) {
      issues.push('Catalog row ' + c.row + ' has no approved standard/source.');
    }
    if (!(c.effective instanceof Date) || isNaN(c.effective.getTime())) {
      issues.push('Catalog row ' + c.row + ' has no effective date.');
    }
    if (c.retire instanceof Date && c.effective instanceof Date &&
        c.retire.getTime() < c.effective.getTime()) {
      issues.push('Catalog row ' + c.row + ' retires before its effective date.');
    }
    if (c.status !== 'APPROVED') issues.push('Catalog row ' + c.row + ' is active but not APPROVED.');
  });
  if (!activeCount) issues.push('Skill Catalog has no active skills.');
  return issues;
}

function skillDeploymentIssuesV19_() {
  var issues = [];
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('SKILLS_V19_INSTALLED') !== 'true') issues.push('Run installSkillsV19().');
  if (props.getProperty('SKILLS_V19_INSTALL_STAGE') !== 'COMPLETE') {
    issues.push('Run installSkillsV19() until checkpoint 2 of 2 is complete.');
  }
  if (props.getProperty('SKILLS_V19_ACTIVE') !== 'true') issues.push('Run activateSkillsV19() after catalog approval.');
  if (props.getProperty('SKILLS_V19_ACTIVATION_STAGE') !== 'COMPLETE') {
    issues.push('Run activateSkillsV19() until checkpoint 3 of 3 is complete.');
  }
  var matrix = ss().getSheetByName(TAB.SKILLS);
  if (!matrix || String(matrix.getRange('A4').getValue()) !== 'TRAINEE') {
    issues.push('Skill Competency Matrix schema is missing.');
  }
  var form = getStoredFormV19_(SKILL_FORM_TITLE_V19);
  if (!form) issues.push('Skills Quick Log form is missing.');
  else {
    try { if (!form.isAcceptingResponses()) issues.push('Skills Quick Log form is closed.'); } catch (e) {
      issues.push('Skills Quick Log form cannot be verified.');
    }
  }
  var log = ss().getSheetByName(TAB.SKILL_SIGNOFF);
  if (log && log.getLastRow() >= 5) {
    var latest = Object.create(null);                 // Phase 3b T-N5: trainee||skill keyed
    log.getRange(5, 1, log.getLastRow() - 4, 12).getValues().forEach(function (r, i) {
      var key = String(r[2]) + '||' + String(r[3]);
      r._sheetRowV19 = i + 5;
      if (!latest[key] || dateMsV19_(r[1]) > dateMsV19_(latest[key][1])) latest[key] = r;
    });
    Object.keys(latest).forEach(function (key) {
      var r = latest[key];
      if (String(r[5]) !== 'Approve sign-off') return;
      if (!r[6] || String(r[6]).indexOf('Legacy record') === 0 ||
          !(r[7] instanceof Date) || !String(r[9] || '').trim()) {
        issues.push('Signed skill decision on tab 21 row ' + r._sheetRowV19 +
          ' lacks a reconciled signer, date, or rationale.');
      }
    });
  }
  return issues;
}

/* ---- ported round 5 : final closure helpers ---- */

function catalogContextsV19_(value) {
  return String(value || '').split(/\s*[|,;]\s*/)
    .map(function (v) { return v.trim(); })
    .filter(function (v) { return v; });
}

/* ---------------------------------------------------------------- *
 *  Validation
 * ---------------------------------------------------------------- */

/** Validates one prospective skill event against roster, catalog, scope,
 *  and evidence rules. Returns an array of problems (empty = valid).
 *  holdOf (optional, round 8b R1): a writeHoldLookupV20_8_() shared by every
 *  event of one submission, so the PROGRAM STATUS hold reads 01 TRAINEE
 *  MASTER once per trainee, not once per event; without it the hold is read
 *  directly. The problems are the same either way. */
function validateSkillEventV20_1_(ev, catalogEntry, traineeResolved, ftoResolved, holdOf) {
  var problems = [];

  if (!traineeResolved.ok) {
    problems.push('trainee did not resolve: ' + traineeResolved.reason);
  } else if (traineeResolved.record && traineeResolved.record.closed) {
    problems.push('trainee is closed/released; no new evidence may accrue');
  } else if (traineeResolved.record) {
    // Round 8b cleanup (F1): the write guard. A PROGRAM STATUS in doubt on a
    // 01 TRAINEE MASTER row of this name accrues no evidence (the event is
    // kept, REJECTED, with this reason, like a closed trainee's).
    var hold8 = (holdOf || masterStatusWriteHoldV20_8_)(traineeResolved.record.name);
    if (hold8) problems.push(hold8.reason);
  }

  if (!ftoResolved.ok) {
    problems.push('FTO is not on the approved roster (' + ftoResolved.reason + ')');
  } else if (!ftoResolved.record.active) {
    problems.push('FTO is not active on the roster');
  } else if (traineeResolved.ok && traineeResolved.record &&
             !ftoScopeAllowsV20_1_(ftoResolved.record, traineeResolved.record.level)) {
    problems.push('FTO roster scope does not permit training level ' +
      traineeResolved.record.level);
  }

  if (!catalogEntry) {
    problems.push('skill is not in the approved catalog');
  } else {
    // catalogObjectsV19_ maps the APPROVAL STATUS column to .status, not
    // .approval. Reading .approval rejected every event ever submitted.
    if (String(catalogEntry.status || '').toUpperCase() !== 'APPROVED') {
      problems.push('catalog row is not APPROVED');
    }
    if (traineeResolved.ok && traineeResolved.record &&
        !skillApplicableV19_(catalogEntry, traineeResolved.record.level)) {
      problems.push('skill does not apply to certification level ' + traineeResolved.record.level);
    }
  }

  if (!ev.shiftDate) {
    problems.push('shift date missing or unreadable');
  } else if (!notFutureV20_1_(ev.shiftDate)) {
    problems.push('shift date is in the future');
  }

  if (['O', 'A', 'P', 'I'].indexOf(ev.stage) < 0) {
    problems.push('stage must be Observed, Assisted, Performed with coaching, or Performed independently');
  }
  // Prompting is DERIVED from the stage by promptingForStageV19_, which
  // returns 'None' for Independent. 'No prompting required' is produced by
  // nothing in this project; it is kept only so a future form field using
  // that wording still validates. The check's real job is to reject an
  // Independent stage carrying 'Moderate coaching' or 'Full takeover'.
  if (ev.stage === 'I' && ev.prompting && ev.prompting !== 'None' &&
      ev.prompting !== 'No prompting required' &&
      ev.prompting !== 'Minimal verbal cue') {
    problems.push('Performed independently is inconsistent with prompting "' + ev.prompting + '"');
  }
  var needsNote = ev.stage === 'I' || ev.outcome === 'Unsuccessful / unsafe';
  if (needsNote && !String(ev.note || '').trim()) {
    problems.push('evidence narrative is required for Independent or unsuccessful/unsafe entries');
  }
  if (ev.context === 'Patient care' && catalogEntry && catalogEntry.requiresReference && !String(ev.callRef || '').trim()) {
    problems.push('patient-care events require a call/scenario reference');
  }
  if (!ev.attested) {
    problems.push('attestation is required');
  }
  return problems;
}

/* ---------------------------------------------------------------- *
 *  Batched evidence writer
 * ---------------------------------------------------------------- */

var SKILL_EVIDENCE_REQUIRED_V20_1 = [
  'EVENT ID', 'TIMESTAMP', 'TRAINEE', 'FTO', 'SKILL', 'VALIDATION RESULT',
  'SOURCE FORM', 'SOURCE FORM ID', 'SOURCE RESPONSE ID', 'WRITER VERSION'
];

/** Writes all events for ONE response as ONE batch. Provenance columns
 *  are mandatory; if migration has not added them the writer refuses and
 *  nothing is written. Returns the list of event IDs written. */
function writeSkillEventsBatchV20_1_(events, provenance) {
  if (!events.length) return [];
  var objects = events.map(function (ev) {
    var id = newIdV20_1_('SE');
    ev.eventId = id;
    return {
      'EVENT ID': id,
      'TIMESTAMP': new Date(),
      'SHIFT DATE': ev.shiftDate || '',
      'TRAINEE': ev.traineeName,
      'LEVEL AT EVENT': ev.level || '',
      'PHASE': ev.phase || '',
      'FTO': ev.ftoName,
      'SKILL ID': ev.skillId || '',
      'DOMAIN': ev.domain || '',
      'SKILL': ev.skill,
      'CONTEXT': ev.context || '',
      'STAGE': ev.stage || '',
      'OUTCOME': ev.outcome || '',
      'PROMPTING': ev.prompting || '',
      'CALL / SCENARIO REF': ev.callRef || '',
      'EVIDENCE NOTE': ev.note || '',
      'SOURCE FORM': provenance.formTitle,
      'SOURCE ROW': '',
      'VALIDATION RESULT': ev.validation,
      'ATTESTATION': ev.attested ? 'Attested' : 'NOT ATTESTED',
      'SOURCE FORM ID': provenance.formId,
      'SOURCE RESPONSE ID': provenance.responseId,
      'WRITER VERSION': SCEMS_WRITER_VERSION,
      'PERSON ID': ev.personId || '',
      'ASSIGNMENT ID': ev.assignmentId || ''
    };
  });
  appendRowsHeaderMappedV20_1_(TAB.SKILL_EVIDENCE, 4, objects, SKILL_EVIDENCE_REQUIRED_V20_1);
  return events.map(function (ev) { return ev.eventId; });
}

/* ---------------------------------------------------------------- *
 *  Grid-form parsing
 * ---------------------------------------------------------------- */

/** Strict repetitions parser. "IV access 8" credits IV access with 8.
 *  A line that does not match exactly one offered skill name counts as
 *  one and is returned in unparsed for reporting. (No fuzzy matching.) */
function parseRepsV20_1_(text, offeredSkills) {
  var out = { counts: {}, unparsed: [] };
  String(text || '').split(/[\n;,]+/).forEach(function (chunk) {
    var s = chunk.trim();
    if (!s) return;
    var m = s.match(/^(.*?)[\s:x]+(\d{1,3})$/);
    if (!m) { out.unparsed.push(s); return; }
    var namePart = normalizeNameV20_1_(m[1]);
    if (!namePart) { out.unparsed.push(s); return; }   // G5: a blank name matches no skill
    var count = Number(m[2]);
    var hits = offeredSkills.filter(function (sk) {
      return normalizeNameV20_1_(sk) === namePart;
    });
    if (hits.length !== 1 || !(count >= 1 && count <= 50)) {
      out.unparsed.push(s);
      return;
    }
    out.counts[hits[0]] = count;
  });
  return out;
}

/** True when the evidence log already holds at least one row sourced from
 *  this form response. The durable write is self-identifying, so this is the
 *  authoritative idempotency check — the ledger is only a bookkeeping mirror
 *  of it and can be stale after a crash. */
function evidenceExistsForResponseV20_2_(responseId) {
  var rid = String(responseId || '').trim();
  if (!rid) return false;
  var t = readTableV20_1_(TAB.SKILL_EVIDENCE, 4);
  if (!t.ok || t.col['SOURCE RESPONSE ID'] === undefined) return false;
  var ci = t.col['SOURCE RESPONSE ID'];
  for (var i = 0; i < t.rows.length; i++) {
    if (String(t.rows[i][ci] || '').trim() === rid) return true;
  }
  return false;
}

/** PUBLIC HANDLER — name preserved; the form-bound triggers on all four
 *  skills forms keep firing. Fully idempotent via the response ID. */
function onSkillsGridSubmitV20(e) {
  var deny8 = eventTriggerOnlyV20_8_('onSkillsGridSubmitV20', e); if (deny8) return deny8;
  var responseId = '', formId = '', formTitle = '';
  try { responseId = e.response.getId(); } catch (err0) {}
  try {
    if (e.source) { formId = e.source.getId(); formTitle = String(e.source.getTitle() || '').trim(); }
  } catch (err1) {}
  if (!formId && responseId) {
    // replay path: locate the owning stored form by asking each for the response
    var ids0 = storedFormIdsV20_1_();
    for (var fi = 0; fi < ids0.length; fi++) {
      try {
        var cand = FormApp.openById(ids0[fi]);
        if (cand.getResponse(responseId)) {
          formId = cand.getId(); formTitle = String(cand.getTitle() || '').trim(); break;
        }
      } catch (err2) {}
    }
  }
  var key = 'FORM-' + formId + '-' + responseId;

  try {
  withScriptLockV20_1_('onSkillsGridSubmitV20', 30000, function () {
    if (ledgerAlreadyDoneV20_1_(key)) {
      systemLog_('WARN', 'DUPLICATE SKILL SUBMISSION SKIPPED', key);
      return;
    }
    var haveLedger = !!getSheetOrNullV20_1_(TAB.LEDGER);
    // v20.2: reuse the row a failed attempt left behind. Opening a fresh row
    // per attempt gave one response several ledger rows, so ledgerFind could
    // answer from a stale one and the exception report double-counted.
    var ledgerRow = 0;
    if (haveLedger) {
      ledgerRow = ledgerFindV20_1_(key) ||
        ledgerOpenV20_1_(key, formId, responseId, formTitle, 'skills');
    }

    // v20.2: evidence rows carry SOURCE RESPONSE ID, so the durable write is
    // self-identifying. If a previous attempt already expanded this response,
    // re-expanding would append the whole submission a second time — which is
    // what happened whenever the post-write mail step threw.
    var alreadyWritten = evidenceExistsForResponseV20_2_(responseId);
    if (alreadyWritten) {
      if (haveLedger) ledgerSetV20_1_(ledgerRow, 'RECONCILED',
        'Evidence for this response is already on ' + TAB.SKILL_EVIDENCE +
        '; a previous attempt wrote it. Nothing re-expanded.');
      systemLog_('WARN', 'SKILLS SUBMISSION ALREADY EXPANDED', key);
      return;
    }

    try {
      var header = {}, grids = [], reps = Object.create(null), labReps = '';   // reps: skill-category keyed (T-N5)
      var failed = [], note = '', attested = false, refCall = '';
      e.response.getItemResponses().forEach(function (r) {
        var item = r.getItem();
        var title = String(item.getTitle() || '');
        var type = String(item.getType());
        var resp = r.getResponse();
        if (type === 'GRID') {
          grids.push({ title: title, isLab: title === LAB_GRID_TITLE_V20,
                       rows: item.asGridItem().getRows(), answers: resp });
        } else if (title === LAB_REPS_TITLE_V20) {
          labReps = String(resp || '');
        } else if (title.indexOf(REPS_SUFFIX_V20) > 0) {
          reps[title.replace(REPS_SUFFIX_V20, '')] = String(resp || '');
        } else if (title === 'Any skill above unsuccessful or unsafe') {
          failed = Array.isArray(resp) ? resp : (resp ? [resp] : []);
        } else if (title === 'Evidence note') {
          note = String(resp || '');
        } else if (title === 'Reference call') {
          refCall = String(resp || '').trim();
        } else if (title === 'Attestation') {
          attested = !!resp;
        } else {
          header[title] = String(resp || '');
        }
      });

      var ftoName = cleanNameV20_1_(header['FTO name'] || '');
      var traineeName = cleanNameV20_1_(header['Trainee'] || '');
      var shiftDate = parseDateSafeV20_1_(header['Shift date'] || '');
      var traineeResolved = resolveTraineeV20_1_(traineeName);
      var ftoResolved = resolveFtoV20_1_(ftoName);

      // Verified-identity check: when the form captured a verified
      // respondent email, the submitting ACCOUNT must be the selected FTO
      // (or leadership). A mismatch rejects every event in the submission.
      // When no email could be captured, or the roster carries no email
      // for this FTO yet, the submission proceeds flagged UNVERIFIED —
      // migration's roster-email fill closes that gap.
      var respondentEmail = '';
      try { respondentEmail = String(e.response.getRespondentEmail() || '').trim().toLowerCase(); } catch (eRE) {}
      var identityProblem = '';
      var identityFlag = '';
      if (respondentEmail && isValidEmailV20_1_(respondentEmail)) {
        var actor0 = resolveAuthorizedActorV20_1_(respondentEmail);
        var isLeader0 = actor0.ok && (actor0.roles.indexOf('PROGRAM_DIRECTOR') >= 0 ||
          actor0.roles.indexOf('TRAINING_DIVISION') >= 0 ||
          actor0.roles.indexOf('COMMAND') >= 0 || actor0.roles.indexOf('MEDICAL_DIRECTOR') >= 0);
        if (actor0.person && actor0.person.type === 'FTO') {
          if (ftoResolved.ok && actor0.person.norm !== ftoResolved.record.norm && !isLeader0) {
            identityProblem = 'submitting account (' + respondentEmail +
              ') is FTO "' + actor0.person.name + '", not the selected FTO "' + ftoName + '"';
          }
        } else if (!isLeader0) {
          // No registry person carries this email yet. During rollout —
          // before the roster EMAIL column is filled — this is
          // UNVERIFIABLE, not unauthorized: accept, flag, and log.
          // Hard rejection applies only to a POSITIVE mismatch (the
          // account verifiably belongs to a different FTO), above.
          identityFlag = 'IDENTITY UNVERIFIED (' + respondentEmail +
            ' is not yet on the roster allowlist)';
        }
      } else {
        identityFlag = 'IDENTITY UNVERIFIED (no verified email captured by the form)';
      }
      if (identityFlag) {
        systemLog_('WARN', 'SKILLS IDENTITY UNVERIFIED', key + ' | ' + identityFlag);
      }
      var maps = catalogMapsV19_(true);

      var prospective = [], unparsedAll = [];
      grids.forEach(function (grid) {
        var tapped = [];
        (grid.answers || []).forEach(function (answer, i) {
          if (!answer) return;
          var letter = stageLetterV19_(answer);
          if (!letter) return;
          tapped.push({ skill: grid.rows[i], stage: letter });
        });
        if (!tapped.length) return;
        var text = grid.isLab ? labReps : (reps[grid.title] || '');
        var parsed = parseRepsV20_1_(text, tapped.map(function (t) { return t.skill; }));
        parsed.unparsed.forEach(function (u) {
          unparsedAll.push((grid.isLab ? 'classroom' : grid.title) + ' : "' + u + '"');
        });
        tapped.forEach(function (t) {
          var count = parsed.counts[t.skill] || 1;
          for (var n = 0; n < count; n++) {
            var catalogEntry = maps.byName[normalizeSkillNameV19_(t.skill)] || null;
            prospective.push({
              skill: t.skill,
              skillId: catalogEntry ? catalogEntry.id : '',
              domain: grid.isLab ? (catalogEntry ? catalogEntry.domain : '') : grid.title,
              stage: t.stage,
              context: grid.isLab ? 'Skills lab' : 'Patient care',
              callRef: grid.isLab ? '' : refCall,
              outcome: failed.indexOf(t.skill) >= 0 ? 'Unsuccessful / unsafe' : 'Successful',
              prompting: promptingForStageV19_(t.stage),
              note: note,
              attested: attested,
              shiftDate: shiftDate,
              traineeName: traineeName,
              ftoName: ftoName,
              level: traineeResolved.ok && traineeResolved.record ? traineeResolved.record.level : '',
              phase: traineeResolved.ok && traineeResolved.record ? traineeResolved.record.phase : '',
              personId: traineeResolved.personId || '',
              catalogEntry: catalogEntry
            });
          }
        });
      });

      if (!prospective.length) {
        if (haveLedger) ledgerSetV20_1_(ledgerRow, 'PROCESSED', 'no stages tapped; nothing recorded', '0');
        sendMail_(CONFIG.TCO_EMAIL, 'Skills Quick Log : nothing recorded',
          ftoName + ' submitted the Skills Quick Log for ' + traineeName +
          ' but did not tap a stage for any skill.\n\nNothing was recorded.');
        systemLog_('WARN', 'SKILLS SUBMISSION EMPTY', ftoName + ' for ' + traineeName + ' | ' + key);
        return;
      }

      var accepted = 0, rejected = 0, reasonsSeen = {};
      // Round 8b cleanup (R1): one hold lookup for the whole submission (every
      // event has the same trainee), so 01 TRAINEE MASTER is read for it once.
      var holdOf8 = writeHoldLookupV20_8_();
      prospective.forEach(function (ev) {
        var problems = validateSkillEventV20_1_(ev, ev.catalogEntry, traineeResolved, ftoResolved, holdOf8);
        if (identityProblem) problems.push(identityProblem);
        if (problems.length) {
          ev.validation = 'REJECTED : ' + problems.join('; ');
          rejected++;
          problems.forEach(function (p) { reasonsSeen[p] = true; });
        } else {
          ev.validation = EV_ACCEPTED_V19;
          accepted++;
        }
      });

      var eventIds = writeSkillEventsBatchV20_1_(prospective, {
        formId: formId, formTitle: formTitle || 'SCEMS Skills Quick Log', responseId: responseId
      });

      if (accepted > 0) {
        try { rebuildSkillMatrixV19_(); } catch (err2) {
          systemLog_('ERROR', 'MATRIX REBUILD FAILED AFTER SUBMISSION', key + ' | ' + err2);
        }
      }
      if (rejected > 0) {
        sendMail_(CONFIG.TCO_EMAIL,
          'Skill evidence rejected : ' + (traineeName || 'unresolved trainee') + ' : ' + rejected + ' event(s)',
          'Submission ' + key + ' by ' + (ftoName || 'unresolved FTO') + '.\n\n' +
          accepted + ' event(s) accepted, ' + rejected + ' rejected and quarantined with full detail on ' +
          TAB.SKILL_EVIDENCE + '.\n\nReasons seen:\n- ' + Object.keys(reasonsSeen).join('\n- ') +
          '\n\nNo competency state was changed by the rejected events.');
      }
      // An unsafe outcome is a safety signal in its own right, so it is NOT
      // gated on validation. A rejected event accrues no competency evidence
      // and would otherwise be visible to nobody — which is exactly the case
      // where somebody needs to hear about it.
      var unsafe = prospective.filter(function (ev) {
        return ev.outcome === 'Unsuccessful / unsafe';
      });
      if (unsafe.length) {
        var unsafeRejected = unsafe.filter(function (ev) {
          return ev.validation !== EV_ACCEPTED_V19;
        });
        sendMail_(CONFIG.TCO_EMAIL + ',' + CONFIG.SUPERVISOR_EMAILS,
          'URGENT : Skill Event Unsuccessful / Unsafe : ' + traineeName,
          'FTO ' + ftoName + ' recorded ' + unsafe.length + ' unsuccessful/unsafe skill event(s) on ' +
          dateKeyV20_1_(shiftDate) + ':\n\n' +
          unsafe.map(function (ev) {
            return '- ' + ev.skill + ' (' + ev.context + ')' +
              (ev.validation === EV_ACCEPTED_V19 ? '' : '\n     NOT RECORDED : ' + ev.validation);
          }).join('\n') +
          '\n\nEvidence: ' + note + '\nCall/scenario: ' + (refCall || 'not provided') +
          (unsafeRejected.length
            ? '\n\nNOTE: ' + unsafeRejected.length + ' of the above did not pass validation, so no ' +
              'competency\nevidence was recorded for them. The safety concern still stands — a ' +
              'rejection\nis a bookkeeping defect, not a judgement about what happened on the call.'
            : '') +
          '\n\nReview the Skill Evidence Log and determine immediate training restrictions.');
      }
      if (unparsedAll.length) {
        sendMail_(CONFIG.TCO_EMAIL, 'Skills Quick Log : repetitions not understood',
          ftoName + ' logged skills for ' + traineeName + ' on ' + dateKeyV20_1_(shiftDate) + '.\n\n' +
          'These repetition entries could not be matched to exactly one skill,\n' +
          'so each counted as one:\n\n  ' + unparsedAll.join('\n  ') +
          '\n\nExpected format: the skill name then a number, e.g. "IV access 8".');
        systemLog_('WARN', 'REPS NOT PARSED', key + ' | ' + unparsedAll.join(' | ').slice(0, 300));
      }

      if (haveLedger) ledgerSetV20_1_(ledgerRow, 'PROCESSED',
        accepted + ' accepted, ' + rejected + ' rejected', eventIds.join(',').slice(0, 450));
      systemLog_('INFO', 'SKILLS SUBMISSION EXPANDED',
        prospective.length + ' event(s) (' + accepted + ' accepted) from one submission by ' +
        ftoName + ' for ' + traineeName + ' | ' + key);
    } catch (err) {
      // Same rule as the hub handler: a throw after the evidence rows landed
      // must not be recorded as though nothing was written.
      var wroteEvidence = evidenceExistsForResponseV20_2_(responseId);
      if (haveLedger) {
        ledgerSetV20_1_(ledgerRow, wroteEvidence ? 'FAILED_AFTER_WRITE' : 'FAILED',
          (wroteEvidence ? '[Evidence IS on ' + TAB.SKILL_EVIDENCE + '; a later step failed. ' +
                           'Do not replay blind.] ' : '') + String(err));
      }
      systemLog_('ERROR', wroteEvidence ? 'SKILLS SUBMIT FAILED AFTER WRITE' : 'SKILLS SUBMIT FAILED',
        key + ' | ' + err);
      throw err;
    }
  });
  } catch (lockErr) {
    // v20.8.1 (Phase 3c T1): as the hub forms do since B-04 (hubLockBusyV20_8_),
    // a skills submission that could not get the lock leaves a durable trace
    // instead of vanishing. Rethrown, so the execution still shows as failed.
    if (/^Could not obtain the script lock for "onSkillsGridSubmitV20"/.test(String(lockErr && lockErr.message))) {
      // Fix-up (review nit): no ledger key when the response ID could not be read.
      formBoundLockBusyV20_8_('skills', responseId ? key : '', formId, responseId, formTitle, lockErr);
    }
    throw lockErr;
  }
}

/** v20.8.1 (Phase 3c T1, T6). A form-bound submission (kind 'skills':
 *  onSkillsGridSubmitV20; 'handover': onHandoverSubmitV19) whose handler could
 *  not get the script lock in 30 s: nothing was processed and no follow-up
 *  ran. Leaves the same trace the hub forms leave (hubLockBusyV20_8_), without
 *  taking the lock:
 *    - a ledger row in state FAILED naming the form and the response ID
 *      (appendRow, one atomic append; a row already there for this key is
 *      left as it is; no row when there is no response ID to key it by),
 *    - an ERROR 'FORM NOT PROCESSED : LOCK BUSY' in 18 SYSTEM LOG,
 *    - the ACTION REQUIRED mail to the Division Chief of Training (sendMail_,
 *      so TEST mode routes it to the test inbox), naming the replay call
 *      (with no response ID, where to find it instead of a call that cannot work).
 *  Nothing is replayed here. Every step is best-effort and independent.
 *  Returns false for a repeat delivery of a response already handled
 *  (nothing lost), true when the loss was recorded. */
function formBoundLockBusyV20_8_(kind, key, formId, responseId, formTitle, err) {
  var existing = 0, existingState = '';
  try {
    existing = key ? ledgerFindV20_1_(key) : 0;
    if (existing) {
      var lt = readTableV20_1_(TAB.LEDGER, 4);
      existingState = String(lt.sheet.getRange(existing, lt.col['STATE'] + 1).getValue() || '');
    }
  } catch (e1) {}
  if (existing && /^(PROCESSED|RECONCILED|SKIPPED_DUPLICATE|SKIPPED_OWNED)$/.test(existingState)) {
    // A repeat delivery of a response that was already handled. Nothing lost.
    systemLog_('WARN', 'DUPLICATE FORM EVENT : LOCK BUSY', key + ' already ' + existingState);
    return false;
  }
  var handover = kind === 'handover';
  var replay = responseId ? 'replayResponseV20_1("' + formId + '","' + responseId + '")'
    : 'replayResponseV20_1("' + formId + '", <its response ID>), once the response is found (its ID could not be read' +
      (handover ? '' : '; ingestionExceptionReportV20_1 lists each skills response with no ledger row, with the call') + ')';
  var notDone = handover
    ? 'No handover card was sent and nothing was written to ' + TAB.ACCESS + '.'
    : 'Nothing was written to ' + TAB.SKILL_EVIDENCE + ' and no follow-up ran.';
  var detail = 'LOCK BUSY : not processed. ' + notDone + ' Reprocess with ' + replay + '.';
  // The same accepted race as hubLockBusyV20_8_: this append is not under the
  // lock. If it is lost, the ERROR and the mail below still record the loss,
  // and a skills response stays listed as NOT IN LEDGER by
  // reconcileIngestionV20_1, ingestionExceptionReportV20_1 and the health check.
  try {
    if (key && !existing) {
      var t = readTableV20_1_(TAB.LEDGER, 4);
      if (t.ok) {
        var obj = { 'LEDGER KEY': key, 'FORM ID': formId || '', 'RESPONSE ID': responseId || '',
          'FORM TITLE': formTitle || '', 'KIND': kind, 'RECEIVED AT': new Date(), 'STATE': 'FAILED',
          'DETAIL': detail, 'EVENTS WRITTEN': '', 'PROCESSED AT': new Date(), 'WRITER VERSION': SCEMS_WRITER_VERSION };
        t.sheet.appendRow(t.headers.map(function (h) {
          var k = String(h || '').toUpperCase();
          return obj[k] === undefined ? '' : sanitizeCellV20_1_(obj[k]);
        }));
      }
    }
  } catch (e2) { Logger.log('ledger write failed: ' + e2); }
  systemLog_('ERROR', 'FORM NOT PROCESSED : LOCK BUSY', kind + ' | "' + (formTitle || '(unknown form)') +
    '" response ' + (responseId || '?') + ' | ' + (key || '(no ledger key)') + ' | ' + err);
  try {
    sendMail_(CONFIG.TCO_EMAIL,
      'ACTION REQUIRED : Form Submission Not Processed : ' + (formTitle || kind),
      'A form submission arrived while the tracker was busy, and it could not be processed.\n\n' +
      'Form        : ' + (formTitle || '(unknown)') + '  [' + kind + ']\n' +
      'Response ID : ' + (responseId || '(unknown)') + '\n' +
      'Ledger key  : ' + (key ? key + '  (state FAILED on 91 INGESTION LEDGER)' : '(none: no response ID)') + '\n\n' +
      (handover
        ? notDone + ' Reprocessing it sends the card then, after the same identity and scope checks.\n\n'
        : notDone + ' No rejection notice and no unsafe-outcome alert was sent for it. ' +
          'Reprocessing it sends any of those then.\n\n') +
      'To reprocess it, run from the script editor:\n   ' + replay + '\n' +
      (handover ? 'It sends nothing when the card for this response was already delivered.'
                : 'It writes nothing when the evidence for this response is already on ' + TAB.SKILL_EVIDENCE + '.'));
  } catch (e3) { systemLog_('ERROR', 'LOCK-BUSY NOTICE NOT SENT', String(e3)); }
  return true;
}

/** Legacy single-skill handler name, retained because old references may
 *  exist. It no longer writes anything: combined-form submissions are
 *  owned by onSkillsGridSubmitV20, and the hub router defers to it. */
function handleSkillQuickLogV19_(vals, e) {
  systemLog_('WARN', 'LEGACY SKILL HANDLER CALLED',
    'handleSkillQuickLogV19_ is retired; skills ingestion is owned by onSkillsGridSubmitV20. No row written.');
}

/* ---------------------------------------------------------------- *
 *  Read-only skills verification (part of the release controls)
 * ---------------------------------------------------------------- */

/** READ-ONLY: form scope, evidence rules, idempotency wiring, provenance
 *  coverage, and queue agreement. Writes nothing anywhere. */
function verifySkillsV20_1() {
  var deny8 = editorOnlyV20_8_('verifySkillsV20_1'); if (deny8) return deny8;
  var L = ['SKILLS VERIFICATION — READ ONLY', ''];

  L.push(verifyLevelFormsV20_1());
  L.push('');

  var t = readTableV20_1_(TAB.SKILL_EVIDENCE, 4);
  if (!t.ok) { L.push('Evidence log missing.'); return L.join('\n'); }
  var total = 0, withRespId = 0, accepted = 0, rejected = 0, legacy = 0, missingProv = 0;
  var hasRespCol = t.col['SOURCE RESPONSE ID'] !== undefined;
  t.rows.forEach(function (r) {
    var id = String(r[t.col['EVENT ID']] || '');
    if (!id) return;
    total++;
    var vr = String(r[t.col['VALIDATION RESULT']] || '');
    if (vr === EV_ACCEPTED_V19) accepted++;
    else if (vr.indexOf('REJECTED') === 0) rejected++;
    else if (vr.indexOf('LEGACY') === 0) legacy++;
    if (hasRespCol && String(r[t.col['SOURCE RESPONSE ID']] || '')) withRespId++;
    else if (hasRespCol && id.indexOf('LEGACY') !== 0) missingProv++;
  });
  L.push('Evidence events: ' + total + ' (' + accepted + ' accepted, ' + rejected +
         ' rejected, ' + legacy + ' legacy-review)');
  L.push(hasRespCol
    ? 'Response-ID provenance: ' + withRespId + ' of ' + total +
      ' (' + missingProv + ' pre-v20.1 rows lack it; historical, listed by the audit)'
    : 'PROVENANCE COLUMNS NOT PRESENT — run previewMigrationV20_1() / applyMigrationV20_1(). The v20.1 writer will refuse to write until they exist.');

  var ledger = readTableV20_1_(TAB.LEDGER, 4);
  L.push(ledger.ok ? 'Ingestion ledger present.' : 'Ingestion ledger NOT present (pre-migration).');

  var q = readTableV20_1_(TAB.SKILL_VALIDATION, 4);
  var so = readTableV20_1_(TAB.SKILL_SIGNOFF, 4);
  if (q.ok && so.ok) {
    var openN = 0, recordedN = 0, strandedN = 0;
    q.rows.forEach(function (r) {
      if (!String(r[q.col['TRAINEE']] || '').trim()) return;
      var st = String(r[q.col['RECORD STATUS']] || '');
      if (st === 'OPEN') {
        openN++;
        if (String(r[q.col['DECISION']] || '').trim()) strandedN++;
      }
      if (st === 'RECORDED') recordedN++;
    });
    var soN = so.rows.filter(function (r) { return String(r[so.col['DECISION ID']] || ''); }).length;
    L.push('Queue: ' + openN + ' open (' + strandedN + ' stranded with decisions filled), ' +
           recordedN + ' recorded. Sign-off log: ' + soN + ' decisions.');
    if (strandedN) L.push('  → stranded rows require the previewed migration in 50_decisions, not a re-click.');
  }

  var triggers = ScriptApp.getProjectTriggers().map(function (tr) { return tr.getHandlerFunction(); });
  ['onSkillsGridSubmitV20', 'onHubFormSubmit'].forEach(function (h) {
    L.push('Trigger handler "' + h + '": ' +
      (triggers.indexOf(h) >= 0 ? 'wired' : 'NOT WIRED'));
  });

  var msg = L.join('\n');
  Logger.log(msg);
  return msg;
}

/* Legacy menu names → safe no-ops (pattern retained from v19.0.4). */
function buildSkillsSystem() {
  var deny8 = editorOnlyV20_8_('buildSkillsSystem'); if (deny8) return deny8;
  return installSkillsV19();
}

function recordSkillDirectV20_1() {
  if (!gateV20_2_('RECORD WITNESSED SKILL')) return;
  var ui = SpreadsheetApp.getUi();
  // v20.8 (Phase 3b TR2): the sign-off is recorded in the name Google gives
  // this session, or not at all. There is no default decider: a hard-coded
  // name here credited a permanent sign-off to a person who was not asked.
  var decider = sessionEmailV20_1_();
  if (!decider) { ui.alert(noSessionIdentityMessageV20_8_('sign-off')); return; }

  var r1 = ui.prompt('Record a skill (1 of 4)',
    'Trainee name as shown on 01 TRAINEE MASTER:', ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  var resolved = resolveTraineeV20_1_(String(r1.getResponseText() || '').trim());
  if (!resolved.ok || !resolved.record) {
    ui.alert('Could not resolve that trainee: ' + resolved.reason +
      (resolved.ambiguous && resolved.ambiguous.length
        ? '\nCandidates: ' + resolved.ambiguous.join(', ') : ''));
    return;
  }
  var rec = resolved.record;
  if (rec.closed) { ui.alert(rec.name + ' is closed/released. Nothing recorded.'); return; }
  // Round 8b cleanup (F1): the write guard, before anything is asked or written.
  var hold8 = masterStatusWriteHoldV20_8_(rec.name);
  if (hold8) { ui.alert(rec.name + ' : nothing recorded. ' + hold8.reason); return; }

  var all = catalogObjectsV19_(false);
  var pool = all.filter(function (c) { return skillApplicableV19_(c, rec.level); });
  if (!pool.length) pool = all; // unknown level string: offer the whole approved catalog

  var r2 = ui.prompt('Record a skill (2 of 4)',
    rec.name + ' (' + rec.level + ')\n\nSkill name or SKILL ID (example SK-EMT-014):',
    ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  var wanted = String(r2.getResponseText() || '').trim();
  if (!wanted) return;

  var chosen = null;
  var wantedId = wanted.toUpperCase();
  var wantedName = normalizeSkillNameV19_(wanted);
  pool.forEach(function (c) {
    if (c.id.toUpperCase() === wantedId) chosen = c;
  });
  if (!chosen) {
    pool.forEach(function (c) {
      if (normalizeSkillNameV19_(c.skill) === wantedName) chosen = c;
    });
  }
  if (!chosen) {
    var hits = pool.filter(function (c) {
      return normalizeSkillNameV19_(c.skill).indexOf(wantedName) >= 0;
    });
    if (hits.length === 1) {
      chosen = hits[0];
    } else if (hits.length > 1 && hits.length <= 8) {
      var listing = hits.map(function (c, i) {
        return (i + 1) + ' = ' + c.skill + '  (' + c.id + ')'; }).join('\n');
      var r2b = ui.prompt('Which one?',
        '"' + wanted + '" matches ' + hits.length + ' skills.\nType the number:\n\n' + listing,
        ui.ButtonSet.OK_CANCEL);
      if (r2b.getSelectedButton() !== ui.Button.OK) return;
      var pick = parseInt(String(r2b.getResponseText() || '').trim(), 10);
      if (pick >= 1 && pick <= hits.length) chosen = hits[pick - 1];
    } else if (hits.length > 8) {
      ui.alert('"' + wanted + '" matches ' + hits.length + ' skills — be more specific.\n\nFirst few:\n' +
        hits.slice(0, 10).map(function (c) { return '  ' + c.skill + ' (' + c.id + ')'; }).join('\n'));
      return;
    }
  }
  if (!chosen) {
    ui.alert('No approved skill matched "' + wanted + '" for ' + rec.level + '.\n\nExamples from the catalog:\n' +
      pool.slice(0, 12).map(function (c) { return '  ' + c.skill + ' (' + c.id + ')'; }).join('\n') +
      (pool.length > 12 ? '\n  …and ' + (pool.length - 12) + ' more on 15 SKILL CATALOG' : ''));
    return;
  }

  var r3 = ui.prompt('Record a skill (3 of 4)',
    'Date you observed it (example 8/14/2026).\nLeave BLANK for today:', ui.ButtonSet.OK_CANCEL);
  if (r3.getSelectedButton() !== ui.Button.OK) return;
  var dText = String(r3.getResponseText() || '').trim();
  var when = dText ? parseDateSafeV20_1_(dText) : new Date();
  if (!when) { ui.alert('Could not read that date. Nothing recorded. Try 8/14/2026.'); return; }

  // v20.8 (Phase 3b TR2; R8, SPEC-v20.2 #3): the reason is typed by the person
  // signing, never filled in. A blank answer used to write a permanent Approve
  // sign-off with a canned reason.
  var r4 = ui.prompt('Record a skill (4 of 4)',
    'Why is this competency signed off? Type the reason (required).\n' +
    'It becomes the official reason on a permanent record, in your name.',
    ui.ButtonSet.OK_CANCEL);
  if (r4.getSelectedButton() !== ui.Button.OK) return;
  var rationale = String(r4.getResponseText() || '').trim();
  if (!rationale) { ui.alert('Type the reason. Nothing was written.'); return; }
  // v20.8.1 (Phase 3c T4): the reason standard on the typed words, before the
  // tracker's own [direct entry] tag is added and before anything is written.
  // Fix round 9b-2 (RV9B-2): a tracker tag typed into the reason is not
  // counted here either, as at the single writer, so a reason it will refuse
  // never leaves an OPEN row on 20.
  var problem8 = trackerReasonProblemV20_8_(rationale);
  if (problem8) { ui.alert('Not recorded: ' + problem8 + '.\n\nNothing was written.'); return; }
  if (rationale.indexOf(DIRECT_ENTRY_TAG_V20_8) < 0) rationale += ' ' + DIRECT_ENTRY_TAG_V20_8;

  // honest duplicate check across the whole sign-off log, IDs or not
  var idx = signoffIndexV20_1_();
  var already = idx.rows.filter(function (a) {
    return normalizeNameV20_1_(a.trainee) === normalizeNameV20_1_(rec.name) &&
           a.skillId === chosen.id && a.decision === 'Approve sign-off';
  });
  if (already.length) {
    var warn = rec.name + ' already has an Approve sign-off for ' + chosen.skill +
      ' (' + already[0].decisionId + (already[0].decisionDate ? ', ' + dateKeyV20_1_(already[0].decisionDate) : '') +
      ').\n\nRecord another one anyway?';
    if (ui.alert('Already signed off', warn, ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) {
      return;
    }
  }

  var confirmMsg = rec.name + ' (' + rec.level + ')\n' + chosen.skill + '  [' + chosen.id + ']' +
    '\n\nApprove sign-off\nObserved : ' + dateKeyV20_1_(when) +
    '\nDecided by : ' + decider + '\nRationale : ' + rationale +
    '\n\nThis writes a permanent record. Proceed?';
  if (ui.alert('Confirm', confirmMsg, ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) return;

  var qr = newIdV20_1_('QR');
  // v20.8 (round 6 TR34): the queue row is appended under the script lock.
  withScriptLockV20_1_('recordSkillDirect', 30000, function () {
    appendRowsHeaderMappedV20_1_(TAB.SKILL_VALIDATION, 4, [{
      'TRAINEE': rec.name, 'SKILL': chosen.skill, 'SKILL ID': chosen.id,
      'DECISION': 'Approve sign-off', 'DECIDED BY': decider, 'DECISION DATE': when,
      'RATIONALE': rationale, 'RECORD STATUS': 'OPEN', 'REQUEST ID': qr
    }], ['TRAINEE', 'SKILL', 'SKILL ID', 'RECORD STATUS', 'REQUEST ID']);
  });

  var t = queueTableV20_1_(), rowNum = 0;
  if (t.ok) {
    t.rows.forEach(function (r, i) {
      if (String(r[t.col['REQUEST ID']] || '').trim() === qr) rowNum = t.firstDataRow + i;
    });
  }
  if (!rowNum) {
    ui.alert('The request row was created (' + qr + ') but could not be found again — ' +
      'nothing recorded yet. Tell Claude; nothing is lost.');
    return;
  }
  var out = recordDecisionForRowV20_1_(rowNum);
  var homeNote = '';
  try { refreshHomeNowV20_1_(); homeNote = '\nHOME page updated.'; } catch (eH) {}
  ui.alert(out + homeNote);
}
