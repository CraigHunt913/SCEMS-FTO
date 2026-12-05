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
/** Phase 3c P4 (the portal side of DEC-6). How many characters of a typed
 *  reason can be seen. Taken out before counting: the invisible characters
 *  signoffReasonProblemV1_ ignores (PORTAL_REASON_INVISIBLE_V1) and every
 *  other character that shows nothing on its own (PORTAL_REASON_UNSEEN_V1):
 *  format characters (\p{Cf}: the zero-width and direction marks), control
 *  characters other than the tab and line breaks (U+0000-U+0008,
 *  U+000E-U+001F, U+007F-U+009F, U+0085 among them), combining marks
 *  (\p{Mn}, \p{Me}: U+0301, U+034F, the variation selectors U+FE00-U+FE0F;
 *  a mark on a letter is part of that letter, and the letter still counts)
 *  and the letters that show as a blank (U+3164, U+115F, U+1160, U+FFA0 and
 *  the Braille blank U+2800, PORTAL_REASON_BLANK_LETTERS_V1). Then trimmed.
 *  None of these is a letter or digit the sign-off rule counts either,
 *  except the blank letters. Every other reason the portal requires -
 *  advance, release, close, Settle, clearing a form response from the desk,
 *  an acknowledgement, a coaching note - is measured with it, so eight
 *  characters nobody can see are not a reason. The minimum is what it was
 *  (8); spaces between words, punctuation and symbols still count, as they
 *  did. What is stored is what was typed. */
var PORTAL_REASON_UNSEEN_V1 =
  /[\p{Cf}\p{Mn}\p{Me}\u0000-\u0008\u000E-\u001F\u007F-\u009Fㅤᅟᅠﾠ⠀]/gu;
function reasonVisibleLengthV1_(why) {
  return String(why == null ? '' : why).replace(PORTAL_REASON_INVISIBLE_V1, '')
    .replace(PORTAL_REASON_UNSEEN_V1, '').trim().length;
}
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
  if (reasonVisibleLengthV1_(text) < 8) {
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
