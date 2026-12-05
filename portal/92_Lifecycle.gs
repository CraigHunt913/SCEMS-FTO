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
  if (reasonVisibleLengthV1_(why) < 8) {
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
  if (reasonVisibleLengthV1_(why) < 8) {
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
  if (reasonVisibleLengthV1_(why) < 8) {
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
  // Phase 3c P6: appendRow, which Sheets does in one step. The tracker appends
  // to this tab too; reading getLastRow() and then writing the row after it
  // is two steps, and a row the tracker appended in between was overwritten.
  sh.appendRow(row);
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
      // Phase 3c P6: appendRow (one step), as above - the tracker's close
      // appends to 17 TRAINEE ARCHIVE as well.
      sh.appendRow(row);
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
