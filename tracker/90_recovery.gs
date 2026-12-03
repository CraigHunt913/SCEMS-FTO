/**
 * SCEMS Field Training Tracker — 90_recovery
 *
 * Run-once tools for when something went wrong: phantoms, lost responses,
 * backfills.
 *
 *
 * What the blocks these came from used to say, kept because for several
 * of them it is the only record of why they exist:
 *
 *   SCEMS v20.1.0h ADD-ON : phantom repair
 *   SCEMS v20.1.0h ADD-ON : replay the restore-eaten responses
 *   SCEMS v20.1.0h ADD-ON : hub backfill (recovered shift evals)
 *   SCEMS v20.1.0h ADD-ON : backfill cleanup + matcher fix
 *   Catching up the responses that arrived while nothing was listening
 */

/** (internal) the same phantom test the reconciler uses. */
function phantomRowsV20_1_() {
  var t = queueTableV20_1_();
  var idx = signoffIndexV20_1_();
  var out = [];
  if (!t.ok || !idx.ok) return out;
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
    if ((idx.byPair[pairKey] || []).some(function (a) { return a.decision === decision; })) return;
    out.push({
      row: t.firstDataRow + i,
      requestId: requestId,   // round 6c TR49
      trainee: trainee,
      skill: String(r[t.col['SKILL']] || '').slice(0, 35),
      decision: decision,
      status: status,
      complete: !!(decision && String(r[t.col['DECIDED BY']] || '').trim() &&
                   parseDateSafeV20_1_(r[t.col['DECISION DATE']]) &&
                   String(r[t.col['RATIONALE']] || '').trim())
    });
  });
  return out;
}

/** READ-ONLY preview: what would be repaired, trainee by trainee. */
function previewPhantomRepairV20_1() {
  var deny8 = editorOnlyV20_8_('previewPhantomRepairV20_1'); if (deny8) return deny8;
  var list = phantomRowsV20_1_();
  var L = ['PHANTOM REPAIR PREVIEW — READ ONLY. Nothing was written.', ''];
  if (!list.length) {
    L.push('No phantoms. The queue and the sign-off log agree.');
  } else {
    var byTrainee = {};
    list.forEach(function (p) {
      if (!byTrainee[p.trainee]) byTrainee[p.trainee] = [];
      byTrainee[p.trainee].push(p);
    });
    Object.keys(byTrainee).forEach(function (name) {
      L.push(name + ' : ' + byTrainee[name].length + ' row(s)');
      byTrainee[name].forEach(function (p) {
        L.push('   row ' + p.row + ' | ' + p.skill + ' | ' + (p.decision || '(no decision)') +
               ' | ' + (p.complete ? 'will be recorded with its original details'
                                   : 'MISSING DETAILS — will be left OPEN for you to finish'));
      });
    });
    L.push('');
    L.push(list.length + ' phantom(s). Apply with fixPhantomsNowV20_1("FIX PHANTOMS").');
    L.push('Each recorded row keeps its ORIGINAL decider, date, and rationale, tagged [migrated v20.1].');
  }
  var msg = L.join('\n');
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg.slice(0, 1400)); } catch (e) {}
  return msg;
}

/** APPLY: reopen the phantoms, then record them through the validated
 *  stranded-decision path (closed trainees included). Token-gated. */
function fixPhantomsNowV20_1(confirmToken) {
  var deny8 = editorOnlyV20_8_('fixPhantomsNowV20_1'); if (deny8) return deny8;
  if (confirmToken !== 'FIX PHANTOMS') {
    return 'Not run. Review previewPhantomRepairV20_1(), then call fixPhantomsNowV20_1("FIX PHANTOMS").';
  }
  var list = phantomRowsV20_1_();
  if (!list.length) return 'No phantoms to fix. The queue and the sign-off log agree.';
  // Reopen under the lock, then RELEASE it before recording: the recorder
  // takes its own lock per row, and the lock wrapper refuses to nest.
  // v20.8 (round 6 TR34): the phantom rows are found again under the lock; the
  // list above was read before it, and a re-sort since then moves rows.
  var reopened = withScriptLockV20_1_('fixPhantomsReopen', 60000, function () {
    list = phantomRowsV20_1_();
    var t = queueTableV20_1_();
    var n = 0;
    list.forEach(function (p) {
      t.sheet.getRange(p.row, t.col['RECORD STATUS'] + 1).setValue('OPEN');
      n++;
    });
    return n;
  });
  systemLog_('WARN', 'PHANTOM ROWS REOPENED',
    reopened + ' row(s) reopened for validated re-recording (statuses had no records behind them)');
  var recordResult = applyStrandedDecisionsV20_1('RECORD STRANDED', 'INCLUDE CLOSED');
  var after = phantomRowsV20_1_();
  var stillOpen = list.length - (list.filter(function (p) { return p.complete; }).length);
  // round 6c TR49: a complete row it reopened that the stranded run did not
  // record (its lock was busy, or the row failed) is OPEN now, so it is no
  // longer a phantom and running this again finds nothing; say what records it.
  var notRecorded = reopenedNotRecordedV20_8_(list);
  var msg = 'PHANTOM REPAIR COMPLETE\n\nReopened : ' + reopened +
    '\nStill needing details from you (left OPEN on tab 20) : ' + stillOpen +
    '\nPhantoms remaining after repair : ' + after.length +
    (notRecorded ? '\nReopened but not recorded: ' + notRecorded +
      '. Run applyStrandedDecisionsV20_1("RECORD STRANDED", "INCLUDE CLOSED") to record them.' : '') +
    '\n\n' + recordResult +
    '\n\nRun reconcileDecisionsV20() to confirm PHANTOM : 0.';
  try { refreshHomeNowV20_1_(); } catch (eH) {}
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg.slice(0, 1400)); } catch (e) {}
  return msg;
}

/** v20.8 (round 6c TR49). READ-ONLY. How many of the phantom rows `list`
 *  (phantomRowsV20_1_, read when they were reopened) had all their details and
 *  are still OPEN on tab 20 with no record on 21 of that REQUEST ID and
 *  decision: reopened, then not recorded by the stranded run. */
function reopenedNotRecordedV20_8_(list) {
  try {
    var t = queueTableV20_1_(), idx = signoffIndexV20_1_();
    if (!t.ok || !idx.ok || t.col['REQUEST ID'] === undefined) return 0;
    var open = {};
    t.rows.forEach(function (r) {
      if (String(r[t.col['RECORD STATUS']] || '').trim() === 'OPEN') open[String(r[t.col['REQUEST ID']] || '').trim()] = true;
    });
    return list.filter(function (p) {
      return p.complete && p.requestId && open[p.requestId] &&
        !(idx.byRequestId[p.requestId] || []).some(function (a) { return a.decision === p.decision; });
    }).length;
  } catch (e) { return 0; }
}

/** One-click runner for the phantom repair (token baked in). */
function stepD_fixPhantoms() {
  var deny8 = editorOnlyV20_8_('stepD_fixPhantoms'); if (deny8) return deny8;
  Logger.log(fixPhantomsNowV20_1('FIX PHANTOMS'));
}

/** One-click runner: replay everything lost since the restore point. */
function stepE_replayLostResponses() {
  var deny8 = editorOnlyV20_8_('stepE_replayLostResponses'); if (deny8) return deny8;
  Logger.log(replayMissingSinceV20_1_('8/5/2026'));
}

/** Recovers form submissions that never reached the evidence log.
 *
 *  The case this exists for: a form declared owned by a form-bound trigger
 *  that never had one. onHubFormSubmit refused those submissions and wrote
 *  SKIPPED_OWNED to the ledger — "handled by the form-bound trigger" — for a
 *  handler that did not exist, so the loss looked like a successful handoff.
 *
 *  Safe to run, and safe to run twice: evidence rows carry SOURCE RESPONSE
 *  ID, so a response already expanded is detected and skipped rather than
 *  duplicated. Defaults to every response ever, because the point is to find
 *  what was missed, not to guess when. */
function recoverLostSubmissionsV20_2() {
  if (!gateV20_2_('WORK QUEUE')) return;
  var ui = null;
  try { ui = SpreadsheetApp.getUi(); } catch (e) {}

  var unbound = [];
  try {
    var bound = {};
    ScriptApp.getProjectTriggers().forEach(function (t) {
      var src = ''; try { src = String(t.getTriggerSourceId() || ''); } catch (e2) {}
      if (src) bound[src] = true;
    });
    formBoundTriggerPlanV20_2_().forEach(function (p) {
      var f = getStoredFormV19_(p.title);
      if (f && !bound[f.getId()]) unbound.push(p.title);
    });
  } catch (e3) {}

  var cutoff = '';
  if (ui) {
    var warn = 'RECOVER LOST SUBMISSIONS\n\n' +
      (unbound.length
        ? 'STILL UNBOUND: ' + unbound.join(', ') + '\nRun repairAllTriggersNow() first, or ' +
          'new submissions keep going missing.\n\n'
        : 'Every live form currently has a trigger bound.\n\n') +
      'This re-runs skills and handover responses that never reached the ' +
      'evidence log. Responses already recorded are detected by their ' +
      'response ID and skipped, so nothing is duplicated.\n\n' +
      'Continue?';
    if (ui.alert('Recover lost submissions', warn, ui.ButtonSet.OK_CANCEL) !== ui.Button.OK) {
      return 'Cancelled. Nothing was replayed.';
    }
    var r = ui.prompt('Recover lost submissions',
      'Earliest submission date to consider.\n\n' +
      'Leave BLANK for every response ever — that is the right answer unless ' +
      'you know the loss started on a particular day.',
      ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) return 'Cancelled. Nothing was replayed.';
    cutoff = String(r.getResponseText() || '').trim();
  }

  var msg = replayMissingSinceV20_1_(cutoff);
  if (unbound.length) {
    msg += '\n\nWARNING: ' + unbound.join(', ') + ' still has no trigger bound. ' +
           'Run repairAllTriggersNow() or this will happen again.';
  }
  Logger.log(msg);
  if (ui) ui.alert(msg.slice(0, 1400));
  return msg;
}

function replayMissingSinceV20_1_(cutoffText) {
  // v20.2: a blank cutoff now means "every response, however old", instead of
  // being an error. The old caller hardcoded 8/5/2026, which silently skipped
  // anything earlier as skippedOld — including the combined skills form's
  // oldest submissions, since that form predates the cutoff. A recovery tool
  // that quietly declines to look at the very responses it exists to find is
  // worse than no tool.
  var noCutoff = !String(cutoffText || '').trim();
  var cutoff = noCutoff ? null : parseDateSafeV20_1_(cutoffText);
  if (!noCutoff && !cutoff) return 'Unreadable cutoff date: ' + cutoffText;

  var ledger = readTableV20_1_(TAB.LEDGER, 4);
  var inLedger = {};
  if (ledger.ok) {
    ledger.rows.forEach(function (r) {
      var rid = String(r[ledger.col['RESPONSE ID']] || '').trim();
      if (rid) inLedger[rid] = true;
    });
  }

  var ev = readTableV20_1_(TAB.SKILL_EVIDENCE, 4);
  var inEvidence = {};
  if (ev.ok && ev.col['SOURCE RESPONSE ID'] !== undefined) {
    ev.rows.forEach(function (r) {
      var rid = String(r[ev.col['SOURCE RESPONSE ID']] || '').trim();
      if (rid) inEvidence[rid] = true;
    });
  }

  var owned = formTitlesOwnedByFormTriggersV20_1_();
  var out = [], replayed = 0, failed = 0;
  var skippedOld = 0, skippedLedger = 0, skippedEvidence = 0;
  var hist8 = historicalAckGapsV20_8_(ledger), histItems = [];     // Phase 3b TR4

  storedFormIdsV20_1_().forEach(function (id) {
    var f, title;
    try { f = FormApp.openById(id); title = String(f.getTitle() || '').trim(); }
    catch (e) { out.push('UNREADABLE form ' + id + ' : ' + e); return; }
    if (owned.indexOf(title) < 0) return; // hub-owned forms are lane two
    f.getResponses().forEach(function (resp) {
      var rid = resp.getId();
      var when = resp.getTimestamp();
      // v20.8 (Phase 3b TR4): held only as a historical acknowledgement, with
      // no evidence: listed for a person, never replayed from here.
      // TR16 (round 3): checked before the cutoff, so it is listed whatever the
      // cutoff. The HIST- rows were written for responses before 8/5/2026, the
      // very cutoff stepE_replayLostResponses passes, and "their data survived
      // inside the restored sheets" is exactly what TR4 found false for them.
      if (inLedger[rid]) {
        var hk = hist8.kind(resp, title);
        if (hk) { histItems.push({ formId: id, title: title, rid: String(rid), when: when, kind: hk }); return; }
      }
      if (cutoff && when && when.getTime() < cutoff.getTime()) { skippedOld++; return; }
      if (inLedger[rid]) { skippedLedger++; return; }
      if (inEvidence[rid]) {
        skippedEvidence++;
        out.push('SKIP ' + title + ' ' + (when ? dateKeyV20_1_(when) : '(no date)') +
                 ' : evidence already on tab 19 (' + rid.slice(0, 18) + '…)');
        return;
      }
      try {
        out.push('REPLAY ' + title + ' ' + (when ? dateKeyV20_1_(when) : '(no date)') +
                 ' : ' + replayResponseV20_1(id, rid));
        replayed++;
      } catch (e2) {
        failed++;
        out.push('FAILED ' + title + ' ' + (when ? dateKeyV20_1_(when) : '(no date)') + ' ' +
                 rid.slice(0, 18) + '… : ' + e2);
      }
    });
  });

  try { refreshHomeNowV20_1_(); } catch (eH) {}
  var msg = 'LOST-RESPONSE REPLAY — skills + handover forms, ' +
    (cutoff ? 'submitted on/after ' + dateKeyV20_1_(cutoff) : 'ALL responses, no date cutoff') + '\n\n' +
    'Replayed : ' + replayed +
    '\nFailed : ' + failed +
    '\nSkipped, submitted before the cutoff (their data survived inside the restored sheets) : ' + skippedOld +
    '\nSkipped, already in the ledger : ' + skippedLedger +
    '\nSkipped, evidence already present on tab 19 : ' + skippedEvidence +
    '\nNot replayed, ' + HIST_NO_EVIDENCE_PHRASE_V20_8 + ' : ' + histItems.length +
    (out.length ? '\n\n' + out.join('\n') : '') +
    (histItems.length ? '\n\nHISTORICAL RESPONSES (the ledger holds only a HIST- row, RECONCILED; no row on ' +
      'tab 19 carries the response ID). Not replayed:\n' + historicalAckLinesV20_8_(histItems, '  ').join('\n') : '') +
    '\n\nNext: the hub-form lane (shift evals, reflections, concerns, decision records).';
  systemLog_('WARN', 'LOST RESPONSES REPLAYED',
    replayed + ' replayed, ' + failed + ' failed, cutoff ' +
    (cutoff ? dateKeyV20_1_(cutoff) : 'none'));
  Logger.log(msg);
  return msg;
}

/** One-click: backfill the recovered shift evals. Auto-finds the largest
 *  eval-classified response tab, so relink renumbering never breaks it. */
function stepF_backfillEvals() {
  var deny8 = editorOnlyV20_8_('stepF_backfillEvals'); if (deny8) return deny8;
  var best = null, bestRows = 0;
  ss().getSheets().forEach(function (sh) {
    if (sh.getName().replace(/[_\s]/g, ' ').toLowerCase().indexOf('form responses') !== 0 &&
        sh.getName().replace(/[_\s]/g, '').toLowerCase().indexOf('formresponses') !== 0) return;
    var kind = '';
    try { kind = classifySheetEventV20_1_(sh); } catch (e) {}
    if (kind !== 'eval') return;
    var n = Math.max(sh.getLastRow() - 1, 0);
    if (n > bestRows) { best = sh; bestRows = n; }
  });
  if (!best) { Logger.log('No eval-classified Form Responses tab found.'); return; }
  Logger.log('Using "' + best.getName() + '" (' + bestRows + ' data rows).');
  Logger.log(backfillHubTabV20_1(best.getName()));
}

/** Auto-find the fullest eval response tab and backfill it. */
function stepH_backfillNewestEvals() {
  var deny8 = editorOnlyV20_8_('stepH_backfillNewestEvals'); if (deny8) return deny8;
  var best = null, bestRows = 0;
  ss().getSheets().forEach(function (sh) {
    var kind = '';
    try { kind = classifySheetEventV20_1_(sh); } catch (e) {}
    if (kind !== 'eval') return;
    if (sh.getName() === TAB.EVAL) return; // never treat the mirror as a source
    var n = Math.max(sh.getLastRow() - 1, 0);
    if (n > bestRows) { best = sh; bestRows = n; }
  });
  if (!best) { Logger.log('No eval-headed response tab found. Run stepG_fixEvalLink.'); return; }
  Logger.log('Using "' + best.getName() + '" — ' + bestRows + ' data row(s).' +
    (bestRows < 20 ? '  ← fewer than the 23 the form holds: run stepG_fixEvalLink, wait ONE minute, then run this again.' : ''));
  Logger.log(backfillHubTabV20_1(best.getName()));
}

/** Diagnose and force-fix the eval form's spreadsheet link. */
function stepG_fixEvalLink() {
  var deny8 = editorOnlyV20_8_('stepG_fixEvalLink'); if (deny8) return deny8;
  var out = [];
  var evalId = '';
  storedFormIdsV20_1_().forEach(function (id) {
    try {
      if (String(FormApp.openById(id).getTitle() || '').trim() === FORM_TITLES.EVAL) evalId = id;
    } catch (e) {}
  });
  if (!evalId) { Logger.log('Stored eval form not found. Run rebuildFormIdsNow, then this again.'); return; }
  var f = FormApp.openById(evalId);
  out.push('Real form : "' + f.getTitle() + '" | ' + f.getResponses().length + ' response(s) at the source');
  var dest = '';
  try { dest = f.getDestinationId(); } catch (e) {}
  out.push('Link before : ' + (dest ? (dest === ss().getId() ? 'this spreadsheet' : 'A DIFFERENT FILE (' + dest + ')') : '(not linked)'));

  var before = {};
  ss().getSheets().forEach(function (sh) { before[sh.getName()] = true; });
  try { f.removeDestination(); } catch (e) {}
  f.setDestination(FormApp.DestinationType.SPREADSHEET, ss().getId());
  SpreadsheetApp.flush();
  Utilities.sleep(8000); // give the response sync a moment to land

  var fresh = '';
  ss().getSheets().forEach(function (sh) { if (!before[sh.getName()]) fresh = sh.getName(); });
  if (fresh) {
    var n = Math.max(ss().getSheetByName(fresh).getLastRow() - 1, 0);
    out.push('Relinked. New tab : "' + fresh + '" with ' + n + ' data row(s) so far.');
    out.push(n >= 1 ? 'Now run stepH_backfillNewestEvals.'
                    : 'Rows still syncing — wait ONE minute, then run stepH_backfillNewestEvals.');
  } else {
    out.push('Relinked; the new tab has not appeared yet. Wait ONE minute, then run stepH_backfillNewestEvals.');
  }
  systemLog_('WARN', 'EVAL FORM RELINKED', out.join(' | ').slice(0, 400));
  Logger.log(out.join('\n'));
}

/** Check and fix every stored form's delivery address. */
function stepI_fixAllFormLinks() {
  var deny8 = editorOnlyV20_8_('stepI_fixAllFormLinks'); if (deny8) return deny8;
  var liveId = ss().getId();
  var out = [], relinked = 0;
  storedFormIdsV20_1_().forEach(function (id) {
    var f, title = '', n = 0;
    try {
      f = FormApp.openById(id);
      title = String(f.getTitle() || '').trim();
      n = f.getResponses().length;
    } catch (e) { out.push('UNREADABLE form ' + id + ' : ' + e); return; }
    var dest = '';
    try { dest = f.getDestinationId(); } catch (e2) {}
    if (dest === liveId) {
      out.push('OK        ' + title + ' (' + n + ' responses) → this file');
      return;
    }
    out.push((dest ? 'WRONG FILE' : 'UNLINKED ') + ' ' + title + ' (' + n + ' responses)' +
             (dest ? ' → was delivering to ' + dest : ''));
    try {
      try { f.removeDestination(); } catch (e3) {}
      f.setDestination(FormApp.DestinationType.SPREADSHEET, liveId);
      relinked++;
      out.push('           RELINKED to this file — full history will land in a fresh tab.');
    } catch (e4) {
      out.push('           RELINK FAILED : ' + e4);
    }
  });
  var msg = 'FORM DELIVERY SWEEP\n\n' + out.join('\n') +
    '\n\n' + relinked + ' form(s) relinked.' +
    (relinked ? ' Wait ONE minute for the response history to land, then run stepJ_backfillAllHubTabs.'
              : ' Every form already delivers here. Nothing to backfill beyond what stepH handled.');
  systemLog_('WARN', 'FORM LINK SWEEP', relinked + ' relinked');
  Logger.log(msg);
  return msg;
}

/** Backfill every hub form kind from its fullest response tab. */
function stepJ_backfillAllHubTabs() {
  var deny8 = editorOnlyV20_8_('stepJ_backfillAllHubTabs'); if (deny8) return deny8;
  var mirrors = [TAB.EVAL, TAB.REFLECT, TAB.URGENT, TAB.DECISIONS];
  var best = { eval: null, reflect: null, urgent: null, decision: null };
  ss().getSheets().forEach(function (sh) {
    if (mirrors.indexOf(sh.getName()) >= 0) return; // never read a mirror as a source
    var kind = '';
    try { kind = classifySheetEventV20_1_(sh); } catch (e) {}
    if (!best.hasOwnProperty(kind) || !kind) return;
    var n = Math.max(sh.getLastRow() - 1, 0);
    if (!best[kind] || n > best[kind].rows) best[kind] = { name: sh.getName(), rows: n };
  });
  var out = [];
  Object.keys(best).forEach(function (kind) {
    if (!best[kind] || !best[kind].rows) { out.push(kind + ' : no response tab with data — nothing to do.'); return; }
    out.push('=== ' + kind + ' : "' + best[kind].name + '" (' + best[kind].rows + ' rows) ===');
    out.push(String(backfillHubTabV20_1(best[kind].name)));
  });
  var msg = out.join('\n\n');
  Logger.log(msg);
  return msg;
}

/** Minute-tolerant key: minute bucket + up to two name columns. */
function backfillRowKeysV20_1_(ts, a, b) {
  var m = Math.floor(ts.getTime() / 60000);
  var tail = '|' + String(a || '').trim().toLowerCase().replace(/\s+/g, ' ') +
             '|' + String(b || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return [m + tail, (m - 1) + tail, (m + 1) + tail];
}

/** INTENTIONAL OVERRIDE : hub backfill with the minute-tolerant matcher. */
function backfillHubTabV20_1(tabName) {
  var deny8 = editorOnlyV20_8_('backfillHubTabV20_1'); if (deny8) return deny8;
  var S = ss();
  var src = S.getSheetByName(tabName);
  if (!src) {
    var wantedNorm = String(tabName || '').replace(/[_\s]/g, '').toLowerCase();
    S.getSheets().forEach(function (sh) {
      if (!src && sh.getName().replace(/[_\s]/g, '').toLowerCase() === wantedNorm) src = sh;
    });
  }
  if (!src) return 'Tab "' + tabName + '" not found. Check the exact tab name at the bottom of the spreadsheet.';
  var kind = classifySheetEventV20_1_(src);
  if (!kind || kind === 'skill-combined') {
    return 'Tab "' + src.getName() + '" is not a hub form tab (classified: ' + (kind || 'unknown') + '). Nothing done.';
  }
  var mirrorTab = kind === 'eval' ? TAB.EVAL : kind === 'reflect' ? TAB.REFLECT :
                  kind === 'urgent' ? TAB.URGENT : TAB.DECISIONS;

  // v20.8 (Phase 3b T-N2): a Decision Record is matched on TIMESTAMP, FILED BY
  // and ROLE found by name on both tabs (hubMatchColsV20_8_): with an Email
  // Address column at B, columns B and C are the address and FILED BY, which
  // match nothing on 16, so every response used to be replayed again.
  var mk = hubMirrorKeysV20_8_(kind, mirrorTab);
  var lastRow = src.getLastRow(), lastCol = src.getLastColumn();
  var mc = hubMatchColsV20_8_(kind, src.getRange(1, 1, 1, Math.max(lastCol, 1)).getDisplayValues()[0]);
  if (!mk.ok || !mc) {
    var why = !mc ? '"' + src.getName() + '" has no ' + HUB_MATCH_NAMES_V20_8 + ' column on row 1' : mk.problem;
    systemLog_('WARN', 'HUB TAB BACKFILL REFUSED', src.getName() + ' : ' + why);
    return 'HUB BACKFILL REFUSED : ' + why + ', so the responses already on ' + mirrorTab +
      ' cannot be told apart from the rest. Nothing was processed.';
  }
  var seen = mk.keys;

  if (lastRow < 2) return 'No data rows on "' + src.getName() + '".';
  var disp = src.getRange(2, 1, lastRow - 1, lastCol).getDisplayValues();
  var raw = src.getRange(2, 1, lastRow - 1, lastCol).getValues();

  var processed = 0, skipped = 0, failed = 0, out = [];
  for (var i = 0; i < disp.length; i++) {
    var ts = parseDateSafeV20_1_(raw[i][mc[0]]);
    if (!ts) continue;
    var keys = backfillRowKeysV20_1_(ts, raw[i][mc[1]], raw[i][mc[2]]);
    if (seen[keys[0]] || seen[keys[1]] || seen[keys[2]]) { skipped++; continue; }
    var fake = { range: src.getRange(2 + i, 1, 1, lastCol), values: disp[i], source: S };
    try {
      onHubFormSubmit(fake);
      processed++;
      keys.forEach(function (k) { seen[k] = true; });
      out.push('BACKFILLED ' + dateKeyV20_1_(ts) + ' | ' + String(raw[i][mc[1]] || '').slice(0, 30));
    } catch (e2) { failed++; out.push('FAILED source row ' + (2 + i) + ' : ' + e2); }
  }
  try { refreshHomeNowV20_1_(); } catch (eH) {}
  var msg = 'HUB BACKFILL — "' + src.getName() + '" (' + kind + ')\n\n' +
    'Processed : ' + processed + '\nAlready mirrored (skipped) : ' + skipped +
    '\nFailed : ' + failed + (out.length ? '\n\n' + out.join('\n') : '');
  systemLog_('WARN', 'HUB TAB BACKFILLED',
    src.getName() + ' : ' + processed + ' processed, ' + skipped + ' skipped, ' + failed + ' failed');
  Logger.log(msg);
  return msg;
}

/** (internal) plan the cleanup of eval-mirror echoes and tab-12 duplicates. */
function backfillCleanupPlanV20_1_() {
  var plan = { mirrorDeletes: [], queueCloses: [], notes: [] };

  // ---- tab 02 : the later of any same-minute+FTO+trainee pair is the echo
  var m = getSheetOrNullV20_1_(TAB.EVAL);
  if (m && m.getLastRow() >= 5) {
    var rows = m.getRange(5, 1, m.getLastRow() - 4, 3).getValues();
    var firstByKey = {};
    rows.forEach(function (r, i) {
      var d = parseDateSafeV20_1_(r[0]);
      if (!d) return;
      if (d.getHours() === 0 && d.getMinutes() === 0 && d.getSeconds() === 0) return; // date-only legacy: never touched
      var key = backfillRowKeysV20_1_(d, r[1], r[2])[0];
      var alt1 = backfillRowKeysV20_1_(d, r[1], r[2])[1];
      var alt2 = backfillRowKeysV20_1_(d, r[1], r[2])[2];
      var hit = firstByKey[key] !== undefined ? firstByKey[key]
              : firstByKey[alt1] !== undefined ? firstByKey[alt1]
              : firstByKey[alt2] !== undefined ? firstByKey[alt2] : undefined;
      if (hit !== undefined) {
        plan.mirrorDeletes.push({ row: 5 + i, keepRow: 5 + hit,
          label: dateKeyV20_1_(d) + ' | ' + String(r[1] || '') + ' → ' + String(r[2] || '') });
      } else {
        firstByKey[key] = i;
      }
    });
  } else {
    plan.notes.push('Eval mirror not found — no mirror cleanup planned.');
  }

  // ---- tab 12 : duplicate open items, closed-trainee items, test items
  //
  // Round 8b cleanup (T10, P3-O2). It closed an open item 'Closed : trainee
  // released' by 'System' whenever the trainee only LOOKED closed: a name that
  // matched no master row (a misspelling, or one that cleans to '') counted as
  // released, and a Medical Director review was closed like any other item,
  // though rules R2 / R7 and B-10 close it only on a Medical Director filing.
  // Now:
  //   - an item for the Medical Director (queueItemForMedicalDirectorV20_8_)
  //     is never closed here, whatever else is true; it is listed under
  //     leftForMd. (Phase 3b TR7: this predicate is wider than the items rule
  //     K2 governs and the items CLOSE TRAINEE leaves open, which are the
  //     clinical-disagreement items only; the cleanup keeps it on purpose, as
  //     the more conservative reading.)
  //   - 'trainee released' needs positive evidence: the cleaned name has at
  //     least one 01 TRAINEE MASTER row and every one of them is inactive
  //     (closedTraineeNormsV20_8_); a name on no master row is never closed
  //     and is listed under notOnMaster;
  //   - open means not closed by the one closure rule
  //     (decisionQueueRowClosedV20_8_), as for every other queue reader.
  //   - (F1) a name with a PROGRAM STATUS in doubt (masterStatusWriteHoldV20_8_)
  //     is never closed here either; it is listed under heldInDoubt with the
  //     reason.
  // (F3) Each planned closure carries every cell of its row as it was read
  // (the 12 DECISION QUEUE has no REQUEST ID / ITEM ID column, so the whole
  // row is its identity; an ID column, if one is added, is one of those
  // cells). applyBackfillCleanupV20_1 re-derives this plan and, before each
  // write, closes the row only if every cell still reads as planned.
  var q = ss().getSheetByName(TAB.QUEUE);
  plan.leftForMd = [];
  plan.notOnMaster = [];
  plan.heldInDoubt = [];
  if (q && q.getLastRow() >= 5) {
    // v20.8 round 8b (G2): closed means EVERY master row of the name is inactive
    // (closedTraineeNormsV20_8_). It was any row, so a re-enrolled trainee's open
    // items were planned, and on apply written, as 'Closed : trainee released'.
    var closed = closedTraineeNormsV20_8_(), onMaster = Object.create(null);
    masterTraineeRowsV20_1_().forEach(function (mm) { onMaster[mm.norm] = true; });
    var holdOf = writeHoldLookupV20_8_();
    var width = Math.max(q.getLastColumn(), 9);
    var qv = q.getRange(5, 1, Math.max(q.getLastRow() - 4, 1), width).getValues();
    var earliest = {};
    qv.forEach(function (r, i) {
      var row = 5 + i;
      // a seeded row with nothing filed in it is not an item (DUE holds only a formula)
      var filed = [DQ_COL_V20_8.FILED, DQ_COL_V20_8.TRAINEE, DQ_COL_V20_8.ITEM, DQ_COL_V20_8.OWNER].some(function (c) {
        return String(r[c] == null ? '' : r[c]).trim() !== '';
      });
      if (!filed) return;
      if (decisionQueueRowClosedV20_8_(r)) return; // already closed/answered
      var name = cleanNameV20_1_(r[DQ_COL_V20_8.TRAINEE]);
      var norm = normalizeNameV20_1_(name);
      var ask = String(r[DQ_COL_V20_8.ITEM] || '').trim();
      var label = name + ' | ' + ask;
      var close = function (note, keeper) {
        plan.queueCloses.push({ row: row, note: note, label: label,
          trainee: String(r[DQ_COL_V20_8.TRAINEE] == null ? '' : r[DQ_COL_V20_8.TRAINEE]),
          item: String(r[DQ_COL_V20_8.ITEM] == null ? '' : r[DQ_COL_V20_8.ITEM]),
          width: width, cells: queueRowCellsKeyV20_8_(r), keeper: keeper || null });
      };
      if (queueItemForMedicalDirectorV20_8_(r)) { plan.leftForMd.push({ row: row }); return; }
      var hold8 = holdOf(name);
      if (hold8) { plan.heldInDoubt.push({ row: row, reason: hold8.reason }); return; }
      if (name && (name.indexOf('EXAMPLE') === 0 || name.indexOf(TEST_PREFIX) === 0)) {
        close('Closed : test data');
        return;
      }
      if (!norm || !onMaster[norm]) { plan.notOnMaster.push({ row: row }); return; }
      if (closed[norm]) {
        close('Closed : trainee released');
        return;
      }
      var k = norm + '|' + ask.toLowerCase();
      if (earliest[k] !== undefined) {
        // (F3) the row the note names must still hold the kept item at apply
        close('Duplicate : consolidated with row ' + earliest[k].row, earliest[k]);
      } else {
        earliest[k] = { row: row, cells: queueRowCellsKeyV20_8_(r) };
      }
    });
  } else {
    plan.notes.push('Decision queue (12) not found — no queue cleanup planned.');
  }
  return plan;
}

/** Round 8b cleanup (F2). A queue cell as the Medical Director test reads
 *  it: the invisible characters removed (U+200B, U+200C, U+200D, U+2060,
 *  U+FEFF, U+00AD and the stray U+00C2), lower case, then every run of
 *  anything that is not a letter or digit (hyphens, colons, other
 *  punctuation, any space) read as one space, trimmed. READ-ONLY. */
function mdQueueTextV20_8_(v) {
  return String(v == null ? '' : v).replace(/[\u200B\u200C\u200D\u2060\uFEFF\u00AD\u00C2]/g, '')
    .toLowerCase().replace(/[^a-z0-9\u00DF-\u024F]+/g, ' ').trim();
}

/** Round 8b cleanup (F2). True when normalised text (mdQueueTextV20_8_)
 *  names the Medical Director or the Medical Director's review: 'medical director(s)' or 'med
 *  director' (also run together), 'physician review', or MD / M.D. / MDs as
 *  a word. */
function mdQueueTextNamesMdV20_8_(t) {
  return /medicaldirector|meddirector|physicianreview/.test(t.replace(/ /g, '')) ||
    /(^| )(md|mds|m d)( |$)/.test(t);
}

/** Round 8b cleanup (T10, P3-O2; rules R2 / R7, B-10; F2). True when a 12
 *  DECISION QUEUE row (read by position, DQ_COL_V20_8) belongs to the Medical
 *  Director, read after mdQueueTextV20_8_:
 *    - its ITEM holds 'clinical' anywhere (a clinical disagreement however
 *      spelled: 'Clinical-disagreement : review', 'Clinicaldisagreement',
 *      'Clinical'+U+2060+' disagreement') or names the Medical Director;
 *    - its OWNER (queueAdd_ routes it to DUAL_ROLE_MEDICAL_V19), DECIDED BY
 *      (where decisionAlerts_ writes a stage such as 'AWAITING MEDICAL
 *      DIRECTOR'), STATUS, or DECIDED BY and STATUS read together, names the Medical Director.
 *  It is at least as broad as the portal's routedToMedicalDirectorV1_ (ITEM
 *  /medical director|clinical/i, or AWAITING MEDICAL DIRECTOR in DECIDED BY +
 *  ' ' + STATUS); the round 8b test checks that against the portal file.
 *  The backfill cleanup never closes such an item, and the reconciliation
 *  preview (section 5) counts its closure as backed only by the Medical
 *  Director's rule (Phase 3b TR8).
 *  Phase 3b TR7 (scope): rule K2 (only the Medical Director on record closes
 *  it) applies to the clinical-disagreement items among them
 *  (clinicalDisagreementItemV20_8_), which are also the only ones CLOSE
 *  TRAINEE leaves open. An item selected here only by OWNER, DECIDED BY or
 *  STATUS (an NRT or one-key Advancement item) closes on the filing its own
 *  key accepts; the cleanup's wider reading is deliberate and more
 *  conservative. READ-ONLY. */
function queueItemForMedicalDirectorV20_8_(r) {
  if (!r) return false;
  var item = mdQueueTextV20_8_(r[DQ_COL_V20_8.ITEM]);
  if (item.replace(/ /g, '').indexOf('clinical') >= 0) return true;
  return [item, mdQueueTextV20_8_(r[DQ_COL_V20_8.OWNER]), mdQueueTextV20_8_(r[DQ_COL_V20_8.DECIDED_BY]),
          mdQueueTextV20_8_(r[DQ_COL_V20_8.STATUS]),
          mdQueueTextV20_8_(String(r[DQ_COL_V20_8.DECIDED_BY] == null ? '' : r[DQ_COL_V20_8.DECIDED_BY]) + ' ' +
                            String(r[DQ_COL_V20_8.STATUS] == null ? '' : r[DQ_COL_V20_8.STATUS]))
         ].some(mdQueueTextNamesMdV20_8_);
}

/** v20.8 (Phase 3b TR6). Is this 12 DECISION QUEUE row a clinical-disagreement
 *  item? A Decision Record filing of Item type 'Clinical disagreement' finds
 *  its item by ITEM containing 'Clinical' (openQueueRowV19_, key 'Clinical'),
 *  and rule K2 (decisionAlerts_) then lets only the Medical Director on record
 *  close it. The canonical text is 'Clinical disagreement : Medical Director
 *  review' (Q2, raised by evalAlerts). This is the one kind of item CLOSE
 *  TRAINEE leaves open. It is narrower than queueItemForMedicalDirectorV20_8_,
 *  which the backfill cleanup and the reconciliation preview use and which
 *  also selects items by OWNER, DECIDED BY or STATUS. READ-ONLY. */
function clinicalDisagreementItemV20_8_(r) {
  return !!r && String(r[DQ_COL_V20_8.ITEM] == null ? '' : r[DQ_COL_V20_8.ITEM]).indexOf('Clinical') >= 0;
}

/** v20.8 (Phase 3b TR6). How a clinical-disagreement item left open by CLOSE
 *  TRAINEE gets settled, in the words of the close result and the log. */
var CLINICAL_LEFT_OPEN_HOW_V20_8 = 'it closes when the Medical Director on record files the Training Decision ' +
  'Record, Item type Clinical disagreement, role Medical Director; a filing by anyone else leaves it open';
/** v20.8 (round 3 TR18). What follows the list of items left open, in the close
 *  result and the log. There is no other closing route. */
var CLINICAL_LEFT_OPEN_IF_NOT_V20_8 = 'If the Medical Director on record cannot file it, tell the Training ' +
  'Division. How such an item is settled is an owner decision (policy question). A closure by hand is listed ' +
  'by the reconciliation preview';

/** v20.8 (round 3 TR18). READ-ONLY. The trainee names (cleaned, each once) with
 *  an open clinical-disagreement item on 12 DECISION QUEUE
 *  (clinicalDisagreementItemV20_8_, not closed by decisionQueueRowClosedV20_8_).
 *  refreshDropdownsV20_8_ keeps them on the Training Decision Record. */
function openClinicalItemTraineesV20_8_() {
  var out = [], seen = Object.create(null);
  var q = getSheetOrNullV20_1_(TAB.QUEUE);
  if (!q || q.getLastRow() < 5) return out;
  q.getRange(5, 1, q.getLastRow() - 4, 9).getValues().forEach(function (r) {
    var name = cleanNameV20_1_(r[DQ_COL_V20_8.TRAINEE]);
    if (!name || !clinicalDisagreementItemV20_8_(r) || decisionQueueRowClosedV20_8_(r)) return;
    if (!seen[name]) { seen[name] = true; out.push(name); }
  });
  return out;
}

/** Round 8b cleanup (F3). Every cell of a queue row as one comparable string
 *  (a date by its instant). One exception: STATUS is the sheet's own formula
 *  (=IF(B="","",IF(F<>"","CLOSED",IF(AND(E<>"",E<NOW()),"BREACHED","OPEN"))))
 *  and turns from OPEN to BREACHED by the clock alone, so those two read as
 *  one value; anything else in STATUS (CLOSED, typed text) still counts, and
 *  a closed row is refused by decisionQueueRowClosedV20_8_ anyway. READ-ONLY. */
function queueRowCellsKeyV20_8_(r) {
  return JSON.stringify((r || []).map(function (v, c) {
    if (c === DQ_COL_V20_8.STATUS && /^(open|breached)$/i.test(String(v == null ? '' : v).trim())) return 'status:open';
    return v instanceof Date ? 'D' + v.getTime() : (typeof v) + ':' + String(v);
  }));
}

/** Round 8b cleanup (T10). One line for items the cleanup leaves open: the
 *  count and the row numbers, nothing else. */
function backfillLeftOpenLineV20_8_(list, title, why) {
  return 'Tab 12 open items ' + title + ' : ' + list.length +
    (list.length ? '  (rows ' + list.map(function (x) { return x.row; }).join(', ') + ')' : '') + '  - ' + why;
}

/** Round 8b cleanup (F1). The lines for items held because a PROGRAM STATUS
 *  of the name is in doubt: the count and rows, then each row's reason. */
function backfillHeldLinesV20_8_(list) {
  list = list || [];
  return [backfillLeftOpenLineV20_8_(list, 'held : PROGRAM STATUS IN DOUBT',
    'never closed here while a PROGRAM STATUS of the name is in doubt')]
    .concat(list.map(function (x) { return '   row ' + x.row + ' : ' + x.reason; }));
}

/** READ-ONLY preview of the cleanup. */
function previewBackfillCleanupV20_1() {
  var deny8 = editorOnlyV20_8_('previewBackfillCleanupV20_1'); if (deny8) return deny8;
  var p = backfillCleanupPlanV20_1_();
  var L = ['BACKFILL CLEANUP PREVIEW — READ ONLY. Nothing was written.', ''];
  L.push('Tab 02 echo rows to delete : ' + p.mirrorDeletes.length + '  (original row kept in every pair)');
  p.mirrorDeletes.forEach(function (x) {
    L.push('   delete row ' + x.row + ' (keeps row ' + x.keepRow + ') : ' + x.label);
  });
  L.push('');
  L.push('Tab 12 open items to close : ' + p.queueCloses.length);
  p.queueCloses.forEach(function (x) { L.push('   row ' + x.row + ' : ' + x.label + '  → ' + x.note); });
  L.push('');
  L.push(backfillLeftOpenLineV20_8_(p.leftForMd, 'left for the Medical Director',
    'never closed here: a Medical Director review closes only on a Medical Director filing'));
  L.push(backfillLeftOpenLineV20_8_(p.notOnMaster, 'name not found on the master',
    'never closed here: the TRAINEE matches no 01 TRAINEE MASTER row, so nothing shows the trainee was released; correct the name'));
  backfillHeldLinesV20_8_(p.heldInDoubt).forEach(function (l) { L.push(l); });
  p.notes.forEach(function (n) { L.push(n); });
  L.push('');
  L.push('Date-only legacy mirror rows are left untouched, always.');
  L.push('Apply with stepK_cleanBackfill.');
  var msg = L.join('\n');
  Logger.log(msg);
  return msg;
}

/** APPLY the cleanup. Token baked into the stepK runner.
 *  The plan is derived again under the lock (by design, F4), so the result
 *  lists every row it closed; pass the preview's 'Tab 12 open items to close'
 *  count as previewCount and the result also says when that differs. */
function applyBackfillCleanupV20_1(confirmToken, previewCount) {
  var deny8 = editorOnlyV20_8_('applyBackfillCleanupV20_1'); if (deny8) return deny8;
  if (confirmToken !== 'CLEAN BACKFILL') {
    return 'Not run. Review previewBackfillCleanupV20_1(), then use stepK_cleanBackfill.';
  }
  return withScriptLockV20_1_('cleanBackfill', 60000, function () {
    // Round 8b cleanup (T10): the plan is derived here, under the lock, by the
    // same function the preview runs, never taken from an earlier preview.
    var p = backfillCleanupPlanV20_1_();
    var m = getSheetOrNullV20_1_(TAB.EVAL);
    var deleted = 0;
    if (m && p.mirrorDeletes.length) {
      p.mirrorDeletes.map(function (x) { return x.row; })
        .sort(function (a, b) { return b - a; }) // bottom-up so row numbers stay true
        .forEach(function (row) { m.deleteRow(row); deleted++; });
    }
    var q = ss().getSheetByName(TAB.QUEUE);
    var closedN = 0, changed = [], closedList = [];
    if (q) {
      p.queueCloses.forEach(function (x) {
        // Round 8b cleanup (T10; F3): the row must still be the open item it
        // was planned on, every cell as planned (a row inserted or deleted
        // above it moves another item here, possibly one with the same
        // TRAINEE and ITEM), or it is left and listed.
        var now = q.getRange(x.row, 1, 1, x.width || 9).getValues()[0];
        var keeperMoved = x.keeper &&
          queueRowCellsKeyV20_8_(q.getRange(x.keeper.row, 1, 1, x.width || 9).getValues()[0]) !== x.keeper.cells;
        if (queueRowCellsKeyV20_8_(now) !== x.cells || keeperMoved ||
            decisionQueueRowClosedV20_8_(now) || queueItemForMedicalDirectorV20_8_(now)) {
          changed.push(x.row);
          return;
        }
        q.getRange(x.row, 6).setValue(x.note);
        q.getRange(x.row, 7).setValue('System');
        q.getRange(x.row, 8).setValue(new Date());
        closedN++;
        closedList.push('   row ' + x.row + ' : ' + x.label + '  → ' + x.note);
      });
    }
    var hasPreview = previewCount !== undefined && previewCount !== null && String(previewCount).trim() !== '';
    var previewN = hasPreview ? Number(previewCount) : NaN;
    try { refreshHomeNowV20_1_(); } catch (eH) {}
    var msg = 'BACKFILL CLEANUP COMPLETE\n\nEcho rows deleted from tab 02 : ' + deleted +
      '\nTab 12 items closed : ' + closedN + (closedList.length ? '\n' + closedList.join('\n') : '') +
      (hasPreview && previewN !== closedN
        ? '\nThis differs from the preview count passed in (' + String(previewCount).trim() + '): the plan was ' +
          'derived again under the lock, and the rows listed above are what was closed.' : '') +
      (changed.length ? '\nTab 12 rows left because they changed while this ran : ' + changed.length +
        ' (rows ' + changed.join(', ') + ')' : '') +
      '\n' + backfillLeftOpenLineV20_8_(p.leftForMd || [], 'left for the Medical Director',
        'never closed here: a Medical Director review closes only on a Medical Director filing') +
      '\n' + backfillLeftOpenLineV20_8_(p.notOnMaster || [], 'name not found on the master',
        'never closed here: correct the name on tab 12 or 01 TRAINEE MASTER') +
      '\n' + backfillHeldLinesV20_8_(p.heldInDoubt).join('\n') +
      '\n\nRun previewBackfillCleanupV20_1 again — it should report 0 and 0.';
    systemLog_('WARN', 'BACKFILL CLEANUP APPLIED', deleted + ' mirror echoes deleted, ' + closedN + ' queue items closed, ' +
      (p.leftForMd || []).length + ' left for the Medical Director, ' + (p.notOnMaster || []).length +
      ' left with a name not found on the master, ' + (p.heldInDoubt || []).length +
      ' held (PROGRAM STATUS in doubt)' + (changed.length ? ', ' + changed.length + ' changed while running' : '') +
      (hasPreview && previewN !== closedN ? ', preview count passed in ' + String(previewCount).trim() : ''));
    Logger.log(msg);
    return msg;
  });
}

/** One-click runner, token baked in. */
function stepK_cleanBackfill() {
  var deny8 = editorOnlyV20_8_('stepK_cleanBackfill'); if (deny8) return deny8;
  Logger.log(applyBackfillCleanupV20_1('CLEAN BACKFILL'));
}

/** One-click: acknowledge historical form responses in the ledger. */
function stepL_acknowledgeHistorical() {
  var deny8 = editorOnlyV20_8_('stepL_acknowledgeHistorical'); if (deny8) return deny8;
  var cutoff = parseDateSafeV20_1_('8/5/2026');
  var ledger = readTableV20_1_(TAB.LEDGER, 4);
  if (!ledger.ok) { Logger.log('Ledger not present.'); return; }
  var inLedger = {};
  ledger.rows.forEach(function (r) {
    var rid = String(r[ledger.col['RESPONSE ID']] || '').trim();
    if (rid) inLedger[rid] = true;
  });
  var out = [], added = 0;
  storedFormIdsV20_1_().forEach(function (id) {
    var f, title;
    try { f = FormApp.openById(id); title = String(f.getTitle() || '').trim(); }
    catch (e) { out.push('UNREADABLE ' + id + ' : ' + e); return; }
    f.getResponses().forEach(function (resp) {
      var rid = resp.getId();
      var when = resp.getTimestamp();
      if (inLedger[rid]) return;
      if (when && cutoff && when.getTime() >= cutoff.getTime()) return; // recent gaps stay visible
      var row = ledgerOpenV20_1_('HIST-' + id.slice(0, 8) + '-' + rid.slice(0, 24), id, rid, title, 'historical');
      ledgerSetV20_1_(row, 'RECONCILED',
        'Pre-v20.1 processing acknowledged ' + (when ? dateKeyV20_1_(when) : '') +
        '; data present via original pipeline.');
      added++;
      out.push('ACKNOWLEDGED ' + title + ' ' + (when ? dateKeyV20_1_(when) : '(no date)'));
    });
  });
  var msg = 'HISTORICAL LEDGER ACKNOWLEDGMENT\n\n' + added + ' response(s) marked RECONCILED.' +
    (out.length ? '\n\n' + out.join('\n') : '');
  systemLog_('INFO', 'HISTORICAL RESPONSES ACKNOWLEDGED', added + ' ledger row(s) added as RECONCILED');
  Logger.log(msg);
  return msg;
}

/** Replays every form response that never reached the ledger.
 *
 *  A form with no submit trigger does not lose its answers: they land in the
 *  response tab and sit there. Twelve of them did. Everything needed to turn
 *  one into evidence rows already existed - replayResponseV20_1 does exactly
 *  that, and onSkillsGridSubmitV20 refuses to expand a response twice - but
 *  nothing ever walked the list and called it.
 *
 *  Safe to run as often as you like. Three separate guards make a second run
 *  a no-op: the ledger key, the SOURCE RESPONSE ID already on the evidence
 *  rows, and the per-response try/catch below.
 *
 *  One response failing does not stop the rest. Each is reported by name.
 *
 *  catchUpUnprocessedPreview() shows what it would do and writes nothing. */
function catchUpUnprocessed() {
  var deny8 = editorOnlyV20_8_('catchUpUnprocessed'); if (deny8) return deny8;
  return catchUpUnprocessedV20_2_(false);
}

function catchUpUnprocessedPreview() {
  var deny8 = editorOnlyV20_8_('catchUpUnprocessedPreview'); if (deny8) return deny8;
  return catchUpUnprocessedV20_2_(true);
}

function catchUpUnprocessedV20_2_(previewOnly) {
  var L = ['CATCHING UP UNPROCESSED RESPONSES' + (previewOnly ? '  — PREVIEW, nothing written' : ''), ''];

  var ledger = readTableV20_1_(TAB.LEDGER, 4);
  var inLedger = {};
  if (ledger.ok && ledger.col['RESPONSE ID'] !== undefined) {
    ledger.rows.forEach(function (r) {
      var rid = String(r[ledger.col['RESPONSE ID']] || '').trim();
      if (rid) inLedger[rid] = true;
    });
  } else {
    L.push('The ingestion ledger is not readable, so every response looks new.');
    L.push('Replaying is still safe - the evidence rows carry their own response');
    L.push('id and will not be written twice - but stop and check first.');
    L.push('');
  }

  var owned = formTitlesOwnedByFormTriggersV20_1_();
  var todo = [];
  var hist8 = historicalAckGapsV20_8_(ledger), histItems = [];     // Phase 3b TR4
  storedFormIdsV20_1_().forEach(function (id) {
    var f, title = '';
    try { f = FormApp.openById(id); title = String(f.getTitle() || '').trim(); }
    catch (e) { L.push('  UNREADABLE form ' + id + ' : ' + e); return; }
    if (owned.indexOf(title) < 0) return;
    var responses;
    try { responses = f.getResponses(); } catch (e2) {
      L.push('  ' + title + ' : could not list responses — ' + e2); return;
    }
    var mine = [], hist = 0;
    responses.forEach(function (resp) {
      var rid = resp.getId();
      if (!inLedger[rid]) mine.push(rid);
      else {
        var hk = hist8.kind(resp, title);
        if (hk) { hist++; histItems.push({ formId: id, title: title, rid: String(rid), when: resp.getTimestamp(), kind: hk }); }
      }
    });
    L.push('  ' + title + ' : ' + responses.length + ' response(s), ' +
           mine.length + ' never processed' +
           (hist ? ', ' + hist + ' acknowledged as historical with no evidence by response ID' : ''));
    mine.forEach(function (rid) { todo.push({ formId: id, title: title, rid: rid }); });
  });

  L.push('');
  // v20.8 (Phase 3b TR4): listed, never replayed from here.
  var histL = [];
  if (histItems.length) {
    histL.push('HISTORICAL RESPONSES  (' + histItems.length + '): ' + HIST_NO_EVIDENCE_PHRASE_V20_8 + '.');
    histL.push('  The ledger holds them only as a historical acknowledgement (a HIST- row, RECONCILED), and');
    histL.push('  no row on ' + TAB.SKILL_EVIDENCE + ' carries their response ID. This tool does not replay them.');
    historicalAckLinesV20_8_(histItems, '    ').forEach(function (x) { histL.push(x); });
    histL.push('');
  }
  if (!todo.length) {
    L.push('Nothing is waiting. Every response has been through the ledger.');
    if (histL.length) { L.push(''); histL.forEach(function (x) { L.push(x); }); }
    var msg0 = L.join('\n');
    Logger.log(msg0);
    return msg0;
  }

  if (previewOnly) {
    L.push(todo.length + ' response(s) would be replayed through their own handler,');
    L.push('which is the same path a live submission takes. Nothing has been written.');
    L.push('');
    L.push('To do it: catchUpUnprocessed()');
    if (histL.length) { L.push(''); histL.forEach(function (x) { L.push(x); }); }
    var msg1 = L.join('\n');
    Logger.log(msg1);
    return msg1;
  }

  var done = 0, failed = [];
  todo.forEach(function (item) {
    try {
      replayResponseV20_1(item.formId, item.rid);
      done++;
    } catch (e) {
      failed.push({ item: item, why: String(e.message || e) });
    }
  });

  L.push(done + ' of ' + todo.length + ' replayed.');
  if (failed.length) {
    L.push('');
    L.push('NOT REPLAYED  (' + failed.length + ')');
    failed.forEach(function (f) {
      L.push('  ' + f.item.title + '  ' + f.item.rid);
      L.push('      ' + f.why);
    });
    L.push('  Those responses are untouched and still in their response tab.');
    L.push('  Nothing is lost. Running this again retries only these.');
  }
  L.push('');
  histL.forEach(function (x) { L.push(x); });
  L.push('Check it with reconcileIngestionV20_1(), which reads and writes nothing.');
  L.push('Anything accepted is now on ' + TAB.SKILL_EVIDENCE + ', and anything that');
  L.push('crossed its threshold is on ' + TAB.SKILL_VALIDATION + ' waiting for a decision.');

  systemLog_('INFO', 'CATCH-UP REPLAY',
    done + ' replayed, ' + failed.length + ' failed, of ' + todo.length + ' waiting');

  var msg = L.join('\n');
  Logger.log(msg);
  return msg;
}

/* ---------------------------------------------------------------- *
 *  v20.8 : skill evidence SHIFT DATE one day early (A-D08 / A-R03)
 *
 *  Until v20.8, a date-only Shift date answer ('2026-08-06') was read as
 *  midnight UTC, which in Eastern time is 8 PM (7 PM in winter) the evening
 *  BEFORE. parseDateSafeV20_1_ now reads it as the local calendar day, so
 *  new rows are right. Rows already written are evidence records: they are
 *  only REPORTED here. Any correction is a human decision and must be
 *  appended as superseding rows, never typed over the original.
 * ---------------------------------------------------------------- */

/** (internal, read-only) evidence rows whose SHIFT DATE is exactly midnight
 *  UTC but not midnight where the script runs - the signature of the old
 *  parse. Returns [{ row, eventId, skillId, stored, proposed, writer, result }]. */
function shiftDateAffectedRowsV20_8_() {
  var t = readTableV20_1_(TAB.SKILL_EVIDENCE, 4);
  var out = [];
  if (!t.ok || t.col['SHIFT DATE'] === undefined) return out;
  var c = t.col;
  t.rows.forEach(function (r, i) {
    var d = r[c['SHIFT DATE']];
    if (!(d instanceof Date) || isNaN(d.getTime())) return;
    var utcMidnight = d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0;
    var localMidnight = d.getHours() === 0 && d.getMinutes() === 0;
    if (!utcMidnight || localMidnight) return;
    out.push({
      row: t.firstDataRow + i,
      eventId: c['EVENT ID'] !== undefined ? String(r[c['EVENT ID']] || '') : '',
      skillId: c['SKILL ID'] !== undefined ? String(r[c['SKILL ID']] || '') : '',
      stored: d,
      proposed: new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
      writer: c['WRITER VERSION'] !== undefined ? String(r[c['WRITER VERSION']] || '') : '',
      result: c['VALIDATION RESULT'] !== undefined ? String(r[c['VALIDATION RESULT']] || '') : ''
    });
  });
  return out;
}

/** READ-ONLY report: every 19 SKILL EVIDENCE LOG row whose SHIFT DATE was
 *  stored a day early, with the date the form actually held. Writes nothing,
 *  sends nothing. Names are left out on purpose; rows are identified by
 *  sheet row and EVENT ID. */
function skillShiftDateReportV20_8() {
  var deny8 = editorOnlyV20_8_('skillShiftDateReportV20_8'); if (deny8) return deny8;
  var rows = shiftDateAffectedRowsV20_8_();
  var tz = Session.getScriptTimeZone() || 'America/New_York';
  var fmt = function (d, f) { return Utilities.formatDate(d, tz, f); };
  var L = ['SKILL EVIDENCE SHIFT DATES STORED ONE DAY EARLY — READ ONLY', ''];
  if (!rows.length) {
    L.push('None found on ' + TAB.SKILL_EVIDENCE + '. Nothing to review.');
  } else {
    var byWriter = {};
    rows.forEach(function (x) { byWriter[x.writer || '(blank)'] = (byWriter[x.writer || '(blank)'] || 0) + 1; });
    L.push(rows.length + ' row(s) on ' + TAB.SKILL_EVIDENCE + ' hold the evening before the shift.');
    L.push('By writer version: ' + Object.keys(byWriter).map(function (k) { return k + ' ' + byWriter[k]; }).join(', '));
    L.push('');
    L.push('ROW | EVENT ID | SKILL ID | STORED | FORM SAID | ACCEPTED?');
    rows.forEach(function (x) {
      L.push(x.row + ' | ' + x.eventId + ' | ' + x.skillId + ' | ' + fmt(x.stored, 'yyyy-MM-dd HH:mm') +
        ' | ' + fmt(x.proposed, 'yyyy-MM-dd') + ' | ' + (x.result || '(blank)'));
    });
    L.push('');
    L.push('Downstream: 05 SKILLS PROGRESS LAST DATE / DISTINCT DATES and the queue\'s');
    L.push('"Ready since" are computed from these rows, so they carry the same shift.');
  }
  L.push('');
  L.push('NOTHING WAS CHANGED. New rows are parsed correctly from v20.8. Correcting');
  L.push('these needs Training Division approval and is done by appending superseding');
  L.push('rows, never by editing an evidence record.');
  var msg = L.join('\n');
  Logger.log(msg);
  return msg;
}

/* ---------------------------------------------------------------- *
 *  v20.8 : reconciliation PREVIEW
 *
 *  READ-ONLY. Lists the historical corrections a human may want to approve.
 *  It writes nothing, sends nothing, and fixes nothing: duplicates are
 *  settled through the human-approved settlement flow, re-validation needs
 *  Training Division approval and is appended, never edited in place, and
 *  every queue cleanup or header change proposed here is its own governed
 *  action. (Phase 3b TR5: the routine matrix rebuild and queue re-sort that
 *  follow each accepted skills submission, recorded decision, new master name
 *  and trainee closure are existing behaviour, not proposals.) Rows are named
 *  by tab and row number (plus IDs), never by a person's name.
 * ---------------------------------------------------------------- */

/** (internal) groups of rows sharing a key. keyFn(row, table) returns '' to skip. */
function duplicateGroupsV20_8_(tabName, keyFn) {
  var t = readTableV20_1_(tabName, 4);
  var out = { ok: t.ok, groups: [], extra: 0 };
  if (!t.ok) return out;
  var byKey = {};
  t.rows.forEach(function (r, i) {
    var k = keyFn(r, t);
    if (!k) return;
    (byKey[k] = byKey[k] || []).push(t.firstDataRow + i);
  });
  Object.keys(byKey).forEach(function (k) {
    if (byKey[k].length > 1) { out.groups.push(byKey[k]); out.extra += byKey[k].length - 1; }
  });
  return out;
}

/** (internal) ms of a cell value, or '' (a date-only shift is read on its local day). */
function msKeyV20_8_(v) { var d = parseDateSafeV20_1_(v); return d ? String(d.getTime()) : ''; }

/** (internal) the calendar day an evidence SHIFT DATE really meant: a value
 *  stored as UTC midnight by the pre-v20.8 parse is read on its UTC day. */
function shiftDayKeyV20_8_(v) {
  var d = parseDateSafeV20_1_(v);
  if (!d) return '';
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && (d.getHours() !== 0 || d.getMinutes() !== 0)) {
    d = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}

/** (internal) the structured plan behind reconciliationPreviewV20_8. READ-ONLY. */
function reconciliationPlanV20_8_() {
  var plan = {};
  var cell = function (r, t, h) { return t.col[h] !== undefined ? r[t.col[h]] : ''; };
  var nm = function (v) { return normalizeNameV20_1_(v); };

  // 1. duplicate rows
  plan.dupReflect = duplicateGroupsV20_8_(TAB.REFLECT, function (r, t) {
    var ts = msKeyV20_8_(r[0]); if (!ts) return '';
    return ts + '|' + nm(cell(r, t, 'TRAINEE')) + '|' + msKeyV20_8_(cell(r, t, 'SHIFT DATE'));
  });
  plan.dupDecisions = duplicateGroupsV20_8_(TAB.DECISIONS, function (r, t) {
    var ts = msKeyV20_8_(cell(r, t, 'TIMESTAMP')); if (!ts) return '';      // Phase 3b T-N2: by header
    return ts + '|' + nm(cell(r, t, 'FILED BY')) + '|' + nm(cell(r, t, 'TRAINEE')) + '|' +
      String(cell(r, t, 'ITEM TYPE')).trim() + '|' + String(cell(r, t, 'DECISION')).trim();
  });
  plan.dupArchive = duplicateGroupsV20_8_(TAB.ARCHIVE, function (r, t) {
    var who = nm(cell(r, t, 'TRAINEE')); if (!who) return '';
    return who + '|' + String(cell(r, t, 'FINAL STATUS')).trim().toLowerCase();
  });
  // Evidence: the same event content arriving through two ingestions (two
  // writer versions or two source responses). Repeated reps from ONE source
  // are legitimate and are not listed.
  (function () {
    var t = readTableV20_1_(TAB.SKILL_EVIDENCE, 4);
    var res = { ok: t.ok, groups: [], extra: 0 };
    if (t.ok) {
      var byKey = {};
      t.rows.forEach(function (r, i) {
        var who = nm(cell(r, t, 'TRAINEE')), sid = String(cell(r, t, 'SKILL ID')).trim();
        if (!who || !sid) return;
        var k = [who, sid, shiftDayKeyV20_8_(cell(r, t, 'SHIFT DATE')), String(cell(r, t, 'STAGE')).trim(),
          String(cell(r, t, 'OUTCOME')).trim(), nm(cell(r, t, 'FTO'))].join('|');
        var src = String(cell(r, t, 'SOURCE RESPONSE ID') || '').trim() || String(cell(r, t, 'WRITER VERSION') || '').trim() ||
          ('row-src:' + String(cell(r, t, 'SOURCE ROW') || ''));
        (byKey[k] = byKey[k] || []).push({ row: t.firstDataRow + i, src: src });
      });
      Object.keys(byKey).forEach(function (k) {
        var g = byKey[k], srcs = {};
        g.forEach(function (x) { srcs[x.src] = true; });
        if (g.length > 1 && Object.keys(srcs).length > 1) {
          res.groups.push(g.map(function (x) { return x.row; }));
          res.extra += g.length - 1;
        }
      });
    }
    plan.dupEvidence = res;
  })();

  // 2. date-shifted evidence rows
  plan.shifted = shiftDateAffectedRowsV20_8_();

  // 3. evidence rejected ONLY because the catalog row was not APPROVED, whose
  //    catalog row is APPROVED and active today
  (function () {
    var out = [];
    var t = readTableV20_1_(TAB.SKILL_EVIDENCE, 4);
    var cat = {};
    try { catalogObjectsV19_(true).forEach(function (c) { cat[c.id] = c; }); } catch (e) {}
    if (t.ok) t.rows.forEach(function (r, i) {
      var vr = String(cell(r, t, 'VALIDATION RESULT') || '').trim();
      if (vr.indexOf('REJECTED') !== 0) return;
      var reasons = vr.replace(/^REJECTED\s*:\s*/, '').split(/\s*;\s*/).filter(String);
      if (reasons.length !== 1 || reasons[0] !== 'catalog row is not APPROVED') return;
      var sid = String(cell(r, t, 'SKILL ID')).trim();
      var c = cat[sid];
      if (!c || String(c.status).toUpperCase() !== 'APPROVED' || !c.active) return;
      out.push({ row: t.firstDataRow + i, eventId: String(cell(r, t, 'EVENT ID') || ''), skillId: sid });
    });
    plan.revalidate = out;
  })();

  // 4. RECORDED queue rows with no sign-off record
  (function () {
    var out = [];
    var q = queueTableV20_1_(), so = readTableV20_1_(TAB.SKILL_SIGNOFF, 4);
    if (q.ok) {
      var byReq = {}, byPair = {};
      if (so.ok) so.rows.forEach(function (r) {
        if (!String(cell(r, so, 'DECISION ID') || '').trim()) return;
        var req = String(cell(r, so, 'REQUEST ID') || '').trim();
        if (req) byReq[req] = true;
        byPair[nm(cell(r, so, 'TRAINEE')) + '||' + String(cell(r, so, 'SKILL ID')).trim()] = true;
      });
      q.rows.forEach(function (r, i) {
        if (!String(cell(r, q, 'TRAINEE') || '').trim()) return;
        if (String(cell(r, q, 'RECORD STATUS')).trim() !== 'RECORDED') return;
        var req = String(cell(r, q, 'REQUEST ID') || '').trim();
        if (req && byReq[req]) return;
        var pair = nm(cell(r, q, 'TRAINEE')) + '||' + String(cell(r, q, 'SKILL ID')).trim();
        out.push({ row: q.firstDataRow + i, requestId: req, skillId: String(cell(r, q, 'SKILL ID')).trim(),
                   pairHasSignoff: !!byPair[pair] });
      });
    }
    plan.phantomRecorded = out;
  })();

  // 5. closed decision-queue items with no matching decision record
  //    Phase 3b TR8: an item queueItemForMedicalDirectorV20_8_ selects is backed
  //    only by a filing the Medical Director's rule would accept: ROLE Medical
  //    Director and the filer is the Medical Director on record (rule K2,
  //    mdOnRecordMismatchV20_8_: the EMAIL ADDRESS on 16 when present, else
  //    FILED BY without one leading "Dr"), or, for a two-key release (an
  //    Advancement review), DECIDED BY 'Training + Medical Director', which only
  //    decisionAlerts_ writes once both keys are on file. Other items keep the
  //    rule below (any filing for the trainee and item type since it was raised).
  //    Round 3 TR19: typed text proves nothing, so 'Training + Medical Director'
  //    counts only when 16 DECISIONS RAW holds both release keys for the trainee
  //    since the item's Raised time (signaturesOnFileV19_, the rule the closure
  //    itself uses: a Division key, and a Medical Director key from the Medical
  //    Director on record, two different filers). An unreadable Raised time
  //    counts nothing. A closure that claims both keys is judged by that alone:
  //    the Medical Director's own filing, one key, does not back it.
  //    Round 4 TR22: and rule K1 first, as releaseKeysV20_8_: when the name
  //    is on more than one master row and not exactly one is active, no key
  //    counts and the claim is not backed.
  //    Round 5 TR31: only while MORE THAN ONE of those rows is active, the
  //    case releaseKeysV20_8_ refuses that no release can have resolved. With
  //    none active, the release itself has usually just closed the trainee's
  //    row (a re-enrolled trainee keeps an old cleared row beside it), so the
  //    closure is judged on 16 alone, as for an archived name.
  (function () {
    var out = [];
    var sh = getSheetOrNullV20_1_(TAB.QUEUE);
    var dec = readTableV20_1_(TAB.DECISIONS, 4);
    var decs = [];
    var mdRec = null;
    if (dec.ok) dec.rows.forEach(function (r) {
      var ts = parseDateSafeV20_1_(cell(r, dec, 'TIMESTAMP'));             // Phase 3b T-N2: by header
      var em = dec.col['EMAIL ADDRESS'] !== undefined ? cell(r, dec, 'EMAIL ADDRESS') : cell(r, dec, 'EMAIL');
      decs.push({ who: nm(cell(r, dec, 'TRAINEE')), item: String(cell(r, dec, 'ITEM TYPE')).trim(), ts: ts ? ts.getTime() : 0,
                  role: String(cell(r, dec, 'ROLE') == null ? '' : cell(r, dec, 'ROLE')).trim(),
                  by: cell(r, dec, 'FILED BY'), email: normalizeNameV20_1_(em) });
    });
    var bothKeysSinceRaised = function (r) {                               // round 3 TR19
      var at = readableDateV20_8_(r[DQ_COL_V20_8.FILED]);
      if (!at) return false;
      var name = cleanNameV20_1_(r[DQ_COL_V20_8.TRAINEE]);
      // Round 4 TR22: rule K1, as releaseKeysV20_8_ applies it before it counts
      // a key. A name on more than one master row with not exactly one active
      // counts no key, so a closure claiming both keys is not backed. A name no
      // longer on the master (archived) is judged on 16 alone, as before.
      var rec = traineeRecordV19_(name);
      if (rec && rec.ambiguous && rec.activeCandidates > 1) return false;     // round 5 TR31
      var sig = signaturesOnFileV19_(name, at.getTime());
      return !!(sig.ok && sig.keys[DUAL_ROLE_TRAINING_V19] && sig.keys[DUAL_ROLE_MEDICAL_V19]);
    };
    var mdFilingOnRecord = function (d) {                                  // Phase 3b TR8
      if (d.role !== DUAL_ROLE_MEDICAL_V19) return false;
      if (!mdRec) mdRec = medicalDirectorsOnRecordV20_8_();
      return mdOnRecordMismatchV20_8_({ by: cleanNameV20_1_(d.by), byKey: releaseFilerKeyV20_8_(d.by), email: d.email }, mdRec) === '';
    };
    if (sh && sh.getLastRow() >= 5) {
      sh.getRange(5, 1, sh.getLastRow() - 4, 9).getValues().forEach(function (r, i) {
        var who = nm(r[DQ_COL_V20_8.TRAINEE]);
        if (!who) return;
        var decision = String(r[DQ_COL_V20_8.DECISION] || '').trim();
        if (!decisionQueueRowClosedV20_8_(r)) return;
        var item = String(r[DQ_COL_V20_8.ITEM] || '').trim();
        var raised = parseDateSafeV20_1_(r[DQ_COL_V20_8.FILED]);
        var since = raised ? new Date(raised).setHours(0, 0, 0, 0) : 0;
        var forMd = queueItemForMedicalDirectorV20_8_(r);
        var claimsBothKeys = forMd && item.indexOf('Advancement review') === 0 &&
          String(r[DQ_COL_V20_8.DECIDED_BY] == null ? '' : r[DQ_COL_V20_8.DECIDED_BY]).trim() === 'Training + Medical Director';
        var match = claimsBothKeys ? bothKeysSinceRaised(r) :
          decs.some(function (d) {
            return d.who === who && d.item && item.indexOf(d.item) === 0 && d.ts >= since && (!forMd || mdFilingOnRecord(d));
          });
        if (match) return;
        out.push({ row: 5 + i, item: item.split(':')[0].trim(),
          bySystem: /trainee released/i.test(decision) || String(r[DQ_COL_V20_8.DECIDED_BY] || '').trim() === 'System' });
      });
    }
    plan.unbackedClosures = out;
  })();

  // 6. checkbox padding on 20 SKILL VALIDATION QUEUE: below the last real row
  //    (tail) AND inside the data (interior runs with a real row under them).
  (function () {
    var q = getSheetOrNullV20_1_(TAB.SKILL_VALIDATION);
    plan.padding = { lastReal: 0, lastRow: 0, rows: 0, tail: 0, interior: [], interiorRows: 0 };
    if (!q) return;
    var runs = paddingRunsV20_8_(q, 4);
    plan.padding = { lastReal: runs.lastReal, lastRow: runs.lastRow, rows: runs.tail, tail: runs.tail,
                     interior: runs.interior, interiorRows: runs.interiorRows };
  })();

  // 7. (round 8, D4) Skills Quick Log responses with no evidence rows
  plan.skillsGaps = skillsEvidenceGapsV20_8_();
  return plan;
}

/** READ-ONLY: every proposed historical correction, for human approval.
 *  Writes nothing, sends nothing, changes nothing. */
function reconciliationPreviewV20_8() {
  var deny8 = editorOnlyV20_8_('reconciliationPreviewV20_8'); if (deny8) return deny8;
  var p = reconciliationPlanV20_8_();
  var rowsOf = function (list, n) {
    return list.slice(0, n || 15).join(', ') + (list.length > (n || 15) ? ', ... (' + list.length + ' in all)' : '');
  };
  var groupsOf = function (g) {
    return g.groups.slice(0, 12).map(function (x) { return 'keep ' + x[0] + ' / review ' + x.slice(1).join(' ') ; })
      .join('; ') + (g.groups.length > 12 ? '; ... (' + g.groups.length + ' groups)' : '');
  };
  var L = ['RECONCILIATION PREVIEW — ' + SCEMS_VERSION + ' — READ ONLY, NOTHING IS CHANGED', ''];
  L.push('Each item is a PROPOSAL for a person to approve. None of it is applied by this tool.');
  L.push('');
  L.push('1. DUPLICATE ROWS  (settle through the approved settlement flow; never delete a record)');
  [['03 SELF-REFLECTION RAW', p.dupReflect], ['16 DECISIONS RAW', p.dupDecisions],
   ['19 SKILL EVIDENCE LOG (same event from two ingestions)', p.dupEvidence], ['17 TRAINEE ARCHIVE', p.dupArchive]]
    .forEach(function (x) {
      L.push('   ' + x[0] + ' : ' + (x[1].ok ? x[1].extra + ' extra row(s) in ' + x[1].groups.length + ' group(s)' : 'tab not found'));
      if (x[1].ok && x[1].groups.length) L.push('      ' + groupsOf(x[1]));
    });
  L.push('');
  L.push('2. EVIDENCE SHIFT DATE ONE DAY EARLY : ' + p.shifted.length + ' row(s) on ' + TAB.SKILL_EVIDENCE);
  if (p.shifted.length) L.push('      rows ' + rowsOf(p.shifted.map(function (x) { return x.row; })) +
    '  (details: skillShiftDateReportV20_8())');
  L.push('      Proposed: append superseding rows with the date the form held, after approval.');
  L.push('');
  L.push('3. REJECTED ONLY FOR "catalog row is not APPROVED", NOW APPROVED : ' + p.revalidate.length + ' row(s)');
  if (p.revalidate.length) L.push('      rows ' + rowsOf(p.revalidate.map(function (x) { return x.row; })));
  L.push('      Proposed: re-validate against today\'s criteria and APPEND new events; needs Training');
  L.push('      Division approval. Clinical criteria are unchanged.');
  L.push('');
  var noPair = p.phantomRecorded.filter(function (x) { return !x.pairHasSignoff; }).length;
  L.push('4. RECORDED QUEUE ROWS WITH NO SIGN-OFF RECORD FOR THEIR REQUEST : ' + p.phantomRecorded.length +
    ' (' + noPair + ' with no sign-off for that trainee and skill at all)');
  if (p.phantomRecorded.length) L.push('      ' + TAB.SKILL_VALIDATION + ' rows ' + rowsOf(p.phantomRecorded.map(function (x) { return x.row; })));
  L.push('      Proposed: human review of each; nothing is re-recorded automatically.');
  L.push('');
  var sys = p.unbackedClosures.filter(function (x) { return x.bySystem; }).length;
  L.push('5. CLOSED DECISION-QUEUE ITEMS WITH NO MATCHING 16 DECISIONS RAW RECORD : ' + p.unbackedClosures.length +
    (sys ? ' (' + sys + ' closed by the system when the trainee was released)' : ''));
  if (p.unbackedClosures.length) L.push('      ' + TAB.QUEUE + ' rows ' + rowsOf(p.unbackedClosures.map(function (x) { return x.row + ' ' + x.item; }), 10));
  L.push('      A Medical Director item counts as backed only by a filing in the Medical Director role by the Medical');
  L.push('      Director on record (rule K2), or, for a two-key release, DECIDED BY "Training + Medical Director" with both');
  L.push('      release keys on ' + TAB.DECISIONS + ' since the item was raised (the words alone back nothing).');
  L.push('      As for the release itself, no key counts while the name is on more than one row of ' + TAB.MASTER);
  L.push('      and not exactly one is active (rule K1). Here a closure is not backed while more than one of those');
  L.push('      rows is active; with none active (the release closed the row), it is judged on 16 alone, as when archived.');
  L.push('      Proposed: the Division Chief of Training reviews each closure by hand.');
  L.push('');
  var pd = p.padding;
  L.push('6. CHECKBOX PADDING ON ' + TAB.SKILL_VALIDATION + ' : ' + (pd.interiorRows + pd.tail) +
    ' row(s) hold only an unticked RECORD box or nothing (sheet reports last row ' + pd.lastRow + ').');
  L.push('      Inside the data (a real row below them) : ' + pd.interiorRows + ' row(s)' +
    (pd.interior.length ? ' in ' + pd.interior.length + ' run(s): rows ' + pd.interior.slice(0, 8).map(function (x) {
      return x.from + '-' + x.to + ' (' + x.rows + ')'; }).join(', ') + (pd.interior.length > 8 ? ', ...' : '') : ''));
  L.push('      Below the last real row (' + pd.lastReal + ') : ' + pd.tail + ' row(s)');
  L.push('      v20.8 appends a new request directly under the last real row (row ' + pd.lastReal + '), so the');
  L.push('      rows below it are skipped. Rows inside a run are NOT reused: while a real row sits under a run,');
  L.push('      new requests still land below the padding.');
  L.push('      Proposed (governed, after approval, on a backup first): delete the rows of each interior run');
  L.push('      (they hold no data), which moves the real rows under them up; write down the old and new row');
  L.push('      of each moved REQUEST ID, because 21 SKILL SIGN-OFF LOG SOURCE QUEUE ROW names the old row.');
  L.push('      Then remove the RECORD checkboxes from the tail rows. No decision or record changes.');
  L.push('      Queue rows already move without this step: every accepted skills submission, recorded decision');
  L.push('      (the RECORD tick), new master name and trainee closure rebuilds the matrix and re-sorts the whole');
  L.push('      queue by status, trainee and skill (existing behaviour, unless an OPEN row holds a draft), so');
  L.push('      SOURCE QUEUE ROW already names the row at the time of recording. Only this padding cleanup and a');
  L.push('      manual rebuildSkillMatrix() run are the governed steps; the routine rebuild and sort are not.');
  L.push('');
  var sg = p.skillsGaps;
  L.push('7. SKILLS QUICK LOG RESPONSES WITH NO EVIDENCE : ' + sg.none + ' of ' + sg.responses + ' response(s) on ' +
    sg.tabs.length + ' skills response tab(s) have no row on ' + TAB.SKILL_EVIDENCE + ' (' + sg.noneWithAnswers +
    ' with answers on a response tab; ' + sg.noneNoAnswers + ' with no answers on any tab). ' + sg.withEvidence +
    ' have evidence: ' + sg.accepted + ' with an ACCEPTED row, ' + (sg.withEvidence - sg.accepted) + ' with REJECTED rows only' +
    ' (' + sg.byResponseId + ' joined by response ID).');
  if (sg.none) L.push('      The ' + sg.none + ' with none, by ingestion ledger: ' + Object.keys(sg.noneLedger).map(function (k) {
    return k + ' ' + sg.noneLedger[k]; }).join(', ') + '. A replay skips a response the ledger already holds.' +
    ' The read-only listings reconcileIngestionV20_1 and catchUpUnprocessedPreview() list, by response ID, those the' +
    ' ledger holds only as a historical acknowledgement (HIST-, RECONCILED) with no evidence, for a person to review;' +
    ' they replay nothing.');
  sg.tabs.forEach(function (t) {
    L.push('      ' + t.name + ' (' + (t.title || 'form link not readable') + ') : ' + t.rows + ' response(s), ' +
      t.withEvidence + ' with evidence, ' + t.none + ' with none' +
      (t.alsoElsewhere ? ' (' + t.alsoElsewhere + ' of them also on another skills tab, counted once)' : ''));
  });
  L.push('      One response is one submit time on any skills tab. Joined to evidence by response ID when the tab\'s form');
  L.push('      can be opened; otherwise by trainee and FTO (read from whichever form version\'s columns hold them) and');
  L.push('      evidence written within an hour of the response or on its shift day. A name typed on the form that the');
  L.push('      writer resolved to another spelling is not matched this way: treat name-matched counts as a lower bound.');
  L.push('      Ledger rows for the Skills Quick Log forms: ' + (Object.keys(sg.ledger).length ? Object.keys(sg.ledger).map(function (k) {
    return k + ' ' + sg.ledger[k]; }).join(', ') : 'none') + (sg.nothingRecorded ? ' (' + sg.nothingRecorded +
    ' "nothing recorded": the replay found no tapped stage)' : '') + '.');
  L.push('      A replay is skipped for a response the ledger already holds, and records nothing for one whose answers');
  L.push('      are not on its tab (the questions it answered are no longer on the form; an older tab may hold them).');
  L.push('      Proposed (governed, owner approval; nothing runs from here): catchUpUnprocessedPreview() lists the');
  L.push('      responses never processed; after approval catchUpUnprocessed(), or replayResponseV20_1(formId, responseId)');
  L.push('      for one, replays them through onSkillsGridSubmitV20, which validates against today\'s roster, level and');
  L.push('      catalog and stamps today\'s time. The rest need Training Division review; nothing is backfilled.');
  L.push('');
  L.push('NOTHING WAS CHANGED.');
  var msg = L.join('\n');
  Logger.log(msg);
  return msg;
}
