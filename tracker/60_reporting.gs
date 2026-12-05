/**
 * SCEMS Field Training Tracker — 60_reporting
 *
 * Digests, scoreboards, snapshots and cards. Everything that gets read,
 * nothing that decides.
 *
 *
 * What the blocks these came from used to say, kept because for several
 * of them it is the only record of why they exist:
 *
 *   5. MONTHLY BACKUP SNAPSHOT
 *   Trustworthy analytics: canonical recomputation, DATA ERROR surfacing,
 *   reconciliation totals, and the read-only analytics verifier.
 *   PRINCIPLES
 *   - Metrics are computed from validated canonical data in code, not from
 *   IFERROR-wrapped mega-formulas. A failed prerequisite yields the
 *   literal string 'DATA ERROR' plus a health note — never a silent 0.
 *   - Bounds are dynamic: readers use header-mapped tables and last-row
 *   logic, never $5:$44-style fixed windows.
 *   - verifyAnalyticsV20_1() recomputes and COMPARES; it never writes.
 *   SCEMS v20.1.0i ADD-ON : FTO scoreboard
 *   SCEMS v20.1.0i ADD-ON : tab 13 redo
 */

/* ---- ported from zz (effective winner) ---- */
/** Builds the snapshot for one trainee. */
function handoverCardBodyV19_(traineeName) {
  var S = ss();
  var name = String(traineeName || '').trim();
  var rec = traineeRecordV19_(name);
  if (!rec) return null;
  // v20.8 (review6 finding 1): the joins below compare normalizeNameV20_1_ on
  // both sides. A caller may pass the cleaned master name, which has lost a
  // zero-width character the engine, view and matrix rows still hold.
  var key = normalizeNameV20_1_(name);
  if (!key) return null;                 // G5: a blank name matches no row

  var L = [];
  L.push('TRAINEE HANDOVER CARD');
  L.push('');
  L.push(name + '   ' + (rec.level || 'level not set'));
  L.push('Usual FTO : ' + (rec.fto || 'unassigned'));
  L.push('');

  // ---- where they are ----
  var e = null;
  var rows = engineValuesV20_8_(22);     // v20.8 (D-11): every engine row
  for (var i = 0; i < rows.length; i++) {
    if (normalizeNameV20_1_(rows[i][0]) === key) { e = rows[i]; break; }
  }
  L.push('WHERE THEY ARE');
  L.push('  Phase        : ' + (rec.phase || 'not set') +
         (e && e[20] ? ', day ' + e[20] : ''));
  if (e) {
    L.push('  Shifts       : ' + (e[19] || 'not recorded'));
    L.push('  Evaluations  : ' + (e[6] || 0) +
           (e[8] !== '' && e[8] !== null ? ', last one ' + e[8] + ' day(s) ago' : ', none yet'));
    if (e[9]) L.push('  Average      : ' + e[9] + (e[11] ? '   trend ' + e[11] : ''));
    L.push('  Status       : ' + (e[17] || 'not set'));
  }
  L.push('');

  // ---- what they are working on ----
  var focus = '';
  try {
    var v9 = S.getSheetByName('09 TRAINEE VIEW');
    if (v9) {
      var vr = viewRowsV20_8_(v9, 9);           // v20.8 (C5): every row, not 40
      for (var j = 0; j < vr.length; j++) {
        if (normalizeNameV20_1_(vr[j][0]) === key) { focus = String(vr[j][8] || ''); break; }
      }
    }
  } catch (err) {}
  L.push('WHAT THEY ARE WORKING ON');
  L.push('  ' + (focus || 'Not set. Agree a focus with them at the start of the shift.'));
  L.push('');

  // ---- skills ----
  var matrix = S.getSheetByName(TAB.SKILLS);
  var signed = [], progress = [], ready = [];
  if (matrix && matrix.getLastRow() >= 5) {
    matrix.getRange(5, 1, matrix.getLastRow() - 4, 20).getValues().forEach(function (r) {
      if (normalizeNameV20_1_(r[0]) !== key) return;
      var skill = String(r[1] || '');
      var readiness = String(r[6] || '');
      var signoff = String(r[7] || '');
      if (signoff === 'SIGNED OFF') signed.push(skill);
      else if (readiness === 'READY FOR VALIDATION') ready.push(skill);
      else if (readiness === 'IN PROGRESS') progress.push(skill);
    });
  }
  L.push('SKILLS');
  L.push('  Signed off (' + signed.length + ')');
  if (signed.length) {
    signed.slice(0, 12).forEach(function (s) { L.push('     ' + s); });
    if (signed.length > 12) L.push('     and ' + (signed.length - 12) + ' more');
  } else {
    L.push('     none yet');
  }
  L.push('');
  L.push('  In progress (' + progress.length + ')');
  if (progress.length) {
    progress.slice(0, 12).forEach(function (s) { L.push('     ' + s); });
    if (progress.length > 12) L.push('     and ' + (progress.length - 12) + ' more');
  } else {
    L.push('     none recorded');
  }
  if (ready.length) {
    L.push('');
    L.push('  Awaiting validation (' + ready.length + ')');
    ready.forEach(function (s) { L.push('     ' + s); });
    L.push('     These are with leadership. Do not sign them off yourself.');
  }
  L.push('');

  L.push('ON SHIFT');
  L.push('  Submit a Shift Evaluation before you go home, the same as their');
  L.push('  usual FTO would. Score what you actually saw. If a skill');
  L.push('  progressed, log it.');
  L.push('');
  L.push('  You are covering, so you are not expected to judge their whole');
  L.push('  progression. Record the shift you had with them.');
  L.push('');
  L.push('  Anything unsafe is a call to Division Chief Stuckey the same');
  L.push('  shift, then the Urgent Concern form.');
  L.push('');
  L.push('No patient names, dates of birth, or addresses. Call numbers only.');
  L.push('');
  L.push('This card is an operational snapshot. It does not carry concerns,');
  L.push('decisions, or another FTO\'s assessment of this trainee.');

  return L.join('\n');
}

/** Monday status cards — Active trainees only (Cleared / Closed do not get mail). */
function traineeStatusCards(e) {
  var deny8 = clockTriggerOnlyV20_8_('traineeStatusCards', e); if (deny8) return deny8;
  var S = ss();
  // v20.8 (Phase 3b TR10): every name-keyed map here has no prototype, so a
  // trainee named '__proto__' or 'constructor' is an ordinary name (it threw,
  // and stopped every card of the run).
  var emailByTrainee = Object.create(null);
  var skipped = [];
  // v20.8 (review6 finding 1): keyed by normalizeNameV20_1_. r.name is the
  // cleaned master name; the view row holds the raw text.
  // v20.8 round 8b (rule K1): a card goes to the one active master row of its
  // name. Two or more ACTIVE rows with one name are two people (or a mistake):
  // no card for that name - a card must never carry another person's record -
  // and the Training Division is told why. activeRowByNorm is the sheet row of
  // the active row, so a re-enrolled trainee's card is built from the 09
  // TRAINEE VIEW row on that row (the view mirrors 06, which mirrors 01, row
  // for row), not from the old enrolment's row.
  var activeRowsByNorm = Object.create(null), activeRowByNorm = Object.create(null), dupNorms = Object.create(null), dupNotes = [];
  activeTraineesV20_1_().forEach(function (r) {
    if (String(r.name).indexOf('EXAMPLE') === 0) return;
    (activeRowsByNorm[r.norm] = activeRowsByNorm[r.norm] || []).push(r);
  });
  Object.keys(activeRowsByNorm).forEach(function (norm) {
    var rs = activeRowsByNorm[norm];
    if (rs.length > 1) {
      dupNorms[norm] = true;
      dupNotes.push(rs[0].name + ' : ' + DUPLICATE_TRAINEE_PHRASE_V20_8 + ' (' + rs.length + ' active rows on ' +
        TAB.MASTER + ': ' + rs.map(function (x) { return x.row; }).join(', ') + ')');
      return;
    }
    activeRowByNorm[norm] = rs[0].row;
    if (rs[0].email) emailByTrainee[norm] = rs[0].email;
    else skipped.push(rs[0].name);
  });
  var view = viewRowsV20_8_(S.getSheetByName('09 TRAINEE VIEW'), 12);   // v20.8 (C5): every row, not 40
  var viewCount = Object.create(null);
  view.forEach(function (r) { var n = normalizeNameV20_1_(r[0]); if (n) viewCount[n] = (viewCount[n] || 0) + 1; });
  var sentN = 0, unsent = [], carded = Object.create(null), noViewRow = [];
  view.forEach(function (r, vi) {
    // v20.8 round 8b (G5): a name that cleans to '' matches no row (blank, spaces, invisible characters).
    var vNorm = normalizeNameV20_1_(r[0]);
    var email = vNorm && !dupNorms[vNorm] ? emailByTrainee[vNorm] : '';
    if (!r[0] || !email || String(r[0]).indexOf('EXAMPLE') === 0) return;
    // round 8b (K1): with more than one view row of the name, only the one on the active master row.
    if (viewCount[vNorm] > 1 && 5 + vi !== activeRowByNorm[vNorm]) return;
    if (carded[vNorm]) return;
    carded[vNorm] = true;
    if (!mailBudgetOkV20_2_('Trainee status cards', sentN + 1)) { unsent.push(String(r[0])); return; }
    var due = r[10] instanceof Date ? Utilities.formatDate(r[10], 'America/New_York', 'yyyy-MM-dd') : 'none scheduled';
    var body =
      'Your field training status, ' + r[0] + ':\n\n' +
      'Level: ' + r[1] + '  |  Entry Profile: ' + r[2] + '  |  ' + r[3] + '\n' +
      'Training shifts logged: ' + r[4] + '  |  Trend: ' + r[5] + '\n\n' +
      'A recent strength your FTO documented: ' + (r[6] || 'none logged yet') + '\n' +
      'Current improvement focus: ' + (r[7] || 'none logged yet') + '\n' +
      'Next shift focus: ' + (r[8] || 'set with your FTO') + '\n' +
      'Skills ready for leadership validation: ' + r[9] + '\n' +
      'Next decision due: ' + due + '\n' +
      'Note: ' + (r[11] || '') + '\n\n' +
      'Questions about your status go to your FTO or the Training and Compliance Officer.';
    sendMail_(email, 'Your Field Training Status : Week of ' +
      Utilities.formatDate(new Date(), 'America/New_York', 'yyyy-MM-dd'), body);
    sentN++;
  });
  reportBulkTruncationV20_2_('Trainee status cards', sentN, unsent);
  if (skipped.length) {
    sendMail_(CONFIG.TCO_EMAIL,
      'Trainee Cards : ' + skipped.length + ' Trainee(s) Have No Email on File',
      'These Active trainees received no status card because TRAINEE EMAIL on 01 TRAINEE MASTER is blank:\n\n' +
      skipped.join('\n') + '\n\nAdd their email addresses so they get their Monday card.');
  }
  // round 8b (K1): a name whose 09 TRAINEE VIEW rows could not be told apart gets no card either.
  Object.keys(emailByTrainee).forEach(function (norm) {
    if (viewCount[norm] > 1 && !carded[norm]) {
      noViewRow.push(activeRowsByNorm[norm][0].name + ' : ' + viewCount[norm] + ' rows on 09 TRAINEE VIEW have this ' +
        'name and none is on the active ' + TAB.MASTER + ' row (' + activeRowByNorm[norm] + ')');
    }
  });
  if (dupNotes.length || noViewRow.length) {
    sendMail_(CONFIG.TCO_EMAIL,
      'Trainee Cards : ' + (dupNotes.length + noViewRow.length) + ' Trainee(s) Not Sent a Card : TRAINING DIVISION COPY',
      'These names received no status card, because it could carry the wrong record (another person\'s, or an old enrolment\'s):\n\n' +
      dupNotes.concat(noViewRow).join('\n') +
      '\n\nCorrect 01 TRAINEE MASTER (one active row per trainee) so they get their Monday card.');
  }
  // v20.8 (Phase 3b TR1): the completion row the liveness check reads.
  scheduledJobDoneV20_8_('traineeStatusCards', e);
}

/* ---------------------------------------------------------------- *
 *  v20.8 round 8 (D10) : shared rule S. A trainee's shift.
 *
 *  01 TRAINEE MASTER SHIFT when that column exists and is non-blank;
 *  otherwise the SHIFT of the trainee's training officer on 22 FTO ROSTER,
 *  matched with normalizeNameV20_1_; otherwise unknown ('shift not
 *  recorded'). Two roster rows for one officer that disagree read as
 *  unknown: a digest is never sent to a guessed supervisor.
 * ---------------------------------------------------------------- */
// v20.8 round 8b (F5): also collapses internal whitespace, so 'A', 'a ' and ' a'
// (and 'A  Shift' / 'a shift') are one shift everywhere the key is used.
function shiftKeyV20_8_(v) { return normaliseUrgentTextV20_8_(v).replace(/\s+/g, ' ').toUpperCase(); }

/** Returns lookup(norm, fallbackFto) -> { shift, why }. Read-only. */
function traineeShiftsV20_8_() {
  // v20.8 (Phase 3b TR10): no prototype on the name-keyed maps ('__proto__'
  // or 'constructor' as an officer's or a trainee's name).
  var ftoShift = Object.create(null);
  rosterFtoRecordsV20_1_().forEach(function (f) {
    if (!f.norm) return;
    var sh = normaliseUrgentTextV20_8_(f.shift);
    if (!(f.norm in ftoShift)) ftoShift[f.norm] = sh;
    else if (shiftKeyV20_8_(ftoShift[f.norm]) !== shiftKeyV20_8_(sh)) ftoShift[f.norm] = null;   // conflicting rows
  });
  // v20.8 round 8b (F2, the shared rule K1 idea): two master rows with one
  // name (an old cleared row and an active one) are read from the single
  // active row. It took the first row, which could be the cleared one. Not
  // exactly one active row among them: the shift is unknown (fail closed).
  var master = Object.create(null), byNorm = Object.create(null);
  var t = readTableV20_1_(TAB.MASTER, 4);
  if (t.ok) {
    var cT = t.col['TRAINEE'], cF = t.col['ASSIGNED FTO'], cS = t.col['SHIFT'], cSt = t.col['SET STATUS'];
    t.rows.forEach(function (r) {
      var norm = normalizeNameV20_1_(cT === undefined ? '' : r[cT]);
      if (!norm) return;
      (byNorm[norm] = byNorm[norm] || []).push({ shift: cS === undefined ? '' : normaliseUrgentTextV20_8_(r[cS]),
        fto: cF === undefined ? '' : cleanNameV20_1_(r[cF]),
        closed: cSt === undefined ? false : INACTIVE_STATUS_RE_V20_8.test(String(r[cSt] || '')) });
    });
  }
  Object.keys(byNorm).forEach(function (norm) {
    var rs = byNorm[norm];
    if (rs.length === 1) { master[norm] = rs[0]; return; }
    var act = rs.filter(function (x) { return !x.closed; });
    master[norm] = act.length === 1 ? act[0] : { dup: true };
  });
  return function (norm, fallbackFto) {
    var m = master[norm] || { shift: '', fto: '' };
    if (m.dup) return { shift: '', why: 'more than one trainee row on ' + TAB.MASTER + ' matches this name' };
    if (m.shift) return { shift: m.shift, why: '' };
    var fto = m.fto || cleanNameV20_1_(fallbackFto || '');
    if (!fto) return { shift: '', why: 'no training officer recorded' };
    var fs = ftoShift[normalizeNameV20_1_(fto)];
    if (fs) return { shift: fs, why: '' };
    if (fs === null) return { shift: '', why: 'their training officer has two 22 FTO ROSTER rows with different shifts' };
    if (fs === '') return { shift: '', why: 'their training officer has no SHIFT on 22 FTO ROSTER' };
    return { shift: '', why: 'their training officer is not on 22 FTO ROSTER' };
  };
}

/* ---- ported from master (effective winner) ---- */
/** v3: branded HTML snapshot. */
function supervisorDigest(e) {
  var deny8 = clockTriggerOnlyV20_8_('supervisorDigest', e); if (deny8) return deny8;
  var S = ss();
  var ctl = S.getSheetByName(TAB.CONTROL);
  var threshold = ctl.getRange('B5').getValue();

  // v20.8 round 8 (D10): rule S. The shift comes from 01 TRAINEE MASTER SHIFT,
  // else the trainee's training officer on 22 FTO ROSTER. It came from the
  // control tab's F5:G29 FTO list, which nobody keeps, so every trainee
  // landed in an UNASSIGNED copy and no supervisor got a digest.
  var shiftOf = traineeShiftsV20_8_();

  var sup = ctl.getRange(5, 13, 4, 3).getValues();
  // v20.8 (Phase 3b TR10): every name- or shift-keyed map below has no
  // prototype: a trainee named 'constructor' read as active when closed,
  // and one named 'toString' lost its week on the card.
  var supByShift = Object.create(null);
  sup.forEach(function (r) {
    if (r[0]) supByShift[shiftKeyV20_8_(r[0])] = { name: r[1], email: r[2], label: normaliseUrgentTextV20_8_(r[0]) };
  });

  var view = viewRowsV20_8_(S.getSheetByName('09 TRAINEE VIEW'), 9);    // v20.8 (C5): every row, not 40
  var extras = Object.create(null);
  view.forEach(function (r) { if (r[0]) extras[r[0]] = { strength: r[6], focus: r[8] }; });

  var ev = S.getSheetByName(TAB.EVAL);
  var firstEval = Object.create(null);
  if (ev.getLastRow() >= 5) {
    ev.getRange(5, 1, ev.getLastRow() - 4, 7).getValues().forEach(function (r) {
      var t = r[2], dt = r[6];
      if (!t || !(dt instanceof Date)) return;
      if (!firstEval[t] || dt < firstEval[t]) firstEval[t] = dt;
    });
  }

  var activeNames = Object.create(null);
  // v20.8 (review6 finding 1): keyed by normalizeNameV20_1_; t.name is the
  // cleaned master name and the engine row holds the raw text.
  activeTraineesV20_1_().forEach(function (t) { activeNames[t.norm] = true; });

  // Trainees with no recorded shift, and trainees on a shift with no
  // supervisor on the control tab, go to the Training Division only, in one
  // copy, each labelled; a shift supervisor is told how many, never who.
  var TCO_COPY = 'TRAINING DIVISION COPY';
  // v20.8 round 8b (F5): one bucket per shift KEY (case and spaces ignored),
  // shown with one label: the control tab's text when the shift has a
  // supervisor, else the first text seen. 'A' and 'a' sent one supervisor two
  // partial digests.
  var byShift = Object.create(null), shiftLabel = Object.create(null), tcoLabel = Object.create(null), notRecorded = 0, noSupervisor = 0;
  engineRows_().forEach(function (r) {
    var name = r[0];
    if (!name || String(name).indexOf(TEST_PREFIX) === 0) return;
    var norm = normalizeNameV20_1_(name);
    if (!norm || !activeNames[norm]) return; // Cleared / Closed stay off the Monday digest; G5: a blank name is nobody
    var s8 = shiftOf(norm, r[3]);
    var key = shiftKeyV20_8_(s8.shift);
    if (key && !shiftLabel[key]) shiftLabel[key] = supByShift[key] ? (supByShift[key].label || s8.shift) : s8.shift;
    if (!s8.shift) {
      notRecorded++; key = TCO_COPY; tcoLabel[name] = 'shift not recorded (' + s8.why + ')';
    } else if (!supByShift[shiftKeyV20_8_(s8.shift)]) {
      noSupervisor++; key = TCO_COPY; tcoLabel[name] = s8.shift + ' shift, no supervisor for it on 00 README - CONTROL';
    }
    (byShift[key] = byShift[key] || []).push(r);
  });

  var now = new Date();
  var week = Utilities.formatDate(now, 'America/New_York', 'MMMM d, yyyy');

  var digestSent = 0, digestUnsent = [];
  Object.keys(byShift).forEach(function (shift) {
    if (!mailBudgetOkV20_2_('Supervisor digest', digestSent + 1)) {
      digestUnsent.push((shift === TCO_COPY ? TCO_COPY : shiftLabel[shift] || shift) + ' shift');
      return;
    }
    var cards = [], textBlocks = [];
    byShift[shift].forEach(function (r) {
      var name = r[0], level = r[1], fto = r[3] || 'unassigned', phase = String(r[4] || ''),
          evals = r[6] || 0, daysSince = r[8], avg = r[9], trend = r[11], status = r[17];
      var ex = extras[name] || {};
      var weeksIn = firstEval[name]
        ? Math.max(1, Math.round((now - firstEval[name]) / (7 * 86400000))) : 0;
      var overdue = (typeof daysSince === 'number') && daysSince > threshold;
      var ftoText;
      if (typeof daysSince !== 'number') ftoText = fto + ' : no evaluations submitted yet';
      else if (overdue) ftoText = fto + ' : PAPERWORK OVERDUE, last evaluation ' + daysSince + ' days ago';
      else ftoText = fto + ' : paperwork current';
      var trendWord = trend === 'Rising' ? 'improving' : trend === 'Falling' ? 'slipping' : trend === 'Steady' ? 'holding steady' : '';

      var o = {
        name: name, level: level, phaseNum: phase.replace('Phase ', '') || '?',
        weeksIn: weeksIn, evals: evals, avg: avg, trendWord: trendWord,
        strength: ex.strength || 'nothing documented yet',
        focus: ex.focus || 'set at the start of each shift',
        fto: fto, ftoText: ftoText, ftoOverdue: overdue,
        daysSince: daysSince, status: status
      };
      cards.push((shift === TCO_COPY ? '<div style="margin:0 16px 4px 16px;color:#8a1c1c;font-size:12px;font-weight:bold;">' +
        escHtmlV19_(name + ' : ' + tcoLabel[name]) + '</div>' : '') + traineeCard_(o));
      textBlocks.push(name + ' (' + level + ', ' + phase + '): ' +
        (shift === TCO_COPY ? tcoLabel[name] + '. ' : '') +
        evals + ' shifts, avg ' +
        (avg || 'n/a') + ', ' + (trendWord || 'no trend') + '. ' + ftoText + '. ' +
        statusMeta_(status, daysSince, fto).line);
    });
    var unknownLine = (shift !== TCO_COPY && notRecorded)
      ? notRecorded + ' active trainee(s) have no recorded shift; the Division Chief of Training has the list.' : '';
    var heading = shift === TCO_COPY ? TCO_COPY : (shiftLabel[shift] || shift) + ' SHIFT';
    var tcoParts = [];
    if (notRecorded) tcoParts.push(notRecorded + ' active trainee(s) with shift not recorded (no SHIFT on 01 TRAINEE MASTER or on their training officer\'s 22 FTO ROSTER row)');
    if (noSupervisor) tcoParts.push(noSupervisor + ' on a shift with no supervisor on 00 README - CONTROL (M5:O8)');

    var html = '' +
    '<div style="max-width:640px;margin:0 auto;background:#f4f1ea;font-family:Arial,Helvetica,sans-serif;padding-bottom:8px;">' +
      '<div style="background:#1d1b18;padding:22px 22px 18px 22px;border-bottom:4px solid #c9a227;">' +
        '<div style="color:#c9a227;font-size:12px;font-weight:bold;letter-spacing:2px;">SUMTER COUNTY EMS</div>' +
        '<div style="color:#f7f3ea;font-size:22px;font-weight:bold;margin-top:4px;">' + escHtmlV19_(heading) + '; FIELD TRAINING SNAPSHOT</div>' +
        '<div style="color:#b4ac9c;font-size:12px;margin-top:4px;">Week of ' + week + ' &nbsp;&middot;&nbsp; ' +
          (shift === TCO_COPY ? tcoParts.join('; ') : byShift[shift].length + ' trainee(s) on your shift') + '</div>' +
      '</div>' +
      '<div style="height:16px;"></div>' +
      cards.join('') +
      (unknownLine ? '<div style="margin:4px 16px 12px 16px;color:#5a5346;font-size:12px;">' + unknownLine + '</div>' : '') +
      '<div style="margin:4px 16px 16px 16px;padding:12px 16px;background:#1d1b18;border-radius:8px;color:#b4ac9c;font-size:11px;line-height:1.5;">' +
        'Questions or concerns about a trainee or an FTO go to the <b style="color:#c9a227;">Division Chief of Training</b>. ' +
        'A safety concern is a same-shift call or text, then the Urgent Concern form on the Hub.' +
      '</div>' +
    '</div>';

    var text = heading + '; FIELD TRAINING SNAPSHOT : Week of ' + week + '\n\n' +
      (shift === TCO_COPY ? tcoParts.join('\n') + '\n\n' : '') + textBlocks.join('\n\n') +
      (unknownLine ? '\n\n' + unknownLine : '');
    var target = shift === TCO_COPY ? null : supByShift[shift];
    if (!target) {
      sendHtmlMail_(CONFIG.TCO_EMAIL, 'Supervisor Snapshot : ' + [notRecorded ? notRecorded + ' with shift not recorded' : '',
        noSupervisor ? noSupervisor + ' on a shift with no supervisor' : ''].filter(String).join(', '), text, html);
    } else {
      sendHtmlMail_(String(target.email), (shiftLabel[shift] || shift) + ' Shift; Field Training Snapshot : ' + week, text, html);
    }
    digestSent++;
  });
  reportBulkTruncationV20_2_('Supervisor digest', digestSent, digestUnsent);
  Logger.log('HTML supervisor snapshots sent: ' + digestSent +
    (digestUnsent.length ? ' (' + digestUnsent.length + ' held back for quota)' : '') + '.');
  // v20.8 (Phase 3b TR1): the completion row the liveness check reads.
  scheduledJobDoneV20_8_('supervisorDigest', e);
}

/* ---- ported from master (effective winner) ---- */
function systemHeartbeat(e) {
  var deny8 = clockTriggerOnlyV20_8_('systemHeartbeat', e); if (deny8) return deny8;
  var problems = [];
  var S = ss();

  // 1. triggers armed
  var need = MANAGED_TRIGGER_HANDLERS;
  var have = {};
  ScriptApp.getProjectTriggers().forEach(function (t) { have[t.getHandlerFunction()] = true; });
  need.forEach(function (n) {
    if (!have[n]) problems.push('Trigger missing: ' + n + '. FIX: run installTriggers() once.');
  });

  // 2. forms alive, accepting, and feeding this workbook
  var ids = JSON.parse(PropertiesService.getScriptProperties().getProperty('FORM_IDS') || '[]');
  if (!ids.length) problems.push('No stored form IDs. FIX: forms may have been rebuilt outside the system.');
  ids.forEach(function (id) {
    try {
      var f = FormApp.openById(id);
      if (!f.isAcceptingResponses()) problems.push('Form not accepting responses: ' + f.getTitle() + '. FIX: open the form, Responses, toggle Accepting responses on.');
      var dest = '';
      try { dest = f.getDestinationId(); } catch (d) {}
      if (dest && dest !== S.getId()) problems.push('Form feeding the WRONG workbook: ' + f.getTitle() + '. FIX: relink via Form, Responses, destination.');
      if (!dest) problems.push('Form has no response destination: ' + f.getTitle() + '. FIX: relink to the tracker.');
    } catch (e) {
      problems.push('Form unreachable (deleted or permissions): id ' + id);
    }
  });

  // 3. critical tabs present
  [TAB.CONTROL, TAB.MASTER, TAB.EVAL, TAB.REFLECT, TAB.URGENT, TAB.SKILLS, TAB.ENGINE,
   TAB.QUEUE, '13 AUDIT - EXCEPTION LOG', TAB.DECISIONS, TAB.ARCHIVE, 'HOME',
   TAB.SKILL_EVIDENCE, TAB.SKILL_VALIDATION, TAB.SKILL_SIGNOFF].forEach(function (n) {
    if (!S.getSheetByName(n)) problems.push('Tab missing: ' + n + '. FIX: run repairControlAndEngine() or the matching builder.');
  });

  // 4. the engine is breathing
  try {
    var eng = S.getSheetByName(TAB.ENGINE);
    if (eng && !eng.getRange('R5').getFormula()) {
      problems.push('Status engine formulas are gone (R5 empty). FIX: run repairControlAndEngine(), then fixEngineOrder().');
    }
  } catch (e) {}

  // 5. backups current
  try {
    var folders = DriveApp.getFoldersByName(BACKUP_FOLDER);
    if (!folders.hasNext()) {
      problems.push('Backup folder missing. FIX: run monthlySnapshot() once.');
    } else {
      var files = folders.next().getFilesByType(MimeType.MICROSOFT_EXCEL);
      var newest = null;
      while (files.hasNext()) {
        var f2 = files.next();
        if (!newest || f2.getDateCreated() > newest) newest = f2.getDateCreated();
      }
      if (!newest) problems.push('No backup snapshot exists yet. FIX: SCEMS menu, Run backup snapshot now.');
      else if ((new Date() - newest) / 86400000 > 40) {
        problems.push('Newest backup is over 40 days old. FIX: run monthlySnapshot() and confirm the monthly trigger with installTriggers().');
      }
    }
  } catch (e) {}

  if (problems.length) {
    sendMail_(CONFIG.TCO_EMAIL + ',' + CONFIG.SUPERVISOR_EMAILS,
      'SYSTEM HEALTH : ' + problems.length + ' Issue(s) Need Attention : Field Training Tracker',
      'The weekly self-test found problems. Alerts and automation may not be reliable until these are fixed:\n\n' +
      problems.map(function (p, i) { return (i + 1) + '. ' + p; }).join('\n') +
      '\n\nThe system stays silent when healthy; this email only exists because something is broken.');
  }
  Logger.log('Heartbeat: ' + (problems.length ? problems.length + ' problem(s), email sent.' : 'all healthy, silent.'));
  // v20.8 (Phase 3b TR1): the completion row the liveness check reads.
  scheduledJobDoneV20_8_('systemHeartbeat', e);
}

/* ---- ported from master (effective winner) ---- */

function monthlySnapshot(e) {
  var deny8 = clockTriggerOnlyV20_8_('monthlySnapshot', e); if (deny8) return deny8;
  var S = ss();
  var url = 'https://docs.google.com/spreadsheets/d/' + S.getId() + '/export?format=xlsx';
  var blob = UrlFetchApp.fetch(url, {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }
  }).getBlob();
  var name = 'SCEMS_Tracker_Backup_' +
    Utilities.formatDate(new Date(), 'America/New_York', 'yyyy-MM-dd_HHmm') + '.xlsx';
  blob.setName(name);
  var folders = DriveApp.getFoldersByName(BACKUP_FOLDER);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(BACKUP_FOLDER);
  var file = folder.createFile(blob);
  sendMail_(CONFIG.SUPERVISOR_EMAILS,
    'SCEMS Tracker Backup Complete : ' + name,
    'Full workbook snapshot saved:\n' + file.getUrl());
  Logger.log('Backup saved: ' + file.getUrl());
  // v20.8 (Phase 3b TR1): the completion row the liveness check reads.
  scheduledJobDoneV20_8_('monthlySnapshot', e);
}

/** v20.8 round 8 (D15). Rows 5..n of 13 AUDIT - EXCEPTION LOG (A..G) whose
 *  trainee is not marked inactive on 01 TRAINEE MASTER, under the one
 *  active-trainee definition (closedTraineeNormsV20_8_). The matrix keeps a
 *  row for a Cleared or Closed trainee, so HOME NEEDS ACTION and the daily
 *  flag count listed people already out of training. A name not on the
 *  master is kept: a FLAG is never hidden for want of a match.
 *  v20.8 round 8b (F2, the shared rule K1 idea): when two master rows share a
 *  name, one cleared and one active, the active row decides. A row is dropped
 *  only when its name is closed AND no master row of that name is active,
 *  which is closedTraineeNormsV20_8_ since G2 (one definition everywhere). */
function activeAuditRowsV20_8_(au) {
  if (!au) return [];
  var closed = closedTraineeNormsV20_8_();
  return viewRowsV20_8_(au, 7).filter(function (r) { return !closed[normalizeNameV20_1_(r[0])]; });
}

/* ---- ported round 2 : HOME panel, rollup, trainee-skills views, consts ---- */

function collectActionItemsV19_() {
  var S = ss();
  var items = [];

  var threshold = 5;
  try {
    var t = S.getSheetByName(TAB.CONTROL).getRange('B5').getValue();
    if (Number(t) > 0) threshold = Number(t);
  } catch (e) {}

  // ---- trainees: overdue, and never started ----
  var eng = S.getSheetByName(TAB.ENGINE);
  if (eng) {
    // v20.8: active trainees only (no OVERDUE / DUE for the cleared or released).
    activeEngineRowsV20_8_(22).forEach(function (r) {
      var name = String(r[0] || '').trim();
      if (!name) return;
      if (String(r[21] || '').toUpperCase() === 'SNOOZED') return;

      var fto      = String(r[3] || '').trim() || 'no FTO assigned';
      var evals    = Number(r[6]) || 0;
      var daysSince= r[8] === '' || r[8] === null ? null : Number(r[8]);
      var dayInPhase = Number(r[20]) || 0;

      if (evals > 0 && daysSince !== null && daysSince > threshold) {
        items.push({
          sev: 'OVERDUE', sort: 10000 - daysSince, who: name,
          detail: daysSince + ' days since last evaluation',
          owner: fto, action: 'Chase the FTO for a shift evaluation'
        });
      } else if (evals === 0 && dayInPhase > START_GRACE_DAYS_V19) {
        items.push({
          sev: 'NOT STARTED', sort: 10000 - dayInPhase, who: name,
          detail: 'day ' + dayInPhase + ', no evaluation ever filed',
          owner: fto, action: 'Confirm training has actually begun'
        });
      }

      var review = String(r[17] || '');
      if (review.indexOf('Due') >= 0) {
        items.push({
          sev: 'DUE', sort: 5000, who: name, detail: review,
          owner: fto, action: 'File on the Decision Record form'
        });
      }
    });
  }

  // ---- decision queue ----
  var q = S.getSheetByName(TAB.QUEUE);
  if (q && q.getLastRow() >= 5) {
    var now = new Date();
    q.getRange(5, 1, Math.min(q.getLastRow() - 4, 296), 9).getValues().forEach(function (r) {
      var who = String(r[1] || '').trim();
      // Positional (DQ_COL_V20_8): F decision, I status. Either one closes it.
      if (!who || decisionQueueRowClosedV20_8_(r)) return;
      var due = r[4] instanceof Date ? r[4] : null;
      var breached = due && due.getTime() < now.getTime();
      var hrs = due ? Math.round((due.getTime() - now.getTime()) / 3600000) : null;
      items.push({
        sev: breached ? 'BREACHED' : 'DUE',
        sort: breached ? 100 : 4000,
        who: who,
        detail: String(r[2] || 'decision') +
                (breached ? ', PAST DEADLINE' : hrs !== null ? ', ' + hrs + 'h left' : ''),
        owner: String(r[3] || '').trim() || 'Division Chief of Training',
        action: 'File on the Decision Record form'
      });
    });
  }

  // ---- audit flags ----
  var au = S.getSheetByName('13 AUDIT - EXCEPTION LOG');
  if (au) {
    var labels = ['advancement vs score', 'reflection vs score',
                  'extreme score without narrative', 'silent record',
                  'FTO scope', 'phase mismatch'];
    // v20.8 (C5): every matrix row, not 40. Round 8 (D15): active trainees only.
    activeAuditRowsV20_8_(au).forEach(function (r) {
      var who = String(r[0] || '').trim();
      if (!who) return;
      var lit = [];
      for (var c = 1; c <= 6; c++) {
        if (String(r[c]).trim().toUpperCase() === 'FLAG') lit.push(labels[c - 1]);
      }
      if (!lit.length) return;
      items.push({
        sev: 'FLAG', sort: 200 - lit.length, who: who,
        detail: lit.join(', '),
        owner: 'Division Chief of Training',
        action: 'Review on tab 13 and log the reviewer and action'
      });
    });
  }

  // ---- skills ready for validation ----
  var sq = S.getSheetByName(TAB.SKILL_VALIDATION);
  if (sq && sq.getLastRow() >= 5) {
    sq.getRange(5, 1, Math.min(sq.getLastRow() - 4, 500), 12).getValues().forEach(function (r) {
      var who = String(r[1] || '').trim();
      if (!who || String(r[11]) !== 'OPEN') return;
      items.push({
        sev: 'SKILL', sort: 6000, who: who,
        detail: String(r[4] || 'skill ready for validation'),
        owner: 'Division Chief of Training',
        action: 'Record the decision on tab 20'
      });
    });
  }

  items.sort(function (a, b) {
    var ra = SEV_V19[a.sev].rank, rb = SEV_V19[b.sev].rank;
    if (ra !== rb) return ra - rb;
    return a.sort - b.sort;
  });
  return items;
}

function statusMeta_(status, daysSince, fto) {
  var s = String(status || '');
  if (s.indexOf('NRT') >= 0) return { color: '#8f1f12',
    line: 'Formal Not Responding to Training concern filed. Decision in progress with the Division Chief of Training.' };
  if (s.indexOf('Delayed') >= 0) return { color: '#c43a28',
    line: 'NEEDS ATTENTION: no evaluation in ' + daysSince + ' days. Check in with ' + (fto || 'the assigned FTO') + '.' };
  if (s.indexOf('Advancement') >= 0) return { color: '#c9a227',
    line: 'Up for advancement review. Decision due within 72 hours.' };
  if (s.indexOf('Needs Attention') >= 0) return { color: '#e0a11a',
    line: 'Scores running below standard. Coaching in progress; your awareness helps.' };
  if (s.indexOf('No Evals') >= 0) return { color: '#6f6a61',
    line: 'Just getting started. No evaluations on file yet.' };
  return { color: '#3f8f5a', line: 'On track. Nothing needs your attention.' };
}

function traineeCard_(o) {
  var meta = statusMeta_(o.status, o.daysSince, o.fto);
  var ftoDot = o.ftoOverdue ? '#c43a28' : (o.evals > 0 ? '#3f8f5a' : '#6f6a61');
  var avgPct = o.avg ? Math.round((o.avg / 5) * 100) : 0;
  var chip = function (txt, bg, fg) {
    return '<span style="display:inline-block;background:' + bg + ';color:' + fg +
      ';font-size:11px;font-weight:bold;padding:3px 10px;border-radius:10px;margin-right:6px;">' + txt + '</span>';
  };
  return '' +
  '<div style="background:#ffffff;border-left:7px solid ' + meta.color + ';border-radius:8px;' +
       'margin:0 16px 16px 16px;padding:16px 20px;box-shadow:0 1px 3px rgba(0,0,0,0.12);">' +
    '<div style="font-size:19px;font-weight:bold;color:#1d1b18;letter-spacing:0.5px;">' + o.name + '</div>' +
    '<div style="margin:8px 0 10px 0;">' +
      chip(o.level, '#1d1b18', '#c9a227') +
      chip('Phase ' + o.phaseNum + ' of 4', '#c9a227', '#1d1b18') +
      (o.weeksIn ? chip('Week ' + o.weeksIn, '#efe9db', '#6f6a61') : '') +
    '</div>' +
    '<div style="font-size:13px;color:#444;margin-bottom:10px;">' +
      '<b>' + o.evals + '</b> training shift' + (o.evals === 1 ? '' : 's') + ' evaluated' +
      (o.avg ? ' &nbsp;&middot;&nbsp; averaging <b>' + o.avg + ' / 5</b>' : '') +
      (o.trendWord ? ' &nbsp;&middot;&nbsp; ' + o.trendWord : '') +
    '</div>' +
    (o.avg ?
    '<div style="background:#efe9db;border-radius:6px;height:10px;margin:0 0 12px 0;">' +
      '<div style="background:' + meta.color + ';width:' + avgPct + '%;height:10px;border-radius:6px;"></div>' +
    '</div>' : '') +
    '<table style="font-size:13px;color:#333;border-collapse:collapse;width:100%;">' +
      '<tr><td style="color:#3f8f5a;font-weight:bold;width:110px;padding:3px 0;vertical-align:top;">Doing well</td>' +
          '<td style="padding:3px 0;">' + o.strength + '</td></tr>' +
      '<tr><td style="color:#8a6a1f;font-weight:bold;padding:3px 0;vertical-align:top;">Working on</td>' +
          '<td style="padding:3px 0;">' + o.focus + '</td></tr>' +
      '<tr><td style="color:#555;font-weight:bold;padding:3px 0;vertical-align:top;">FTO</td>' +
          '<td style="padding:3px 0;"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + ftoDot + ';margin-right:6px;"></span>' + o.ftoText + '</td></tr>' +
    '</table>' +
    '<div style="margin-top:12px;padding-top:10px;border-top:1px solid #eee;' +
         'font-size:13px;font-weight:bold;color:' + meta.color + ';">' + meta.line + '</div>' +
  '</div>';
}

function rollupCardV19_(f) {
  var INK = '#1d1b18', GOLD = '#c9a227', GOLDD = '#8a6a1f',
      RED = '#c43a28', GREEN = '#3f8f5a', MUTE = '#847d6d', HAIR = '#e8e4da';
  var attention = f.overdue;
  var edge = attention ? RED : (f.evals === 0 ? GOLD : GREEN);
  var pct = f.avg ? Math.round((f.avg / 5) * 100) : 0;
  var bar = attention ? RED : (f.avg && f.avg < 3 ? GOLD : GREEN);

  function badge(t, bg, fg) {
    if (!t) return '';
    return '<span style="display:inline-block;background:' + bg + ';color:' + fg +
      ';font:600 10px Arial,sans-serif;padding:3px 9px;border-radius:10px;' +
      'margin:0 5px 0 0;">' + escHtmlV19_(t) + '</span>';
  }

  var h = [];
  h.push('<div style="background:#ffffff;border:1px solid ' + HAIR +
    ';border-left:5px solid ' + edge + ';border-radius:8px;padding:15px 18px;margin:0 0 12px 0;">');

  h.push('<table cellpadding="0" cellspacing="0" style="width:100%;"><tr>');
  h.push('<td style="vertical-align:top;">');
  h.push('<div style="font:700 17px Arial,sans-serif;color:' + INK + ';">' +
    escHtmlV19_(f.name) + '</div>');
  h.push('<div style="margin:7px 0 0 0;">' +
    badge(f.level, INK, '#ffffff') +
    badge(f.phase ? f.phase + ' of 4' : '', GOLD, INK) +
    badge(f.fto, '#f1ede2', GOLDD) + '</div>');
  h.push('</td>');
  h.push('<td style="width:150px;text-align:right;vertical-align:top;">');
  if (f.evals > 0) {
    h.push('<div style="font:700 20px Arial,sans-serif;color:' + INK + ';">' +
      (f.avg ? f.avg : '-') + '<span style="font:400 12px Arial,sans-serif;color:' +
      MUTE + ';"> / 5</span></div>');
    h.push('<div style="font:11px Arial,sans-serif;color:' + MUTE + ';">' +
      f.evals + ' shift' + (f.evals === 1 ? '' : 's') +
      (f.trend ? ', ' + escHtmlV19_(f.trend.toLowerCase()) : '') + '</div>');
  } else {
    h.push('<div style="font:12px Arial,sans-serif;color:' + MUTE + ';">no shifts yet</div>');
  }
  h.push('</td></tr></table>');

  if (f.evals > 0) {
    h.push('<div style="background:#eee9dc;height:7px;border-radius:4px;overflow:hidden;margin:11px 0 0 0;">' +
      '<div style="background:' + bar + ';height:7px;width:' + pct + '%;"></div></div>');
  }

  h.push('<div style="margin:12px 0 0 0;padding:9px 12px;background:#faf8f2;' +
    'border-radius:5px;font:12px Arial,sans-serif;color:#4a453c;">' +
    '<b style="color:' + GOLDD + ';">Shift progress</b> &nbsp; ' +
    escHtmlV19_(f.progress) + '</div>');

  if (attention) {
    h.push('<div style="margin:10px 0 0 0;font:700 12px Arial,sans-serif;color:' + RED + ';">' +
      'NEEDS ATTENTION: no evaluation in ' + f.days + ' days, FTO ' +
      escHtmlV19_(f.fto) + '</div>');
  }
  h.push('</div>');
  return h.join('');
}

function snapshotFactsV19_(name) {
  var rec = traineeRecordV19_(name) || {};
  var e = null;
  var rows = engineValuesV20_8_(22);     // v20.8 (D-11): every engine row
  // v20.8 (review6 finding 1): weeklyRollup passes the cleaned master name; the
  // engine row holds the raw text, so both sides are normalised.
  var key = normalizeNameV20_1_(name);
  // v20.8 round 8b (G5): a name that cleans to '' matches no row, not even a blank engine row.
  for (var i = 0; key && i < rows.length; i++) {
    if (normalizeNameV20_1_(rows[i][0]) === key) { e = rows[i]; break; }
  }
  var days = e && e[8] !== '' && e[8] !== null ? Number(e[8]) : null;
  var dayInPhase = e ? Number(e[20]) || 0 : 0;
  var threshold = 5;
  try {
    var t = ss().getSheetByName(TAB.CONTROL).getRange('B5').getValue();
    if (Number(t) > 0) threshold = Number(t);
  } catch (err) {}

  return {
    name: name,
    level: rec.level || '',
    phase: rec.phase || '',
    week: dayInPhase > 0 ? 'Week ' + Math.ceil(dayInPhase / 7) : '',
    fto: rec.fto || 'unassigned',
    evals: e ? Number(e[6]) || 0 : 0,
    avg: e && e[9] ? Number(e[9]) : null,
    trend: e ? String(e[11] || '') : '',
    days: days,
    overdue: days !== null && days > threshold,
    strength: latestStrengthV19_(name),
    focus: latestFocusV19_(name)
  };
}

function progressLineV19_(name) {
  var p = shiftProgressV19_(name);
  if (!p.ok) return 'Progress unavailable : ' + p.why;
  if (p.evals === 0) {
    return 'No training shifts evaluated yet. ' + p.perPhase +
           ' required in ' + (p.phase || 'this phase') + '.';
  }
  var line = p.evals + ' training shift' + (p.evals === 1 ? '' : 's') +
             ' evaluated in total';
  if (p.phaseProgress) {
    line += '. ' + (p.phase || 'Current phase') + ': ' + p.phaseProgress;
  } else {
    line += '. ' + p.perPhase + ' required per phase.';
  }
  line += '.';
  if (p.metPhaseMin) {
    line += ' Minimum met, eligible to advance on competency.';
  }
  return line.replace(/\.\./g, '.');
}

function viewOverviewV19_(sh, name, rec, row) {
  var sk = traineeSkillsV19_(name);
  var events = traineeEventsV19_(name);
  // Phase 3b T-N7: only ACCEPTED rows count, as on 05 SKILLS PROGRESS.
  var counted = events.filter(function (e) { return e.accepted; });
  var notCounted = events.length - counted.length;

  // Phase 3b T-N6: a held skill is its own tile, not NOT STARTED. Five
  // tiles, one column each (B to F), inside the eight columns
  // buildTraineeSkillsViewV19 makes; the five add up to 05 for the trainee.
  var counts = [
    ['SIGNED OFF', sk.signed.length, TV.GREEN],
    ['READY', sk.ready.length, TV.GOLD],
    ['IN PROGRESS', sk.progress.length, TV.GOLDD],
    ['ON HOLD', sk.held.length, TV.RED],
    ['NOT STARTED', sk.notStarted.length, TV.MUTE]
  ];
  counts.forEach(function (c, i) {
    var col = 2 + i;
    sh.getRange(row, col).setValue(c[1])
      .setFontFamily('Oswald').setFontWeight('bold').setFontSize(22)
      .setFontColor(c[2]).setHorizontalAlignment('center')
      .setVerticalAlignment('middle').setBackground('#ffffff')
      .setBorder(true, true, false, true, false, false, TV.HAIR,
                 SpreadsheetApp.BorderStyle.SOLID);
    sh.getRange(row + 1, col).setValue(c[0])
      .setFontFamily('Oswald').setFontSize(8).setFontColor(TV.MUTE)
      .setHorizontalAlignment('center').setVerticalAlignment('top')
      .setBackground('#ffffff')
      .setBorder(false, true, true, true, false, false, TV.HAIR,
                 SpreadsheetApp.BorderStyle.SOLID);
  });
  sh.setRowHeight(row, 34); sh.setRowHeight(row + 1, 18);
  row += 3;

  row = tvBandV19_(sh, row, 'WHERE THEY ARE', TV.BLUE);
  var facts = [];
  try {
    var f = snapshotFactsV19_(name);
    facts.push(['Shifts evaluated', String(f.evals)]);
    if (f.avg) facts.push(['Average score', f.avg + ' / 5' + (f.trend ? ', ' + f.trend.toLowerCase() : '')]);
    facts.push(['Last evaluation', f.days === null ? 'none yet' : f.days + ' day(s) ago']);
    if (f.strength) facts.push(['Doing well', f.strength]);
    if (f.focus) facts.push(['Working on', f.focus]);
  } catch (e) {}
  try { facts.push(['Shift progress', progressLineV19_(name)]); } catch (e) {}
  facts.push(['Skill events logged', String(counted.length)]);
  if (notCounted) {
    facts.push(['Not counted', notCounted + ' row(s) on 19 SKILL EVIDENCE LOG are not ACCEPTED. ' +
      'Recent activity lists them with their result; no count on this page includes them.']);
  }
  facts.push(['Skills', traineeSkillTotalsLineV20_8_(sk)]);

  facts.forEach(function (f) {
    sh.getRange(row, 3).setValue(f[0])
      .setFontFamily('Inter').setFontWeight('bold').setFontSize(9)
      .setFontColor(TV.MUTE).setVerticalAlignment('middle');
    sh.getRange(row, 4, 1, 5).merge().setValue(f[1])
      .setFontFamily('Inter').setFontSize(10).setVerticalAlignment('middle')
      .setWrap(true);
    sh.setRowHeight(row, 22);
    row++;
  });
  row++;

  row = tvBandV19_(sh, row, 'WHAT HAPPENS NEXT', TV.GOLD);
  var next = [];
  if (sk.ready.length) {
    next.push(sk.ready.length + ' skill(s) are ready for validation. That is ' +
      'with leadership on tab 20, not with the trainee.');
  }
  if (sk.held.length) {
    next.push(sk.held.length + ' skill(s) on hold (' + traineeSkillStateCountsV20_8_(sk.held) +
      '). Each waits on the review or decision its status names; Skills remaining lists them.');
  }
  if (sk.progress.length) {
    next.push(sk.progress.length + ' skill(s) in progress. See Skills remaining ' +
      'for how far off each one is.');
  }
  if (sk.notStarted.length) {
    next.push(sk.notStarted.length + ' skill(s) not started yet.');
  }
  if (!events.length) {
    next.push('No skill events logged at all. If they have been on shift, the ' +
      'Skills Quick Log is not being submitted.');
  } else if (!counted.length) {
    next.push('No skill event has been accepted yet. ' + notCounted + ' row(s) were ' +
      'logged but not accepted; Recent activity shows why.');
  }
  if (!next.length) next.push('Nothing outstanding on skills.');

  next.forEach(function (t) {
    sh.getRange(row, 3, 1, 6).merge().setValue(t)
      .setFontFamily('Inter').setFontSize(10).setWrap(true)
      .setVerticalAlignment('middle');
    sh.setRowHeight(row, 24);
    row++;
  });
}

function viewActivityV19_(sh, name, row) {
  var events = traineeEventsV19_(name);
  var counted = events.filter(function (e) { return e.accepted; }).length;
  var shown = events.slice(0, 60);

  // Phase 3b T-N7: every row is listed, so nothing is hidden, and RESULT
  // says which ones count. Only ACCEPTED rows count, as on 05.
  row = tvBandV19_(sh, row, 'SKILL EVENTS   ' + counted + ' accepted and counted, ' +
    (events.length - counted) + ' not accepted and not counted, showing ' +
    shown.length + ', newest first', TV.BLUE);

  // T-N8: CALL REF is the call / scenario reference (production 'Call
  // number'), read by header; the FTO's narrative is not shown here.
  row = tvTableV19_(sh, row,
    ['DATE', 'SKILL', 'STAGE / OUTCOME', 'FTO', 'CALL REF', 'RESULT'],
    shown.map(function (e) {
      return [e.date, e.skill, [e.stage, e.outcome].filter(function (x) { return x; }).join(', '),
              e.fto, e.callRef, traineeEventResultV20_8_(e)];
    }), [2, 1]);

  if (shown.length) {
    sh.getRange(row - shown.length - 1, 3, shown.length, 1)
      .setNumberFormat('yyyy-mm-dd');
  }

  sh.getRange(row, 2, 1, 7).merge()
    .setValue('The full permanent record is on 19 SKILL EVIDENCE LOG. ' +
              'This page reads it and never writes to it. Only ACCEPTED rows count ' +
              'toward a skill, as on 05 SKILLS PROGRESS; the others are listed with ' +
              'their result so nothing is hidden.')
    .setFontFamily('Inter').setFontSize(8).setFontStyle('italic')
    .setFontColor(TV.MUTE).setWrap(true);
}

function viewSkillsByPhaseV19_(sh, name, row) {
  var all = traineeEventsV19_(name);
  // Phase 3b T-N7: only ACCEPTED rows count, as on 05 SKILLS PROGRESS.
  var events = all.filter(function (e) { return e.accepted; });
  var notCounted = all.length - events.length;
  if (!events.length) {
    sh.getRange(row, 3).setValue(all.length
      ? 'No accepted skill events for this trainee yet. ' + notCounted + ' row(s) on ' +
        '19 SKILL EVIDENCE LOG are not accepted and are not counted; Recent activity lists them.'
      : 'No skill events recorded for this trainee yet.')
      .setFontFamily('Inter').setFontSize(10).setFontColor(TV.MUTE);
    return;
  }

  var byPhase = Object.create(null), order = [];
  events.forEach(function (e) {
    var p = e.phase || 'Phase not recorded';
    if (!byPhase[p]) { byPhase[p] = Object.create(null); order.push(p); }
    if (!byPhase[p][e.skill]) {
      byPhase[p][e.skill] = { skill: e.skill, count: 0, stages: Object.create(null), last: null, ftos: Object.create(null) };
    }
    var s = byPhase[p][e.skill];
    s.count++;
    s.stages[e.stage] = (s.stages[e.stage] || 0) + 1;
    if (e.fto) s.ftos[e.fto] = true;
    if (!s.last || (e.date && e.date > s.last)) s.last = e.date;
  });
  order.sort();

  order.forEach(function (p) {
    var skills = Object.keys(byPhase[p]).sort().map(function (k) { return byPhase[p][k]; });
    row = tvBandV19_(sh, row, p.toUpperCase() + '   ' + skills.length +
      ' skill(s), ' + skills.reduce(function (a, s) { return a + s.count; }, 0) +
      ' event(s)', TV.BLUE);

    var rows = skills.map(function (s) {
      var stageStr = ['O', 'A', 'P', 'I'].filter(function (k) { return s.stages[k]; })
        .map(function (k) { return k + ' x' + s.stages[k]; }).join('  ');
      return [s.skill, s.count, stageStr,
              Object.keys(s.ftos).length, s.last || '', ''];
    });
    row = tvTableV19_(sh, row,
      ['SKILL', 'EVENTS', 'STAGES SEEN', 'FTOs', 'LAST SEEN', ''],
      rows, [1, 3]);
  });

  sh.getRange(row, 2, 1, 7).merge()
    .setValue('Stages: O observed, A assisted, P performed with coaching, ' +
              'I performed independently. Only ACCEPTED rows on 19 SKILL EVIDENCE LOG ' +
              'are counted' + (notCounted ? '; ' + notCounted + ' other row(s) are listed, ' +
              'not counted, on Recent activity.' : '.'))
    .setFontFamily('Inter').setFontSize(8).setFontStyle('italic')
    .setFontColor(TV.MUTE).setWrap(true);
}

function viewSkillsCompletedV19_(sh, name, row) {
  var sk = traineeSkillsV19_(name);

  row = tvBandV19_(sh, row, 'SIGNED OFF   ' + sk.signed.length + ' skill(s)', TV.GREEN);
  row = tvTableV19_(sh, row,
    ['SKILL', 'SUCCESSFUL', 'INDEPENDENT', 'DATES', 'SIGNED BY', 'SIGNED ON'],
    sk.signed.map(function (s) {
      return [s.skill, s.successful, s.independent, s.dates, s.signedBy, s.signedOn];
    }), [1, 3]);

  row = tvBandV19_(sh, row,
    'EVIDENCE COMPLETE, AWAITING VALIDATION   ' + sk.ready.length + ' skill(s)', TV.GOLD);
  sh.getRange(row, 3, 1, 6).merge()
    .setValue(sk.ready.length
      ? 'The trainee has done their part on these. They are waiting on a ' +
        'validation decision on tab 20, not on further work.'
      : 'Nothing waiting on a validation decision.')
    .setFontFamily('Inter').setFontSize(10).setWrap(true).setVerticalAlignment('middle');
  sh.setRowHeight(row, 24);
  row++;
  row = tvTableV19_(sh, row,
    ['SKILL', 'SUCCESSFUL', 'INDEPENDENT', 'DATES', 'FTOs', ''],
    sk.ready.map(function (s) {
      return [s.skill, s.successful, s.independent, s.dates, s.ftos, ''];
    }), [1, 4]);

  var total = sk.signed.length + sk.ready.length;
  var all = sk.all.length;
  // Phase 3b T-N6: the footer names every group, so the page reconciles with 05.
  sh.getRange(row, 2, 1, 7).merge()
    .setValue(total + ' of ' + all + ' skill(s) complete or awaiting validation. ' +
      traineeSkillTotalsLineV20_8_(sk) + ' The others, held skills included, are under ' +
      'Skills remaining. ' +
      'Meeting the evidence thresholds makes a skill eligible for validation. ' +
      'It does not sign it off. Sign-off is a documented human decision against ' +
      'the approved standard.')
    .setFontFamily('Inter').setFontSize(8).setFontStyle('italic')
    .setFontColor(TV.MUTE).setWrap(true);
}

function viewSkillsRemainingV19_(sh, name, rec, row) {
  var sk = traineeSkillsV19_(name);

  row = tvBandV19_(sh, row, 'SHIFTS', TV.BLUE);
  var line = '';
  try { line = progressLineV19_(name); } catch (e) { line = 'not available'; }
  sh.getRange(row, 3, 1, 6).merge().setValue(line)
    .setFontFamily('Inter').setFontSize(10).setWrap(true).setVerticalAlignment('middle');
  sh.setRowHeight(row, 24);
  row += 2;

  row = tvBandV19_(sh, row,
    'IN PROGRESS   ' + sk.progress.length + ' skill(s)', TV.GOLDD);
  sh.getRange(row, 3, 1, 6).merge()
    .setValue(sk.progress.length
      ? 'Started, but not yet enough evidence. The counts show how far along each one is.'
      : 'Nothing part way through.')
    .setFontFamily('Inter').setFontSize(10).setWrap(true).setVerticalAlignment('middle');
  sh.setRowHeight(row, 24);
  row++;
  row = tvTableV19_(sh, row,
    ['SKILL', 'SUCCESSFUL', 'INDEPENDENT', 'DATES', 'FTOs', 'STAGE REACHED'],
    sk.progress.map(function (s) {
      return [s.skill, s.successful, s.independent, s.dates, s.ftos, s.stage];
    }), [1, 4]);

  // Phase 3b T-N6: a held skill is listed as held, with the status the
  // matrix records, not as NOT STARTED.
  row = tvBandV19_(sh, row,
    'ON HOLD   ' + sk.held.length + ' skill(s)', TV.INK);
  sh.getRange(row, 3, 1, 6).merge()
    .setValue(sk.held.length
      ? 'The matrix holds these for a person\'s review or decision. STATUS is what ' +
        '05 SKILLS PROGRESS records for each one.'
      : 'Nothing on hold.')
    .setFontFamily('Inter').setFontSize(10).setWrap(true).setVerticalAlignment('middle');
  sh.setRowHeight(row, 24);
  row++;
  row = tvTableV19_(sh, row,
    ['SKILL', 'STATUS', 'SIGN-OFF', 'SUCCESSFUL', 'INDEPENDENT', 'STAGE REACHED'],
    sk.held.map(function (s) {
      return [s.skill, s.status, s.signoff, s.successful, s.independent, s.stage];
    }), [3, 2]);

  row = tvBandV19_(sh, row,
    'NOT STARTED   ' + sk.notStarted.length + ' skill(s)', TV.RED);
  row = tvTableV19_(sh, row, ['SKILL', 'STATUS', '', '', '', ''],
    sk.notStarted.map(function (s) { return [s.skill, s.status, '', '', '', '']; }), null);

  var left = sk.progress.length + sk.held.length + sk.notStarted.length;
  sh.getRange(row, 2, 1, 7).merge()
    .setValue(left + ' of ' + sk.all.length + ' skill(s) are in progress, on hold or ' +
      'not started. ' + traineeSkillTotalsLineV20_8_(sk) + ' Signed-off skills and skills ' +
      'ready for validation are under Skills completed.')
    .setFontFamily('Inter').setFontSize(8).setFontStyle('italic')
    .setFontColor(TV.MUTE).setWrap(true);
}

/** v20.8 (CONTRACT rule B', R3; the portal applies the same rule).
 *  The DECISION values that make a 16 DECISIONS RAW filing a release key.
 *  Values seen in production: Approved, Released, Reviewed : No Action. Only
 *  the affirmative two count; adding to this list is a policy decision. */
var RELEASE_KEY_DECISIONS_V20_8 = ['approved', 'released'];

/** v20.8 (rule B'). True only when a filing's DECISION can make it a release
 *  key: ITEM TYPE is 'Advancement review' and DECISION, normalised by the
 *  rule's Normalise (normalizeNameV20_1_), is exactly 'approved' or
 *  'released'. Anything else (e.g. 'Reviewed : No Action', blank, unknown) is
 *  not a key. Rule B' also requires PHASE AT DECISION to read as Phase 4 and
 *  the filing to be its role's newest in the window: see signaturesOnFileV19_.
 *  It used its own trim / collapse / lower-case, which kept U+00C2 and the
 *  zero-width characters the rule removes. */
function releaseKeyDecisionV20_8_(itemType, decision) {
  return normalizeNameV20_1_(itemType) === 'advancement review' &&
    RELEASE_KEY_DECISIONS_V20_8.indexOf(normalizeNameV20_1_(decision)) >= 0;
}

/** v20.8 (rule B' R3). The 16 DECISIONS RAW column that holds the phase a
 *  decision was made at: the one headed PHASE AT DECISION when there is one,
 *  else one headed PHASE. `col` is readTableV20_1_(...).col. The release-key
 *  reader and the stamp (stampDecisionPhaseV20_6_) both use it, so they never
 *  read and write different columns. They used to prefer PHASE. */
function decisionPhaseColumnV20_8_(col) {
  if (!col) return undefined;
  return col['PHASE AT DECISION'] !== undefined ? col['PHASE AT DECISION'] : col['PHASE'];
}

/** v20.8 (review4 finding 3). What to correct when the newest filing of a role
 *  is not a key because its PHASE AT DECISION does not read as Phase 4 (R3).
 *  decisionAlerts_ stamps that cell from CURRENT PHASE on 01 TRAINEE MASTER
 *  when the filing arrives, so the fix is never the old row: it is the master,
 *  then a new filing by that role (which is stamped afresh). The text used to
 *  stop at 'not Phase 4' and did not say what to change. */
function phaseStampFixV20_8_(trainee, role, blank) {
  var phase = DUAL_SIGNOFF_PHASE_V19;
  return 'To correct it: make sure ' +
    (blank ? 'the TRAINEE name on the filing matches ' + TAB.MASTER + ' and CURRENT PHASE there reads ' + phase
           : 'CURRENT PHASE for ' + trainee + ' on ' + TAB.MASTER + ' reads ' + phase + ' (for example "' + phase + '")') +
    ', then the ' + role + ' must file the Advancement review again. The new filing is stamped from the master, ' +
    'and the old row stays on ' + TAB.DECISIONS + ' as the record';
}

/** v20.8 (rule K2, round 8; release-key-vectors.json R9). The words every
 *  release reason uses when a Medical Director filing is not by the Medical
 *  Director on record. */
var MD_NOT_ON_RECORD_PHRASE_V20_8 = 'Medical Director filing could not be matched to the Medical Director on record';

/** v20.8 (rule K2). A filer's name as the release rule compares it: the R9
 *  reading, normalised and with ONE leading title removed (/^dr(\.\s*|\s+)/:
 *  'Dr. Syn Turner', 'Dr.Syn Turner', 'dr syn turner' -> 'syn turner'; 'Drew
 *  Syn' is unchanged; 'Dr. Dr. Syn' -> 'dr. syn'). */
function releaseFilerKeyV20_8_(v) {
  return normalizeNameV20_1_(v).replace(/^dr(\.\s*|\s+)/, '');
}

/** v20.8 (round 8b, F8). The words a reason uses for a FILED BY that is only a
 *  title ('Dr.'): its filer key is '', so it is a blank FILED BY (R3). */
var RELEASE_TITLE_ONLY_PHRASE_V20_8 = 'a title with no name';

/** v20.8 (round 8b). Header -> column index for the release-key reads, the
 *  way the portal reads a header (readTabUncachedV1_ + headerIndexV1_):
 *  trimmed, upper-cased, every run of whitespace read as one space, so
 *  'Email  Address' is EMAIL ADDRESS in both projects; when two headers read
 *  the same, the rightmost wins, as in the portal. readTableV20_1_'s own
 *  map does not collapse inner whitespace, so the tracker used to miss a
 *  column the portal read, and the two judged the same sheet differently. */
function releaseHeaderColsV20_8_(t) {
  var m = {};
  (t && t.headers || []).forEach(function (h, i) {
    var k = String(h == null ? '' : h).trim().toUpperCase().replace(/\s+/g, ' ');
    if (k) m[k] = i;
  });
  return m;
}

/** v20.8 (rule K2, round 8; R9). The Medical Director(s) on record: every
 *  90 PERSON REGISTRY row (header row 4) whose ROLE normalises to 'medical
 *  director' and whose ACTIVE normalises to '', 'y' or 'yes' (no ACTIVE column
 *  is the registry's default Y). Columns by header: DISPLAY NAME (else NAME),
 *  EMAIL, ROLE, ACTIVE; NORMALIZED NAME is not used. READ-ONLY.
 *  Returns { ok, problem, rows: [{ name, nameKey, email }] }; ok is false, with
 *  the problem in words, when no such row can be read. */
function medicalDirectorsOnRecordV20_8_() {
  var out = { ok: false, problem: '', rows: [] };
  var t = readTableV20_1_(TAB.REGISTRY, 4);
  if (!t.ok) { out.problem = 'there is no ' + TAB.REGISTRY + ' tab in this spreadsheet'; return out; }
  var c = releaseHeaderColsV20_8_(t);         // round 8b: headers read as the portal reads them
  var iName = c['DISPLAY NAME'] !== undefined ? c['DISPLAY NAME'] : c['NAME'];
  var iEmail = c['EMAIL'], iRole = c['ROLE'], iActive = c['ACTIVE'];
  if (iName === undefined || iRole === undefined) {
    out.problem = TAB.REGISTRY + ' has no ' + (iName === undefined ? 'DISPLAY NAME' : 'ROLE') + ' column';
    return out;
  }
  t.rows.forEach(function (r) {
    if (normalizeNameV20_1_(r[iRole]) !== 'medical director') return;
    var a = iActive === undefined ? '' : normalizeNameV20_1_(r[iActive]);
    if (a !== '' && a !== 'y' && a !== 'yes') return;
    out.rows.push({ name: cleanNameV20_1_(r[iName]), nameKey: releaseFilerKeyV20_8_(r[iName]),
                    email: iEmail === undefined ? '' : normalizeNameV20_1_(r[iEmail]) });
  });
  out.ok = out.rows.length > 0;
  if (!out.ok) {
    out.problem = 'there is no active Medical Director on ' + TAB.REGISTRY + ' (no row whose ROLE is Medical Director ' +
      'with ACTIVE Y or blank)';
  }
  return out;
}

/** v20.8 (rule K2, R9; Phase 3b T-N1). THE test of whether a filing is by the
 *  Medical Director on record, for the Paramedic release key
 *  (signaturesOnFileV19_) and the clinical-disagreement closure
 *  (decisionAlerts_). A verified email decides when the filing has one (it
 *  must equal the EMAIL of an active Medical Director row); otherwise FILED BY,
 *  normalised with one leading title removed, must equal such a row's DISPLAY
 *  NAME read the same way, and not be empty. `filing` is { by, byKey, email }:
 *  FILED BY cleaned, releaseFilerKeyV20_8_(FILED BY), and the verified email
 *  normalised ('' when there is none). `onRecord` is
 *  medicalDirectorsOnRecordV20_8_(), read here when not passed. READ-ONLY.
 *  Returns '' for a match, otherwise the detail the K2 reason gives in
 *  brackets after MD_NOT_ON_RECORD_PHRASE_V20_8. */
function mdOnRecordMismatchV20_8_(filing, onRecord) {
  var rec = onRecord || medicalDirectorsOnRecordV20_8_();
  var f = filing || {};
  var matched = rec.ok && rec.rows.some(function (p) {
    return f.email ? (p.email !== '' && p.email === f.email) : (p.nameKey !== '' && p.nameKey === f.byKey);
  });
  if (matched) return '';
  return !rec.ok ? rec.problem
    : (f.email ? 'the verified email on the filing is not the EMAIL of an active Medical Director row on ' + TAB.REGISTRY
      : 'FILED BY "' + (f.by || '') + '" is not the DISPLAY NAME of an active Medical Director row on ' + TAB.REGISTRY +
        ' (a leading "Dr" is ignored)');
}

/** v20.8 (rule B' R3, R4; releaseKeysV20_8_ is the caller and decides the
 *  window). READ-ONLY. For each release role, the NEWEST Advancement review
 *  filing on 16 DECISIONS RAW for this trainee (names normalised) whose
 *  TIMESTAMP is at or after sinceMs; on equal TIMESTAMPs the row lower on the
 *  sheet is the newer. That filing alone is the role's word: it is a key only
 *  if DECISION is Approved / Released (releaseKeyDecisionV20_8_), PHASE AT
 *  DECISION reads as Phase 4 (dualSignoffPhaseV20_8_, the R1 reading), and
 *  FILED BY is not blank. A TIMESTAMP that readableDateV20_8_ cannot read
 *  leaves the filing out (R6). An earlier affirmative
 *  filing does not survive a later non-qualifying one from the same role, and
 *  a newest filing with a blank FILED BY is not a key in its own role (the
 *  role whose filing it is must re-file with a name). Then the two keys must
 *  come from two different FILED BY values; when they are the same person,
 *  the Medical Director key does not count. v20.8 (round 8): the Medical Director's
 *  newest filing is a key only from the Medical Director on record (rule K2,
 *  medicalDirectorsOnRecordV20_8_), and the same person is also the same
 *  FILED BY without a leading title, or the same verified email (R4 v5).
 *
 *  v20.8 (Phase 2d): a blank FILED BY used to void the Medical Director key
 *  whichever role's filing was blank, so a blank Division filing sent the
 *  Medical Director a request that no Medical Director filing could satisfy.
 *
 *  It used to take every affirmative filing since the queue row (or every
 *  filing ever, when there was no open row), skip the non-qualifying ones,
 *  and never read PHASE AT DECISION, so a Division "Released" followed by the
 *  same Division Chief's "Reviewed : No Action" still counted, and the Phase 3
 *  -> 4 entry approval could stand in for the release key.
 *
 *  Columns are found by header (PHASE AT DECISION first, then PHASE, exactly
 *  as stampDecisionPhaseV20_6_ writes it); a missing column fails closed.
 *  Returns { ok, problem, newest: {role: filing|null}, keys: {role: filing},
 *  sameFiler }. A filing is { row, ts, when, role, by, byNorm, byKey, email,
 *  decision, rationale, effective, phaseAtDecision, key, whyNot }. */
function signaturesOnFileV19_(trainee, sinceMs) {
  var TR = DUAL_ROLE_TRAINING_V19, MDR = DUAL_ROLE_MEDICAL_V19;
  var out = { ok: false, problem: '', newest: {}, keys: {}, sameFiler: false };
  out.newest[TR] = null; out.newest[MDR] = null;
  if (typeof sinceMs !== 'number' || !isFinite(sinceMs)) {
    out.problem = 'No window was given, so no filing on ' + TAB.DECISIONS + ' can count (fail closed).';
    return out;
  }
  var t = readTableV20_1_(TAB.DECISIONS, 4);
  if (!t.ok) {
    out.problem = TAB.DECISIONS + ' is not in this spreadsheet, so neither release key can be read (fail closed).';
    return out;
  }
  var c = releaseHeaderColsV20_8_(t);         // round 8b: headers read as the portal reads them
  var col = {
    'TIMESTAMP': c['TIMESTAMP'], 'FILED BY': c['FILED BY'], 'ROLE': c['ROLE'], 'TRAINEE': c['TRAINEE'],
    'ITEM TYPE': c['ITEM TYPE'], 'DECISION': c['DECISION'],
    'PHASE AT DECISION': decisionPhaseColumnV20_8_(c)
  };
  var missing = Object.keys(col).filter(function (k) { return col[k] === undefined; });
  if (missing.length) {
    out.problem = TAB.DECISIONS + ' has no ' + missing.join(', ') + ' column, so the release keys cannot be read (fail closed).';
    return out;
  }
  // v20.8 (rule K2, R9): the verified email, when the Decision Record form collects it
  var iEmail = c['EMAIL ADDRESS'] !== undefined ? c['EMAIL ADDRESS'] : c['EMAIL'];
  out.ok = true;
  var want = normalizeNameV20_1_(trainee);
  if (!want) return out;
  var roleByNorm = Object.create(null);           // Phase 3b TR10: a ROLE cell 'constructor' is no role
  roleByNorm[normalizeNameV20_1_(TR)] = TR; roleByNorm[normalizeNameV20_1_(MDR)] = MDR;
  var text = function (r, i) { return i === undefined ? '' : String(r[i] == null ? '' : r[i]).trim(); };
  t.rows.forEach(function (r, i) {
    if (normalizeNameV20_1_(r[col['TRAINEE']]) !== want) return;
    if (normalizeNameV20_1_(r[col['ITEM TYPE']]) !== 'advancement review') return;
    // v20.8 (rule B' R6): a filing whose TIMESTAMP is not readable is ignored
    var when = readableDateV20_8_(r[col['TIMESTAMP']]);
    if (!when || when.getTime() < sinceMs) return;
    var role = roleByNorm[normalizeNameV20_1_(r[col['ROLE']])];
    if (!role) return;
    var f = { row: t.firstDataRow + i, ts: when.getTime(), when: when, role: role,
              by: cleanNameV20_1_(r[col['FILED BY']]), byNorm: normalizeNameV20_1_(r[col['FILED BY']]),
              byKey: releaseFilerKeyV20_8_(r[col['FILED BY']]),
              email: iEmail === undefined ? '' : normalizeNameV20_1_(r[iEmail]),
              decision: text(r, col['DECISION']), rationale: text(r, c['RATIONALE']),
              effective: c['EFFECTIVE DATE'] === undefined ? '' : r[c['EFFECTIVE DATE']],
              phaseAtDecision: text(r, col['PHASE AT DECISION']), key: false, whyNot: '' };
    var prev = out.newest[role];
    if (!prev || f.ts >= prev.ts) out.newest[role] = f;        // a tie goes to the later row
  });
  var who = cleanNameV20_1_(trainee);
  var onRecord = null;                       // 90 PERSON REGISTRY, read once and only when needed
  [TR, MDR].forEach(function (role) {
    var f = out.newest[role];
    if (!f) return;
    var no = [], fix = '';
    if (!releaseKeyDecisionV20_8_('Advancement review', f.decision)) {
      no.push('reads ' + (f.decision ? '"' + f.decision + '"' : 'blank (no decision)') +
        ', which is not a release key: only Approved or Released counts');
    }
    // v20.8 (rule B' R3): the R1 reading, so a stamp copied as '4' or 'P4' counts
    if (!dualSignoffPhaseV20_8_(f.phaseAtDecision)) {
      no.push(f.phaseAtDecision
        ? 'is stamped PHASE AT DECISION "' + f.phaseAtDecision + '" (' + TAB.DECISIONS + ' row ' + f.row +
          '), which does not read as ' + DUAL_SIGNOFF_PHASE_V19 + ' (the stamp is CURRENT PHASE as it stood on ' +
          TAB.MASTER + ' when the filing arrived)'
        : 'has a blank PHASE AT DECISION (' + TAB.DECISIONS + ' row ' + f.row + '), so it cannot be shown to be a ' +
          DUAL_SIGNOFF_PHASE_V19 + ' decision (the common causes of a blank stamp are: the trainee name on the filing matched no ' +
          // review5 finding 3: a blank CURRENT PHASE is stamped '' and writes no log row
          'row on ' + TAB.MASTER + ', or CURRENT PHASE was blank on ' + TAB.MASTER + ' when the filing arrived, ' +
          'or the stamp failed: see DECISION PHASE NOT STAMPED on ' + TAB.LOG + ', ' +
          // review6 finding 2: decisionAlerts_ threw before the stamp, or the run died
          // after the mirror. No DECISION PHASE NOT STAMPED row is written then.
          'or the routing step did not run for that filing (FORM ROUTING FAILED AFTER MIRROR on ' + TAB.LOG +
          ', or its ' + TAB.LEDGER + ' row))');
      fix = phaseStampFixV20_8_(who, role, !f.phaseAtDecision);
    }
    if (!f.byKey) {
      // round 8b (F8): blank once one leading title is removed (R3, R9): 'Dr.' alone names nobody, and a
      // filer key of '' would otherwise match every other '' (R4's same-person test)
      no.push('has a blank FILED BY' + (f.by ? ' (it reads "' + f.by + '", ' + RELEASE_TITLE_ONLY_PHRASE_V20_8 + ')' : '') +
        ', so it cannot be shown who filed it: the ' + role + ' must file again with a name');
    } else if (role === MDR) {
      // v20.8 (rule K2, R9): the Medical Director key counts only from the
      // Medical Director on record. A verified email decides when the filing
      // has one; otherwise FILED BY, with one leading title ignored. It used to
      // be any FILED BY at all under the Medical Director role (Phase 3 D6).
      // Phase 3b T-N1: the test is mdOnRecordMismatchV20_8_, which the
      // clinical-disagreement closure (decisionAlerts_) uses too.
      if (!onRecord) onRecord = medicalDirectorsOnRecordV20_8_();
      var notOnRecord = mdOnRecordMismatchV20_8_(f, onRecord);
      if (notOnRecord) {
        no.push('is not a release key: ' + MD_NOT_ON_RECORD_PHRASE_V20_8 + ' (' + notOnRecord +
          '): the Medical Director on record must file the Advancement review, ' +
          'or ' + TAB.REGISTRY + ' must be corrected');
      }
    }
    f.key = !no.length;
    f.whyNot = no.join(', and ') + (fix ? '. ' + fix : '');
    if (f.key) out.keys[role] = f;
  });
  // v20.8 (rule B' R4 v5): the same person is the same FILED BY once one
  // leading title is removed, or the same verified email on both filings.
  var samePerson = function (a, b) { return a.byKey === b.byKey || (a.email !== '' && a.email === b.email); };
  if (out.keys[TR] && out.keys[MDR] && samePerson(out.keys[TR], out.keys[MDR])) {
    out.sameFiler = true;                  // one person filed under both roles: one key, not two
    delete out.keys[MDR];
  } else if (out.keys[TR] && out.newest[MDR] && !out.keys[MDR] && out.newest[MDR].byNorm &&
             samePerson(out.keys[TR], out.newest[MDR])) {
    out.newest[MDR].sameAsDivision = true; // not a key anyway; the reason also says it is the same person
  }
  return out;
}

/* [var DIGEST_COPY_TO_V19 : defined above] */


/* ---- ported round 3 : trainee-view card helpers ---- */

function latestFocusV19_(traineeName) {
  try {
    var v9 = ss().getSheetByName('09 TRAINEE VIEW');
    if (!v9) return '';
    var rows = viewRowsV20_8_(v9, 9);             // v20.8 (C5): every row, not 40
    var key = normalizeNameV20_1_(traineeName);   // v20.8 (review6 finding 1): both sides normalised
    if (!key) return '';                          // G5: a blank name matches no row
    for (var i = 0; i < rows.length; i++) {
      if (normalizeNameV20_1_(rows[i][0]) === key) {
        return String(rows[i][8] || '').trim();
      }
    }
  } catch (e) {}
  return '';
}

function latestStrengthV19_(traineeName) {
  var ev = ss().getSheetByName(TAB.EVAL);
  if (!ev || ev.getLastRow() < 5) return '';
  var rows = ev.getRange(5, 1, ev.getLastRow() - 4, 24).getValues();
  var key = normalizeNameV20_1_(traineeName);     // v20.8 (review6 finding 1): both sides normalised
  if (!key) return '';                            // G5: a blank name matches no row
  for (var i = rows.length - 1; i >= 0; i--) {
    if (normalizeNameV20_1_(rows[i][2]) !== key) continue;
    var s = String(rows[i][21] || '').trim();
    if (s) return s;
  }
  return '';
}

function shiftProgressV19_(name) {
  var rec = traineeRecordV19_(name);
  if (!rec) return { ok: false, why: 'not on the Trainee Master' };

  var mins = phaseMinimumsV19_();
  var perPhase = mins[rec.level];
  if (!perPhase) {
    return { ok: false, why: 'no minimum set for ' + (rec.level || 'this level') };
  }

  var evals = 0, phaseProgress = '';
  var rows = engineValuesV20_8_(22);     // v20.8 (D-11): every engine row
  var key = normalizeNameV20_1_(name);   // v20.8 (review6 finding 1): both sides normalised
  for (var i = 0; key && i < rows.length; i++) {   // G5: a blank name matches no row
    if (normalizeNameV20_1_(rows[i][0]) === key) {
      evals = Number(rows[i][6]) || 0;
      phaseProgress = String(rows[i][19] || '').trim();
      break;
    }
  }

  return {
    ok: true,
    level: rec.level,
    phase: rec.phase,
    evals: evals,
    perPhase: perPhase,
    phaseProgress: phaseProgress,
    metPhaseMin: /^Met/i.test(phaseProgress)
  };
}

/** Phase 3b T-N7 / T-N8. The 19 SKILL EVIDENCE LOG columns the 23 TRAINEE
 *  SKILLS views read, found by header. readTableV20_1_ answers a renamed
 *  header to its canonical name, so production's 'Call number' is CALL /
 *  SCENARIO REF (column O; column P, 'What the FTO wrote', is the EVIDENCE
 *  NOTE narrative) and 'Accepted?' is VALIDATION RESULT. A header the sheet
 *  does not carry falls back to its place in SKILL_EVIDENCE_HEADERS_V19. */
var TRAINEE_EVENT_COLS_V20_8 = {
  date: 'SHIFT DATE', trainee: 'TRAINEE', phase: 'PHASE', fto: 'FTO', skillId: 'SKILL ID',
  domain: 'DOMAIN', skill: 'SKILL', context: 'CONTEXT', stage: 'STAGE', outcome: 'OUTCOME',
  callRef: 'CALL / SCENARIO REF', result: 'VALIDATION RESULT'
};

function traineeEventColsV20_8_(col) {
  var out = {};
  Object.keys(TRAINEE_EVENT_COLS_V20_8).forEach(function (k) {
    var h = TRAINEE_EVENT_COLS_V20_8[k];
    out[k] = Object.prototype.hasOwnProperty.call(col || {}, h) ? col[h] : SKILL_EVIDENCE_HEADERS_V19.indexOf(h);
  });
  return out;
}

/** Every 19 SKILL EVIDENCE LOG row for the trainee, newest first. Each row
 *  says whether it counts: `accepted` is true only for VALIDATION RESULT
 *  exactly 'ACCEPTED', the rows computeSkillMatrixV20_8_ counts (T-N7).
 *  Rows that are not accepted are returned too, so a view can list them
 *  with their RESULT instead of hiding them; no view counts them.
 *  A row is the trainee's when the matrix counts it for them (T-N9,
 *  evidenceRowOwnersV20_8_): its PERSON ID's registry name, else its
 *  TRAINEE cell, so a row appears in exactly that person's views. */
function traineeEventsV19_(name) {
  var out = [];
  var key = normalizeNameV20_1_(name);   // v20.8 (review6 finding 1): both sides normalised
  if (!key) return out;                  // G5: a blank name matches no row
  var t = readTableV20_1_(TAB.SKILL_EVIDENCE, 4);
  if (!t.ok || !t.rows.length) return out;
  var c = traineeEventColsV20_8_(t.col);
  var cell = function (r, i) { return i < 0 || r[i] === null || r[i] === undefined ? '' : r[i]; };
  var owners = evidenceRowOwnersV20_8_(t.sheet, t.rows, c.trainee);
  t.rows.forEach(function (r, i) {
    if (owners[i] !== key) return;
    var result = String(cell(r, c.result));
    out.push({
      date: cell(r, c.date), phase: String(cell(r, c.phase)), fto: String(cell(r, c.fto)),
      skillId: String(cell(r, c.skillId)), domain: String(cell(r, c.domain)),
      skill: String(cell(r, c.skill)), context: String(cell(r, c.context)),
      stage: String(cell(r, c.stage)), outcome: String(cell(r, c.outcome)),
      callRef: String(cell(r, c.callRef)),
      accepted: result === EV_ACCEPTED_V19,   // exactly as computeSkillMatrixV20_8_ reads it
      result: result.trim()
    });
  });
  return out.reverse();
}

/** Phase 3b T-N7. What the RESULT column of Recent activity says for a row. */
function traineeEventResultV20_8_(e) {
  if (e.accepted) return EV_ACCEPTED_V19;
  // v20.8.1 (Phase 3c T9): a result that reads ACCEPTED only once trimmed (spaces
  // around it) is not counted, as the matrix needs the exact text; the label said
  // 'NOT COUNTED : ACCEPTED', which contradicts itself. Wording only.
  if (e.result === EV_ACCEPTED_V19) {
    return 'NOT COUNTED : the result reads ' + EV_ACCEPTED_V19 + ' with extra spaces; only exactly ' + EV_ACCEPTED_V19 + ' counts';
  }
  return 'NOT COUNTED : ' + (e.result || 'no validation result');
}

/** Phase 3b T-N6. The group a 05 SKILLS PROGRESS row falls in, read from its
 *  READINESS as the matrix wrote it (skillReadinessV19_) and as the portal
 *  reads it (PORTAL_READINESS_OPEN_V1, portalReadinessSignedV1_):
 *   - a READINESS in SKILL_HOLD_STATES_V20_8 is held, even when SIGN-OFF
 *     reads SIGNED OFF (SIGNED OFF - REVIEW REQUIRED and LEGACY SIGN-OFF
 *     REVIEW REQUIRED are held for review);
 *   - READINESS SIGNED OFF, or SIGN-OFF SIGNED OFF, is signed;
 *   - READY FOR VALIDATION is ready, IN PROGRESS is progress, NOT STARTED or
 *     blank is notStarted;
 *   - any other READINESS is held, as the portal reads it: a tracker state
 *     that is not progress is a hold. No state is invented; the views show
 *     the READINESS cell itself as the STATUS. */
function traineeSkillGroupV20_8_(readiness, signoff) {
  var up = function (v) { return String(v == null ? '' : v).trim().toUpperCase().replace(/\s+/g, ' '); };
  var r = up(readiness), s = up(signoff);
  if (SKILL_HOLD_STATES_V20_8.indexOf(r) >= 0) return 'held';
  if (r === 'SIGNED OFF' || s === 'SIGNED OFF') return 'signed';
  if (r === 'READY FOR VALIDATION') return 'ready';
  if (r === 'IN PROGRESS') return 'progress';
  if (r === 'NOT STARTED' || r === '') return 'notStarted';
  return 'held';
}

function traineeSkillsV19_(name) {
  var out = { signed: [], ready: [], progress: [], held: [], notStarted: [], all: [] };
  var m = ss().getSheetByName(TAB.SKILLS);
  if (!m || m.getLastRow() < 5) return out;
  var want = normalizeNameV20_1_(name);       // v20.8 (A-R09): the same key on both sides
  if (!want) return out;                       // G5: a blank name matches no row
  m.getRange(5, 1, m.getLastRow() - 4, 20).getValues().forEach(function (r) {
    if (normalizeNameV20_1_(r[0]) !== want) return;
    var item = {
      skill: String(r[1] || ''),
      stage: String(r[2] || ''),
      readiness: String(r[6] || ''),
      signoff: String(r[7] || ''),
      status: String(r[6] == null ? '' : r[6]).trim(),   // T-N6: the matrix STATUS as written
      successful: Number(r[10]) || 0,
      independent: Number(r[11]) || 0,
      dates: Number(r[12]) || 0,
      ftos: Number(r[13]) || 0,
      signedBy: String(r[16] || ''),
      signedOn: r[17] || ''
    };
    item.group = traineeSkillGroupV20_8_(item.readiness, item.signoff);
    out.all.push(item);
    out[item.group].push(item);
  });
  return out;
}

/** Phase 3b T-N6. One line that reconciles a view with 05 SKILLS PROGRESS:
 *  the five groups add up to every row the matrix holds for the trainee. */
function traineeSkillTotalsLineV20_8_(sk) {
  return 'Of the ' + sk.all.length + ' skill(s) on 05 SKILLS PROGRESS for this trainee: ' +
    sk.signed.length + ' signed off, ' + sk.ready.length + ' ready for validation, ' +
    sk.progress.length + ' in progress, ' + sk.held.length + ' on hold, ' +
    sk.notStarted.length + ' not started.';
}

/** Phase 3b T-N6. "NEEDS REVIEW 2, MORE EVIDENCE REQUIRED 1": the matrix
 *  states of a group, most first. */
function traineeSkillStateCountsV20_8_(items) {
  var n = Object.create(null), order = [];
  items.forEach(function (s) {
    var k = s.status || 'blank';
    if (!n[k]) { n[k] = 0; order.push(k); }
    n[k]++;
  });
  return order.sort(function (a, b) { return n[b] - n[a] || (a < b ? -1 : a > b ? 1 : 0); })
    .map(function (k) { return k + ' ' + n[k]; }).join(', ');
}

function tvBandV19_(sh, row, text, colour) {
  sh.getRange(row, 2, 1, 7).merge().setValue(text)
    .setFontFamily('Oswald').setFontWeight('bold').setFontSize(10)
    .setFontColor('#ffffff').setBackground(colour).setVerticalAlignment('middle');
  sh.setRowHeight(row, 22);
  return row + 1;
}

function tvTableV19_(sh, row, headers, rows, widthsCentre) {
  sh.getRange(row, 3, 1, headers.length).setValues([headers])
    .setFontFamily('Oswald').setFontWeight('bold').setFontSize(8)
    .setFontColor(TV.MUTE)
    .setBorder(false, false, true, false, false, false, TV.HAIR,
               SpreadsheetApp.BorderStyle.SOLID);
  sh.setRowHeight(row, 18);
  row++;
  if (!rows.length) {
    sh.getRange(row, 3).setValue('none')
      .setFontFamily('Inter').setFontSize(9).setFontColor(TV.MUTE);
    return row + 2;
  }
  sh.getRange(row, 3, rows.length, headers.length).setValues(rows)
    .setFontFamily('Inter').setFontSize(9).setVerticalAlignment('middle');
  if (widthsCentre) {
    sh.getRange(row, 3 + widthsCentre[0], rows.length, widthsCentre[1])
      .setHorizontalAlignment('center');
  }
  for (var i = 0; i < rows.length; i++) sh.setRowHeight(row + i, 20);
  return row + rows.length + 1;
}

/** Canonical recomputation of the ANALYTICS chart-data block.
 *  Returns { ok, values:{domainAvgs, statusCounts, weekly, byLevel},
 *  problems:[] } without writing anything. */
function computeAnalyticsV20_1_() {
  var problems = [];
  var out = { domainAvgs: null, statusCounts: null, weekly: null, byLevel: null };

  var trendDays = controlDialV20_1_(CONTROL_DIALS.TREND_DAYS, 21);
  var ev = readTableV20_1_(TAB.EVAL, 4);
  if (!ev.ok) problems.push('eval mirror missing');
  var DOMAINS = ['Assessment', 'Treatment', 'Communication', 'Documentation',
                 'Scene Leadership', 'Professionalism'];
  if (ev.ok) {
    var cut = new Date(); cut.setDate(cut.getDate() - trendDays); cut.setHours(0, 0, 0, 0);
    var sums = {}, counts = {};
    DOMAINS.forEach(function (d) { sums[d] = 0; counts[d] = 0; });
    var dateCol = ev.col['SHIFT DATE'];
    if (dateCol === undefined) problems.push('eval mirror lacks SHIFT DATE header');
    ev.rows.forEach(function (r) {
      var d = parseDateSafeV20_1_(dateCol !== undefined ? r[dateCol] : null);
      if (!d || d < cut) return;
      DOMAINS.forEach(function (dom) {
        var ci = ev.col[dom.toUpperCase()];
        if (ci === undefined) return;
        var v = Number(r[ci]);
        if (!isNaN(v) && v >= 1 && v <= 5) { sums[dom] += v; counts[dom]++; }
      });
    });
    DOMAINS.forEach(function (dom) {
      if (ev.col[dom.toUpperCase()] === undefined) problems.push('eval mirror lacks ' + dom + ' column');
    });
    out.domainAvgs = DOMAINS.map(function (dom) {
      return { domain: dom, n: counts[dom],
               avg: counts[dom] ? Math.round(sums[dom] / counts[dom] * 100) / 100 : null };
    });

    var weekly = [];
    var monday = new Date(); monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    for (var w = 7; w >= 0; w--) {
      var start = new Date(monday); start.setDate(start.getDate() - 7 * w);
      var end = new Date(start); end.setDate(end.getDate() + 7);
      var n = 0;
      ev.rows.forEach(function (r) {
        var d = parseDateSafeV20_1_(dateCol !== undefined ? r[dateCol] : null);
        if (d && d >= start && d < end) n++;
      });
      weekly.push({ label: Utilities.formatDate(start, 'America/New_York', 'MM/dd'), n: n });
    }
    out.weekly = weekly;
  }

  // v20.8.1 (Phase 3c T8): an unreadable 01 TRAINEE MASTER is a data error,
  // never 0 trainees: no active count and no counts that read the master.
  var masterProblem = masterReadProblemV20_8_();
  if (masterProblem) problems.push(masterProblem);
  var trainees = masterTraineeRowsV20_1_();
  var active = trainees.filter(function (t) { return !t.closed; });
  var byLevel = { 'EMT': 0, 'Advanced EMT': 0, 'Paramedic': 0 };
  // Phase 3b TR10: own keys only, so a Level 'constructor' or 'toString' is no level.
  active.forEach(function (t) { if (Object.prototype.hasOwnProperty.call(byLevel, t.level)) byLevel[t.level]++; });
  out.byLevel = byLevel;

  var eng = readTableV20_1_(TAB.ENGINE, 4);
  var statusCounts = { 'On Track': 0, 'Needs Attention': 0, 'Delayed': 0,
                       'Advancement Review Due': 0, 'NRT Filed : Decision Due': 0,
                       'Setup Incomplete': 0, 'Closed / Released': 0, 'No Evals Yet': 0 };
  if (!eng.ok) problems.push('status engine missing');
  else {
    var sCol = eng.col['COMPUTED STATUS'];
    var nCol = eng.col['TRAINEE'];
    if (sCol === undefined) problems.push('engine lacks COMPUTED STATUS header');
    else eng.rows.forEach(function (r) {
      var name = cleanNameV20_1_(nCol !== undefined ? r[nCol] : '');
      if (!name) return;
      var s = String(r[sCol] || '');
      // v20.8 round 8b (G2): the master row of that name that is active, as
      // everywhere else; a name is Closed / Released by the master only when
      // none of its rows is active. It took the first row, which could be an
      // old cleared one, and counted a re-enrolled trainee as released.
      var norm = normalizeNameV20_1_(name);
      var same = trainees.filter(function (t) { return t.norm === norm; });
      var act = same.filter(function (t) { return !t.closed; });
      var master = act.length ? act[0] : same[0];
      if ((master && master.closed) || !engineRowIsActiveV20_8_([name, '', '', '', '',
          eng.col['HUMAN-SET STATUS'] !== undefined ? r[eng.col['HUMAN-SET STATUS']] : ''], {})) {
        statusCounts['Closed / Released']++; return;
      }
      if (master && (!master.fto || !master.phaseStart)) { statusCounts['Setup Incomplete']++; return; }
      if (/Delayed/.test(s)) statusCounts['Delayed']++;
      else if (/Needs Attention/.test(s)) statusCounts['Needs Attention']++;
      else if (/Advancement Review/.test(s)) statusCounts['Advancement Review Due']++;
      else if (/NRT/.test(s)) statusCounts['NRT Filed : Decision Due']++;
      else if (/No Evals/.test(s)) statusCounts['No Evals Yet']++;
      else if (/On Track/.test(s)) statusCounts['On Track']++;
    });
  }
  out.statusCounts = statusCounts;
  if (masterProblem) { out.byLevel = null; out.statusCounts = null; }
  return { ok: problems.length === 0, values: out, problems: problems,
           activeCount: masterProblem ? null : active.length, masterProblem: masterProblem };
}

/* ---------------------------------------------------------------- *
 *  v20.8 round 8 (D9) : shared rule U. When is an urgent concern open?
 *
 *  A row on 04 URGENT CONCERNS RAW is RESOLVED only when its
 *  'RESOLUTION (TCO)' cell (header alias 'RESOLUTION') holds text after
 *  Normalise: no-break space read as a space, the zero-width characters
 *  U+200B..U+200D and U+FEFF and a stray U+00C2 removed, then trimmed.
 *  Otherwise it is OPEN, whatever STATUS or DATE CLOSED say. HOME counted a
 *  closed STATUS or a close date as resolved, and the 7-day sweep counted a
 *  cell holding only a no-break space as resolved: three answers to one
 *  question. When STATUS reads as closed (urgentStatusReadsClosedV20_8_) or
 *  DATE CLOSED is filled but no resolution is recorded, the row stays OPEN
 *  and the lists that show it carry URGENT_MARKED_CLOSED_NOTE_V20_8.
 * ---------------------------------------------------------------- */
var URGENT_MARKED_CLOSED_NOTE_V20_8 = 'Marked closed, but no resolution is recorded';
/** v20.8 round 8b (G1): the lead's rule U note wording, one list for tracker
 *  and portal. The note is informational only: it never closes a row. It is
 *  shown when no resolution is recorded AND (DATE CLOSED is non-blank after
 *  Normalise, OR STATUS - Normalise, lower case, spaces collapsed - BEGINS
 *  WITH one of these, ending at a word boundary, AND holds none of the
 *  negations below). 'close' is not on the list: 'Close out' gets no note. */
var URGENT_CLOSED_STARTS_V20_8 = ['closed', 'resolved', 'complete', 'completed', 'done', 'case closed', 'no action'];
/** Negations, matched as WHOLE words; any word ending in n't (straight or
 *  curly apostrophe) is one too. 'cannot', 'noted', 'notified' and 'opening'
 *  are not negations. A hyphen separates words (below), so 'Closed
 *  (re-opened)' and 'Closed (re-open)' get no note. */
var URGENT_NEGATIONS_V20_8 = ['not', 'never', 'open', 'opened', 'reopen', 'reopened', 're-opened', 'pending'];

/** v20.8 round 8b (lead, "Rule U note, what a word is"; tracker and portal
 *  identical). A WORD is a maximal run of letters (\p{L}), digits (\p{N})
 *  and apostrophes (' or U+2019). Every other character - space, hyphen,
 *  underscore, slash, brackets, punctuation - separates words, so
 *  "closed don't-know" holds the word don't and 'Resolved_pending' the word
 *  pending, while "closed'not" is one word. The patterns are built at call
 *  time: a runtime whose parser has no Unicode property escapes gets the
 *  explicit letter ranges instead of a syntax error. */
function urgentWordPatternsV20_8_() {
  try {
    return { words: new RegExp('[\\p{L}\\p{N}\'\\u2019]+', 'gu'), alnumFirst: new RegExp('^[\\p{L}\\p{N}]', 'u') };
  } catch (e) {
    var L = '0-9A-Za-z\\u00AA\\u00B5\\u00BA\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u024F\\u0370-\\u03FF' +
            '\\u0400-\\u04FF\\u3040-\\u30FF\\u4E00-\\u9FFF\\uAC00-\\uD7AF';
    return { words: new RegExp('[' + L + '\'\\u2019]+', 'g'), alnumFirst: new RegExp('^[' + L + ']') };
  }
}

/** Rule U note: does this STATUS read as closed? (DATE CLOSED is separate.)
 *  It BEGINS WITH a listed word (a test on the normalised string: the listed
 *  word is not followed by a letter or digit) and none of its words is a
 *  negation. */
function urgentStatusReadsClosedV20_8_(status) {
  var s = normaliseUrgentTextV20_8_(status).toLowerCase().replace(/\s+/g, ' ');
  var p = urgentWordPatternsV20_8_();
  var begins = URGENT_CLOSED_STARTS_V20_8.some(function (w) {
    return s.indexOf(w) === 0 && !p.alnumFirst.test(s.slice(w.length));
  });
  if (!begins) return false;
  return !(s.match(p.words) || []).some(function (word) {
    return /n['\u2019]t$/.test(word) || URGENT_NEGATIONS_V20_8.indexOf(word) >= 0;
  });
}

/** Normalise (rule U). */
function normaliseUrgentTextV20_8_(v) {
  return String(v == null ? '' : v).replace(/\u00A0/g, ' ')
    .replace(/[\u200B\u200C\u200D\uFEFF\u00C2]/g, '').trim();
}

/** Rule U: true while the concern has no recorded resolution. */
function urgentConcernOpenV20_8_(resolution) {
  return normaliseUrgentTextV20_8_(resolution) === '';
}

/** Column indexes rule U reads, from a readTableV20_1_(TAB.URGENT, 4) result.
 *  A missing RESOLUTION column leaves every concern open. */
function urgentColsV20_8_(t) {
  var c = (t && t.col) || {};
  return {
    resolution: c['RESOLUTION (TCO)'] !== undefined ? c['RESOLUTION (TCO)'] : c['RESOLUTION'],
    status: c['STATUS'], dateClosed: c['DATE CLOSED'],
    trainee: c['TRAINEE'] !== undefined ? c['TRAINEE'] : 4,
    category: c['CATEGORY'] !== undefined ? c['CATEGORY'] : 7
  };
}

/** Rule U for one row: { open, note }. */
function urgentConcernStateV20_8_(r, cols) {
  var open = urgentConcernOpenV20_8_(cols.resolution === undefined ? '' : r[cols.resolution]);
  var marked = (cols.status !== undefined && urgentStatusReadsClosedV20_8_(r[cols.status])) ||
    (cols.dateClosed !== undefined && normaliseUrgentTextV20_8_(r[cols.dateClosed]) !== '');
  return { open: open, note: open && marked ? URGENT_MARKED_CLOSED_NOTE_V20_8 : '' };
}

/** Open-work totals used by HOME reconciliation. */
function openWorkTotalsV20_1_() {
  var out = { skillDecisionsOpen: 0, generalDecisionsOpen: 0, urgentOpen: 0, total: 0 };
  var q = readTableV20_1_(TAB.SKILL_VALIDATION, 4);
  if (q.ok) {
    q.rows.forEach(function (r) {
      if (!String(r[q.col['TRAINEE']] || '').trim()) return;
      if (String(r[q.col['RECORD STATUS']] || '').trim() === 'OPEN') out.skillDecisionsOpen++;
    });
  }
  var dq = getSheetOrNullV20_1_(TAB.QUEUE);
  if (dq) {
    var rows = dq.getRange(5, 1, Math.max(dq.getLastRow() - 4, 1), 9).getValues();
    rows.forEach(function (r) {
      if (!r[1]) return;
      if (!decisionQueueRowClosedV20_8_(r)) out.generalDecisionsOpen++;   // v20.8: the one closure rule
    });
  }
  // v20.8 round 8 (D9): rule U. Open until a resolution is recorded; a closed
  // STATUS or a close date alone no longer hides the concern from HOME.
  var uc = readTableV20_1_(TAB.URGENT, 4);
  if (uc.ok) {
    var ucols = urgentColsV20_8_(uc);
    uc.rows.forEach(function (r) {
      if (!r[0]) return;
      if (urgentConcernStateV20_8_(r, ucols).open) out.urgentOpen++;
    });
  }
  out.total = out.skillDecisionsOpen + out.generalDecisionsOpen + out.urgentOpen;
  return out;
}

/** Writes the recomputed values into the ANALYTICS chart block (the cells
 *  the charts read). A failed prerequisite writes 'DATA ERROR' where a
 *  number would go and a health note in the block header. */
function refreshAnalyticsV20_1() {
  var deny8 = editorOnlyV20_8_('refreshAnalyticsV20_1'); if (deny8) return deny8;
  return refreshAnalyticsV20_1_();
}

/** v20.8 (TRK-SEC): the work itself. refreshAnalyticsV20_1() above is the editor/menu
 *  entry (editor-only); code, including the daily job, calls this one. */
function refreshAnalyticsV20_1_() {
  var sh = getSheetOrNullV20_1_(TAB.ANALYTICS);
  if (!sh) return 'Analytics sheet missing.';
  var res = computeAnalyticsV20_1_();
  var v = res.values;
  sh.getRange('N1').setValue(res.ok
    ? 'chart data (recomputed ' + Utilities.formatDate(new Date(), 'America/New_York', 'MM/dd HH:mm') + ')'
    : 'chart data — DATA ERROR: ' + res.problems.join('; '));
  if (v.domainAvgs) {
    v.domainAvgs.forEach(function (d, i) {
      sh.getRange(2 + i, 15).setValue(d.avg === null ? (res.ok ? 0 : 'DATA ERROR') : d.avg);
    });
  } else {
    for (var i = 0; i < 6; i++) sh.getRange(2 + i, 15).setValue('DATA ERROR');
  }
  if (v.statusCounts) {
    sh.getRange(10, 15).setValue(v.statusCounts['On Track']);
    sh.getRange(11, 15).setValue(v.statusCounts['Needs Attention']);
    sh.getRange(12, 15).setValue(v.statusCounts['Delayed']);
    sh.getRange(13, 15).setValue(v.statusCounts['Advancement Review Due']);
    sh.getRange(14, 15).setValue(v.statusCounts['NRT Filed : Decision Due']);
  }
  if (v.weekly) {
    v.weekly.forEach(function (w, i) {
      sh.getRange(17 + i, 14).setValue(w.label);
      sh.getRange(17 + i, 15).setValue(w.n);
    });
  }
  if (v.byLevel) {
    sh.getRange(27, 15).setValue(v.byLevel['EMT']);
    sh.getRange(28, 15).setValue(v.byLevel['Advanced EMT']);
    sh.getRange(29, 15).setValue(v.byLevel['Paramedic']);
  }
  systemLog_(res.ok ? 'INFO' : 'WARN', 'ANALYTICS RECOMPUTED',
    res.ok ? 'clean' : res.problems.join('; '));
  return res.ok ? 'Analytics recomputed from canonical data.'
                : 'Analytics recomputed WITH DATA ERRORS: ' + res.problems.join('; ');
}

/** READ-ONLY: recomputes source totals and compares them with what the
 *  sheets display right now. Writes nothing, logs nothing, sends nothing. */
function verifyAnalyticsV20_1() {
  var deny8 = editorOnlyV20_8_('verifyAnalyticsV20_1'); if (deny8) return deny8;
  var L = ['ANALYTICS VERIFICATION — READ ONLY', ''];
  var res = computeAnalyticsV20_1_();
  var sh = getSheetOrNullV20_1_(TAB.ANALYTICS);
  if (!sh) return 'Analytics sheet missing.';
  var mismatches = 0;

  if (res.values.domainAvgs) {
    L.push('Domain averages (window recompute vs displayed O2:O7):');
    res.values.domainAvgs.forEach(function (d, i) {
      var shown = sh.getRange(2 + i, 15).getValue();
      var expect = d.avg === null ? 0 : d.avg;
      var agree = (d.avg === null && (shown === 0 || shown === '' || shown === 'DATA ERROR')) ||
                  (typeof shown === 'number' && Math.abs(shown - expect) < 0.005);
      if (!agree) mismatches++;
      L.push('  ' + d.domain.padEnd(16) + ' recomputed ' + (d.avg === null ? '(no data)' : d.avg) +
             ' (' + d.n + ' evals) | displayed ' + shown + (agree ? '' : '   ← MISMATCH'));
    });
  }
  var counts = res.values.statusCounts;
  if (counts) {
    var rows = [['On Track', 10], ['Needs Attention', 11], ['Delayed', 12],
                ['Advancement Review Due', 13], ['NRT Filed : Decision Due', 14]];
    L.push('');
    L.push('Status counts:');
    rows.forEach(function (pair) {
      var shown = sh.getRange(pair[1], 15).getValue();
      var expect = counts[pair[0]];
      var agree = Number(shown) === expect;
      if (!agree) mismatches++;
      L.push('  ' + pair[0].padEnd(26) + ' recomputed ' + expect + ' | displayed ' + shown +
             (agree ? '' : '   ← MISMATCH'));
    });
    L.push('  (Setup Incomplete ' + counts['Setup Incomplete'] + ' and Closed/Released ' +
           counts['Closed / Released'] + ' are tracked separately and are excluded from Active.)');
  }
  var home = getSheetOrNullV20_1_('HOME');
  var work = openWorkTotalsV20_1_();
  if (home) {
    var shownActive = Number(home.getRange('B7').getValue());
    var shownOpenDecisions = Number(home.getRange('H7').getValue());
    L.push('');
    L.push('HOME reconciliation:');
    var a1 = res.activeCount !== null && shownActive === res.activeCount;
    if (!a1) mismatches++;
    L.push('  Active trainees   : ' + (res.activeCount === null ? 'NOT KNOWN (' + res.masterProblem + ')'
           : 'recomputed ' + res.activeCount + ' (closed excluded)') + ' | HOME shows ' +
           shownActive + (a1 ? '' : '   ← MISMATCH'));
    var a2 = shownOpenDecisions === work.total;
    if (!a2) mismatches++;
    L.push('  Open decisions    : recomputed ' + work.total + ' (skill ' + work.skillDecisionsOpen +
           ' + general ' + work.generalDecisionsOpen + ' + urgent ' + work.urgentOpen +
           ') | HOME shows ' + shownOpenDecisions + (a2 ? '' : '   ← MISMATCH'));
  }
  L.push('');
  if (res.problems.length) L.push('DATA ERRORS: ' + res.problems.join('; '));
  L.push(mismatches ? mismatches + ' mismatch(es). Run refreshAnalyticsV20_1() (and see homeCountersV20_1).'
                    : 'Displayed analytics agree with canonical recomputation.');
  var msg = L.join('\n');
  Logger.log(msg);
  return msg;
}

/** Rewrites the HOME counter tiles from canonical totals so HOME, the
 *  analytics block, the action inbox, and the source tables agree. */
function homeCountersV20_1() {
  var deny8 = editorOnlyV20_8_('homeCountersV20_1'); if (deny8) return deny8;
  return homeCountersV20_1_();
}

/** v20.8 (TRK-SEC): the work itself. homeCountersV20_1() above is the editor/menu
 *  entry (editor-only); code, including the daily job, calls this one. */
function homeCountersV20_1_() {
  var home = getSheetOrNullV20_1_('HOME');
  if (!home) return 'HOME missing.';
  var res = computeAnalyticsV20_1_();
  var work = openWorkTotalsV20_1_();
  if (res.masterProblem) {
    // v20.8.1 (Phase 3c T8): never ACTIVE TRAINEES 0 from a master that cannot
    // be read. B7 is left as it is; open decisions do not come from the master.
    home.getRange('H7').setValue(work.total);
    systemLog_('ERROR', 'HOME COUNTERS NOT RECONCILED : ' + TAB.MASTER + ' UNREADABLE',
      res.masterProblem + '. ACTIVE TRAINEES (HOME B7) was left as it was, not set to 0; open decisions ' + work.total + '.');
    return 'HOME counters: active trainees NOT set (' + res.masterProblem + '); open decisions ' + work.total + '.';
  }
  home.getRange('B7').setValue(res.activeCount);
  home.getRange('H7').setValue(work.total);
  systemLog_('INFO', 'HOME COUNTERS RECONCILED',
    'active=' + res.activeCount + ' openWork=' + work.total);
  return 'HOME counters set: active ' + res.activeCount + ', open decisions ' + work.total + '.';
}

function ftoScoreboardV20_1() {
  var denyV20_2 = denyV20_2_('READ PROGRAM REPORT');
  if (denyV20_2) return denyV20_2;
  var threshold = 5;
  try {
    var tv = ss().getSheetByName(TAB.CONTROL).getRange('B5').getValue();
    if (Number(tv) > 0) threshold = Number(tv);
  } catch (e0) {}

  // --- engine facts per trainee ---
  // v20.8 (Phase 3b TR10): the name-keyed maps have no prototype, so a
  // trainee or officer named '__proto__' or 'constructor' is an ordinary name.
  var facts = Object.create(null);
  engineValuesV20_8_(22).forEach(function (r) {     // v20.8 (D-11): every engine row
    var name = normalizeNameV20_1_(r[0]);
    if (!name) return;                    // G5: an invisible-only name is no one's facts
    facts[name] = {
      evals: Number(r[6]) || 0,
      daysSince: (r[8] === '' || r[8] === null) ? null : Number(r[8]),
      dayInPhase: Number(r[20]) || 0
    };
  });

  // --- audit flags per trainee ---
  var flags = Object.create(null);
  var au = getSheetOrNullV20_1_(TAB.AUDIT);
  if (au) {
    var labels = ['advancement vs score', 'reflection vs score',
                  'extreme score without narrative', 'silent record',
                  'FTO scope', 'phase mismatch'];
    viewRowsV20_8_(au, 7).forEach(function (r) {      // v20.8 (C5): every matrix row, not 40
      var name = normalizeNameV20_1_(String(r[0] || ''));
      if (!name) return;
      var fl = [];
      for (var c = 1; c <= 6; c++) if (String(r[c]) === 'FLAG') fl.push(labels[c - 1]);
      if (fl.length) flags[name] = fl;
    });
  }

  // --- who has actually filed, from the raw mirror ---
  var filedBy = Object.create(null), filedByDisplay = Object.create(null), lastEvalFor = Object.create(null);
  var m = getSheetOrNullV20_1_(TAB.EVAL);
  if (m && m.getLastRow() >= 5) {
    m.getRange(5, 1, m.getLastRow() - 4, 3).getValues().forEach(function (r) {
      var d = parseDateSafeV20_1_(r[0]);
      var fto = String(r[1] || '').trim();
      var tr = normalizeNameV20_1_(String(r[2] || ''));
      var fn = normalizeNameV20_1_(fto);
      if (!fn || !tr) return;             // G5: a blank name on either side matches nothing
      filedBy[fn] = (filedBy[fn] || 0) + 1;
      if (!filedByDisplay[fn]) filedByDisplay[fn] = fto;
      if (d && (!lastEvalFor[tr] || d.getTime() > lastEvalFor[tr].getTime())) lastEvalFor[tr] = d;
    });
  }

  // --- group active trainees by assigned FTO ---
  var byFto = Object.create(null), unassigned = [], totals = { active: 0, never: 0, overdue: 0, current: 0 };
  masterTraineeRowsV20_1_().forEach(function (t) {
    if (t.closed) return;
    if (String(t.name).indexOf('EXAMPLE') === 0 || String(t.name).indexOf(TEST_PREFIX) === 0) return;
    totals.active++;
    var f = facts[t.norm] || { evals: 0, daysSince: null, dayInPhase: 0 };
    var status, sev;
    if (f.evals === 0) {
      status = 'NEVER EVALUATED — day ' + f.dayInPhase + ' of phase'; sev = 2; totals.never++;
    } else if (f.daysSince !== null && f.daysSince > threshold) {
      status = f.daysSince + ' days since last eval (limit ' + threshold + ')'; sev = 1; totals.overdue++;
    } else {
      status = 'current' + (lastEvalFor[t.norm] ? ' — last eval ' + dateKeyV20_1_(lastEvalFor[t.norm]) : ''); sev = 0; totals.current++;
    }
    var entry = { name: t.name, phase: t.phase || '', status: status, sev: sev,
                  evals: f.evals, flags: flags[t.norm] || [] };
    var ftoName = String(t.fto || '').trim();
    if (!ftoName) { unassigned.push(entry); return; }
    var key = normalizeNameV20_1_(ftoName);
    if (!byFto[key]) byFto[key] = { display: ftoName, trainees: [] };
    byFto[key].trainees.push(entry);
  });

  // --- compose ---
  var today = dateKeyV20_1_(new Date());
  var T = [], H = [];
  function line(t) { T.push(t); }
  H.push('<div style="font-family:Arial,sans-serif;max-width:680px">');
  H.push('<h2 style="margin:0 0 4px">SCEMS FTO Scoreboard — ' + today + '</h2>');
  H.push('<p style="margin:0 0 14px;color:#555">Active trainees: <b>' + totals.active +
    '</b> · current: <b style="color:#2e7d32">' + totals.current +
    '</b> · overdue: <b style="color:#b7791f">' + totals.overdue +
    '</b> · never evaluated: <b style="color:#c62828">' + totals.never + '</b> · eval limit: ' + threshold + ' days</p>');
  line('SCEMS FTO SCOREBOARD — ' + today);
  line('Active ' + totals.active + ' | current ' + totals.current + ' | overdue ' + totals.overdue + ' | never evaluated ' + totals.never);
  line('');

  var ftoKeys = Object.keys(byFto).sort(function (a, b) {
    var wa = Math.max.apply(null, byFto[a].trainees.map(function (x) { return x.sev; }));
    var wb = Math.max.apply(null, byFto[b].trainees.map(function (x) { return x.sev; }));
    return wb - wa;
  });
  ftoKeys.forEach(function (k) {
    var g = byFto[k];
    var filed = filedBy[k] || 0;
    H.push('<h3 style="margin:14px 0 2px;border-bottom:1px solid #ddd;padding-bottom:2px">FTO ' + g.display +
      ' <span style="font-weight:normal;color:#777">(' + g.trainees.length + ' trainee(s) · ' + filed + ' eval(s) ever filed by them)</span></h3>');
    line('FTO ' + g.display + '  (' + g.trainees.length + ' trainee(s), ' + filed + ' eval(s) ever filed by them)');
    g.trainees.sort(function (a, b) { return b.sev - a.sev; }).forEach(function (tr) {
      var col = tr.sev === 2 ? '#c62828' : tr.sev === 1 ? '#b7791f' : '#2e7d32';
      H.push('<p style="margin:3px 0 3px 12px"><b>' + tr.name + '</b> (' + tr.phase + ', ' + tr.evals +
        ' eval(s)) — <span style="color:' + col + '">' + tr.status + '</span>' +
        (tr.flags.length ? '<br><span style="color:#c62828;font-size:12px">&nbsp;&nbsp;audit: ' + tr.flags.join('; ') + '</span>' : '') + '</p>');
      line('   ' + tr.name + ' (' + tr.phase + ', ' + tr.evals + ' evals) — ' + tr.status +
        (tr.flags.length ? '  [audit: ' + tr.flags.join('; ') + ']' : ''));
    });
    line('');
  });

  if (unassigned.length) {
    H.push('<h3 style="margin:14px 0 2px;color:#c62828">Trainees with NO assigned FTO</h3>');
    line('TRAINEES WITH NO ASSIGNED FTO');
    unassigned.forEach(function (tr) {
      H.push('<p style="margin:3px 0 3px 12px"><b>' + tr.name + '</b> — ' + tr.status + '</p>');
      line('   ' + tr.name + ' — ' + tr.status);
    });
    line('');
  }

  var filers = Object.keys(filedBy).sort(function (a, b) { return filedBy[b] - filedBy[a]; });
  H.push('<h3 style="margin:14px 0 2px;border-bottom:1px solid #ddd;padding-bottom:2px">Filing totals — every eval ever filed, by who filed it</h3>');
  line('FILING TOTALS (all evals on record, by filer)');
  filers.forEach(function (k) {
    H.push('<p style="margin:2px 0 2px 12px">' + filedByDisplay[k] + ' : <b>' + filedBy[k] + '</b></p>');
    line('   ' + filedByDisplay[k] + ' : ' + filedBy[k]);
  });

  H.push('<p style="margin-top:16px;color:#888;font-size:12px">Generated from live SCEMS data. Every number is traceable: evals on tab 02, decisions on tab 21, flags on tab 13.</p></div>');
  line('');
  line('Generated from live SCEMS data ' + new Date() + '. Every number traceable on tabs 02 / 21 / 13.');

  var to = sessionEmailV20_1_() || CONFIG.TCO_EMAIL;
  sendHtmlMail_(to, 'SCEMS FTO Scoreboard — ' + today, T.join('\n'), H.join('\n'));
  var msg = 'Scoreboard sent to ' + to + '.\n\n' + T.join('\n');
  systemLog_('INFO', 'FTO SCOREBOARD SENT',
    totals.active + ' active, ' + totals.overdue + ' overdue, ' + totals.never + ' never evaluated');
  try { SpreadsheetApp.getUi().alert(('Scoreboard emailed to ' + to + '.\n\n' + T.join('\n')).slice(0, 1400)); } catch (e) {}
  Logger.log(msg);
  return msg;
}

function redoAuditTabV20_1() {
  var deny8 = editorOnlyV20_8_('redoAuditTabV20_1'); if (deny8) return deny8;
  var sh = getSheetOrNullV20_1_(TAB.AUDIT);
  if (!sh) return 'Tab 13 not found.';
  var R = [];

  // ---- 0. banner (rows 1–3): one job, one path — formulas in B5:G44 stay untouched ----
  try {
    sh.getRange(1, 1, 3, 12).clearContent().clearNote().clearFormat();
    sh.getRange(1, 1, 1, 7).merge()
      .setValue('AUDIT — live conditions the desk is watching. Do not type in the FLAG grid.')
      .setBackground('#37474F').setFontColor('#FFFFFF').setFontWeight('bold')
      .setFontSize(12).setVerticalAlignment('middle');
    sh.getRange(2, 1, 1, 7).merge()
      .setValue('RED = nobody owns it yet   ·   AMBER = you logged / Accepted it (still counts)   ·   blank = clean')
      .setBackground('#ECEFF1').setFontColor('#37474F').setFontWeight('bold')
      .setVerticalAlignment('middle');
    sh.getRange(3, 1, 1, 7).merge()
      .setValue('Clear a FLAG: fix the underlying data (eval narrative, phase, activity…). Living with it: SCEMS → Work audit flags. Never edit B5:G44 by hand.')
      .setBackground('#FFF8E1').setFontColor('#5D4037').setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
      .setVerticalAlignment('middle');
    sh.setRowHeight(1, 28);
    sh.setRowHeight(2, 24);
    sh.setRowHeight(3, 36);
    R.push('Banner rows 1–3: how flags clear vs how you own them.');
  } catch (eBan) { R.push('Banner skipped: ' + eBan); }

  // ---- 1. headers + notes (labels only; formulas untouched) ----
  var heads = [
    ['ADV vs SCORE',   'Advancement requested while recent scores do not support it. Clears when scores support the request or it is withdrawn.'],
    ['REFLECT vs SCORE','Trainee self-assessment strongly disagrees with FTO scoring. Clears as they converge.'],
    ['NO NARRATIVE',   'An extreme score (1 or 5) with no written justification. Clears when the FTO adds narrative on the eval.'],
    ['SILENT RECORD',  'Activity stopped flowing for this trainee. Clears as evals and reflections resume.'],
    ['FTO SCOPE',      'A sign-off or eval outside the FTO\'s level/scope. Clears when corrected.'],
    ['PHASE MISMATCH', 'CURRENT PHASE on TRAINEES disagrees with the latest eval. Clears when phase is corrected on TRAINEES.']
  ];
  for (var c = 0; c < 6; c++) {
    var cell = sh.getRange(4, 2 + c);
    cell.setValue(heads[c][0]).setNote(heads[c][1] +
      '\n\nThis cell is a formula. You cannot dismiss it by typing. Fix the condition, or SCEMS → Work audit flags.');
  }
  sh.getRange(4, 1).setValue('TRAINEE')
    .setNote('Names flow from the roster. Matrix B5:G44 is machine-owned — hands off. Your writes go in the FLAG REVIEW LOG below.');
  sh.getRange(4, 1, 1, 7).setFontWeight('bold').setFontColor('#FFFFFF')
    .setBackground('#455A64').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP)
    .setVerticalAlignment('middle');
  sh.setFrozenRows(4);
  sh.setFrozenColumns(1);
  sh.setColumnWidth(1, 170);
  for (var w = 2; w <= 7; w++) sh.setColumnWidth(w, 118);
  sh.getRange(5, 1, 40, 1).setFontWeight('bold');
  sh.getRange(5, 2, 40, 6).setHorizontalAlignment('center');
  R.push('Headers, notes, freeze, and widths applied.');

  // ---- 2. remove the trap checkbox (old "clear all" bait) ----
  try {
    sh.getRange(2, 10).removeCheckboxes();
    sh.getRange(2, 10).clearContent().setNote('');
    R.push('Trap "clear all" checkbox removed.');
  } catch (e1) { R.push('Checkbox removal skipped: ' + e1); }

  // ---- 3. FLAG REVIEW LOG (yours) ----
  var LOG_HEADS = ['DATE', 'TRAINEE', 'FLAG TYPE', 'REVIEWER', 'ACTION TAKEN', 'STATUS'];
  var flagTypes = heads.map(function (h) { return h[0]; });
  var statuses = ['Under review', 'Action taken — awaiting data', 'Resolved', FLAG_ACCEPT_STATUS_V20_2];
  var logRow = 0;
  var scanN = Math.max(sh.getLastRow(), 60);
  var scan = sh.getRange(1, 1, scanN, 2).getValues();
  for (var i = 44; i < scan.length; i++) {
    if (String(scan[i][0]).indexOf('FLAG REVIEW LOG') >= 0 ||
        String(scan[i][1]).indexOf('FLAG REVIEW LOG') >= 0) { logRow = i + 1; break; }
  }
  if (!logRow) logRow = Math.max(sh.getLastRow() + 2, 47);
  if (sh.getMaxRows() < logRow + 24) sh.insertRowsAfter(sh.getMaxRows(), logRow + 24 - sh.getMaxRows());
  sh.getRange(logRow, 1, 1, 6).merge().breakApart();
  sh.getRange(logRow, 1, 1, 6).merge()
    .setValue('FLAG REVIEW LOG — what you decided about each FLAG while the data catches up. Prefer SCEMS → Work audit flags (records name + review-by).')
    .setBackground('#B7791F').setFontColor('#FFFFFF').setFontWeight('bold')
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
  sh.setRowHeight(logRow, 32);
  sh.getRange(logRow + 1, 1, 1, 6).setValues([LOG_HEADS])
    .setFontWeight('bold').setBackground('#FFF3D6');
  var entry = sh.getRange(logRow + 2, 1, 20, 6);
  entry.setBackground('#FFFDF4').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  sh.getRange(logRow + 2, 1, 20, 1).setNumberFormat('m/d/yyyy');
  sh.getRange(logRow + 2, 3, 20, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(flagTypes, true).setAllowInvalid(true).build());
  sh.getRange(logRow + 2, 6, 20, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(statuses, true).setAllowInvalid(true).build());
  var tl = traineeListSafeV20_1_();
  if (tl.length) {
    sh.getRange(logRow + 2, 2, 20, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(tl, true).setAllowInvalid(true).build());
  }
  R.push('FLAG REVIEW LOG ready at row ' + logRow + '.');

  // ---- 4. red / amber colors (amber = already in the review log) ----
  try {
    var styleMsg = ackFlagStyleV20_1_(true);
    R.push(String(styleMsg).split('\n')[0] || 'Flag colors applied.');
  } catch (eStyle) {
    var matrix = sh.getRange(5, 2, 40, 6);
    sh.setConditionalFormatRules([
      SpreadsheetApp.newConditionalFormatRule()
        .whenTextEqualTo('FLAG').setBackground('#C62828').setFontColor('#FFFFFF').setBold(true)
        .setRanges([matrix]).build(),
      SpreadsheetApp.newConditionalFormatRule()
        .whenCellNotEmpty().setFontColor('#9E9E9E')
        .setRanges([matrix]).build()
    ]);
    R.push('Flag colors: red only (amber style failed: ' + eStyle + ').');
  }

  // ---- 5. pipeline match report (read-only) ----
  var P = [];
  var formulas = sh.getRange(5, 2, 40, 6).getFormulas();
  // Phase 3b TR10: tab- and name-keyed maps with no prototype.
  var refs = Object.create(null), staticCells = 0, formulaCells = 0, emptyCells = 0;
  formulas.forEach(function (row, ri) {
    row.forEach(function (f, ci) {
      if (!f) {
        var v = sh.getRange(5 + ri, 2 + ci).getValue();
        if (v === '' || v == null) emptyCells++; else staticCells++;
        return;
      }
      formulaCells++;
      (f.match(/'([^']+)'!/g) || []).forEach(function (m) {
        refs[m.slice(1, -2)] = (refs[m.slice(1, -2)] || 0) + 1;
      });
      (f.match(/(?:^|[^A-Za-z0-9_'!])([A-Za-z0-9_]{2,})!/g) || []).forEach(function (m2) {
        var nm = m2.replace(/^[^A-Za-z0-9_]*/, '').replace(/!$/, '');
        refs[nm] = (refs[nm] || 0) + 1;
      });
    });
  });
  P.push('Matrix cells: ' + formulaCells + ' formula(s), ' + staticCells + ' static value(s), ' + emptyCells + ' empty.');
  if (staticCells) P.push('  ← STATIC CELLS in a formula matrix deserve review: a typed value never clears itself.');
  var liveTabs = Object.create(null);
  ss().getSheets().forEach(function (s2) { liveTabs[s2.getName()] = true; });
  Object.keys(refs).forEach(function (t) {
    P.push('  pulls from "' + t + '" ×' + refs[t] + (liveTabs[t] ? '' : '   ← TAB DOES NOT EXIST — dead reference'));
  });
  if (!Object.keys(refs).length && formulaCells) P.push('  (formulas reference only this sheet)');
  var masterNorms = Object.create(null);
  masterTraineeRowsV20_1_().forEach(function (t3) { masterNorms[t3.norm] = true; });
  var nameCol = sh.getRange(5, 1, 40, 1).getValues();
  var staleNames = [];
  nameCol.forEach(function (r4, i4) {
    var nm = String(r4[0] || '').trim();
    if (!nm) return;
    if (nm.indexOf('EXAMPLE') === 0 || nm.indexOf(TEST_PREFIX) === 0) return;
    if (!masterNorms[normalizeNameV20_1_(nm)]) staleNames.push('row ' + (5 + i4) + ' [' + nm + ']');
  });
  P.push(staleNames.length
    ? 'Names not on the active master: ' + staleNames.join(', ') + '  ← stale rows (closed trainees linger until the matrix rebuilds)'
    : 'Every name in the matrix matches the active master.');

  var msg = 'AUDIT TAB READY\n\n' + R.join('\n') +
    '\n\nPIPELINE (read-only — formulas untouched):\n' + P.join('\n') +
    '\n\nNext: SCEMS → Work audit flags for any RED cells.';
  systemLog_('INFO', 'AUDIT TAB REDONE', 'layout/notes/review log applied; formulas untouched');
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg.slice(0, 1400)); } catch (e2) {}
  return msg;
}

/** (internal) active trainee names for the review-log dropdown. */
function traineeListSafeV20_1_() {
  var out = [];
  try {
    masterTraineeRowsV20_1_().forEach(function (t) {
      if (!t.closed && String(t.name).indexOf('EXAMPLE') !== 0 &&
          String(t.name).indexOf(TEST_PREFIX) !== 0) out.push(t.name);
    });
  } catch (e) {}
  return out;
}
