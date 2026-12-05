/**
 * Settle same-day submission pairs from Field Training — without the tracker.
 *
 * Doctrine: both raw rows stay on file forever. A settlement is a named
 * judgment (both stand / this one stands / not a conflict) so Settle stops
 * nagging and the personnel record has who decided, when, and why.
 */

var PORTAL_SETTLEMENTS_TAB = 'PORTAL SETTLEMENTS';

var PORTAL_SETTLEMENT_HEADERS_V1 = [
  'WHEN', 'TRAINEE', 'TRAINEE NORM', 'TAB', 'DUP KEY', 'DECISION', 'KEEP ROW',
  'SOURCE', 'BY', 'REASON', 'VERSION'
];

function ensureSettlementsLogV1_() {
  try {
    var book = targetBookV1_();
    var sh = book.getSheetByName(PORTAL_SETTLEMENTS_TAB);
    if (!sh) {
      sh = book.insertSheet(PORTAL_SETTLEMENTS_TAB);
      sh.getRange(1, 1).setValue(
        'Duplicate-submission judgments from Field Training. Raw submissions stay on file.')
        .setFontWeight('bold');
      sh.getRange(PORTAL.HEADER_ROW, 1, 1, PORTAL_SETTLEMENT_HEADERS_V1.length)
        .setValues([PORTAL_SETTLEMENT_HEADERS_V1.slice()])
        .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
      sh.setFrozenRows(PORTAL.HEADER_ROW);
      forgetTabsV1_();
      return true;
    }
    // Existing sheet with a blank or wrong header row cannot hold a judgment.
    forgetTabsV1_();
    var t = readTabV1_(PORTAL_SETTLEMENTS_TAB);
    if (!t.ok || t.col['DUP KEY'] === undefined || t.col['TRAINEE'] === undefined) {
      sh.getRange(PORTAL.HEADER_ROW, 1, 1, PORTAL_SETTLEMENT_HEADERS_V1.length)
        .setValues([PORTAL_SETTLEMENT_HEADERS_V1.slice()])
        .setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
      forgetTabsV1_();
    }
    return true;
  } catch (e) { return false; }
}

function settlementIdV1_(trainee, tab, dupKey) {
  return normNameV1_(trainee) + '|' + String(tab || '') + '|' + String(dupKey || '');
}

/** Settled keys for filtering Settle and quieting the personnel record. */
function settledDuplicateKeysV1_() {
  var out = {};
  var t = readTabV1_(PORTAL_SETTLEMENTS_TAB);
  if (!t.ok) return out;
  t.rows.forEach(function (r) {
    var trainee = String(r[t.col['TRAINEE']] || '').trim();
    var tab = String(r[t.col['TAB']] || '').trim();
    var key = String(r[t.col['DUP KEY']] || '').trim();
    if (!key) return;
    var norm = t.col['TRAINEE NORM'] !== undefined
      ? String(r[t.col['TRAINEE NORM']] || '').trim() : '';
    if (!norm) norm = trainee;
    if (!norm) return;
    out[settlementIdV1_(norm, tab, key)] = true;
  });
  return out;
}

/**
 * Division settles a flagged pair. Does not delete or edit source rows.
 * @param {string} decision BOTH_STAND | KEEP_ROW | NOT_A_CONFLICT
 * @param {number=} keepRow required when KEEP_ROW
 * @param {Array<string>=} shownKeys for a whole response (RESP:), the skill keys the page showed (JI3)
 */
function settleDuplicateV1(traineeName, tabName, dupKey, decision, reason, keepRow, sourceTitle, shownKeys) {
  // Phase 3b I4: under the portal lock, like every other write, so the
  // "already settled?" check and the append are one step: a second Division
  // tab cannot pass the check while the first is still writing.
  return withPortalWriteLockV1_(function () {
    return settleDuplicateUnlockedV1_(traineeName, tabName, dupKey, decision, reason, keepRow, sourceTitle, shownKeys);
  });
}

function settleDuplicateUnlockedV1_(traineeName, tabName, dupKey, decision, reason, keepRow, sourceTitle, shownKeys) {
  requireWritableV1_('settle a duplicate submission');
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may settle duplicate submissions.');
  }
  var trainee = String(traineeName || '').trim();
  var tab = String(tabName || '').trim();
  var key = String(dupKey || '').trim();
  var dec = String(decision || '').trim().toUpperCase();
  var why = String(reason || '').trim();
  if (!trainee || !tab || !key) throw new Error('Missing settlement identity. Reload and try again.');
  if (['BOTH_STAND', 'KEEP_ROW', 'NOT_A_CONFLICT'].indexOf(dec) < 0) {
    throw new Error('Pick how this pair stands: both, one row, or not a conflict.');
  }
  if (reasonVisibleLengthV1_(why) < 8) {
    throw new Error('Type why. It goes on the permanent record in your name.');
  }

  // Rule K1: a name on two active master rows cannot be settled until the
  // Training Division corrects 01 TRAINEE MASTER.
  refuseIfTraineeAmbiguousV1_(trainee);

  // PR6 (review RV3BI-N1): a whole response written twice, settled once.
  if (key.indexOf('RESP:') === 0) {
    return settleResponseGroupUnlockedV1_(viewer, trainee, tab, key, dec, why, keepRow, sourceTitle, shownKeys);
  }

  var id = settlementIdV1_(trainee, tab, key);
  if (settledDuplicateKeysV1_()[id]) {
    return { ok: true, message: 'Already settled. Reload if it still shows on Settle.' };
  }

  // Re-verify the live pair so a stale or invented key cannot hide future collisions.
  var pair = duplicatePairDetailV1_(trainee, tab, key);
  trainee = pair.trainee;

  var keep = '';
  if (dec === 'KEEP_ROW') {
    keep = String(keepRow == null ? '' : keepRow).trim();
    var local = {};
    (pair.sides || []).forEach(function (s) {
      if (Number(s.row) > 0) local[String(s.row)] = true;
    });
    if (!keep || !local[keep]) {
      throw new Error('Pick which row on this book stands.');
    }
  }

  if (!ensureSettlementsLogV1_()) {
    throw new Error('Could not open or create ' + PORTAL_SETTLEMENTS_TAB + '. Nothing was written.');
  }
  var t = readTabV1_(PORTAL_SETTLEMENTS_TAB);
  if (!t.ok) throw new Error('No settlements log.');
  if (t.col['DUP KEY'] === undefined || t.col['TRAINEE'] === undefined) {
    throw new Error(PORTAL_SETTLEMENTS_TAB + ' is missing its header row. Nothing was written.');
  }

  var row = t.headers.map(function (h) {
    var H = String(h || '').trim().toUpperCase();
    if (H === 'WHEN') return new Date();
    if (H === 'TRAINEE') return trainee;
    if (H === 'TRAINEE NORM') return normNameV1_(trainee);
    if (H === 'TAB') return tab;
    if (H === 'DUP KEY') return key;
    if (H === 'DECISION') return dec;
    if (H === 'KEEP ROW') return keep;
    if (H === 'SOURCE') return String(sourceTitle || pair.source || '').trim();
    if (H === 'BY') return viewer.email;
    if (H === 'REASON') return clean_(why);
    if (H === 'VERSION') return PORTAL.VERSION;
    return '';
  });
  t.sheet.appendRow(row);
  forgetTabsV1_();
  auditRequiredV1_('DUPLICATE SETTLED', viewer.email,
    dec + ' | ' + trainee + ' | ' + tab + ' | ' + why.slice(0, 100),
    'The settlement for ' + trainee + ' was recorded.');

  var msg = 'Settled. Both submissions stay on file.';
  if (dec === 'BOTH_STAND') msg = 'Both stand. Recorded — Settle will stop raising this pair.';
  else if (dec === 'KEEP_ROW') msg = 'Row ' + keep + ' stands. Both rows stay on file.';
  else if (dec === 'NOT_A_CONFLICT') msg = 'Marked not a conflict. Settle will stop raising this pair.';
  return { ok: true, message: msg };
}

/** PR6 (review RV3BI-N1). The flagged rows of one response written twice,
 *  for one person on one source: every doubled skill of it ('ID:<rid>|<item>'
 *  keys), the ones not yet settled (open, openKeys), and the source. */
function responseGroupRowsV1_(trainee, tab, key) {
  var rid = String(key).slice('RESP:'.length);
  var person = null;
  traineesV1_().forEach(function (t) {
    if (!person && normNameV1_(t.name) === normNameV1_(trainee)) person = t;
  });
  if (!person) throw new Error('No trainee named "' + trainee + '".');
  var src = null;
  PORTAL_SOURCES.forEach(function (x) { if (!src && x.tab === tab) src = x; });
  if (!src) throw new Error('Unknown source tab ' + tab);
  var list = markCurrentV1_(submissionsFromV1_(src, person.norm), !!src.groupBy, !!src.oncePerDay);
  var settled = settledDuplicateKeysV1_();
  var flagged = list.filter(function (s) {
    return rid && s.possibleDuplicate && String(s.dupKey).indexOf('ID:') === 0 && responseIdOfV1_(s) === rid;
  });
  var open = flagged.filter(function (s) { return !settledForV1_(settled, person.name, tab, s); });
  var openKeys = [];
  open.forEach(function (s) { if (openKeys.indexOf(s.dupKey) < 0) openKeys.push(s.dupKey); });
  return { person: person, src: src, rid: rid, flagged: flagged, open: open, openKeys: openKeys };
}

/** Which write each row came from: rows sorted by TIMESTAMP, a new write after
 *  a gap of more than PORTAL_ONE_WRITE_GAP_MS_V1 (as responseWritesV1_ counts
 *  them). null when a row has no TIMESTAMP: the writes cannot be told apart. */
function responseWriteIndexV1_(rows) {
  var timed = rows.map(function (s) {
    return { s: s, t: (s.when instanceof Date && !isNaN(s.when.getTime())) ? s.when.getTime() : null };
  });
  if (timed.some(function (x) { return x.t === null; })) return null;
  timed.sort(function (a, b) { return a.t - b.t; });
  var w = 0, out = [];
  timed.forEach(function (x, i) {
    if (i && x.t - timed[i - 1].t > PORTAL_ONE_WRITE_GAP_MS_V1) w++;
    out.push({ s: x.s, write: w });
  });
  return out;
}

/** Settles every doubled skill of one response with one judgment: one
 *  PORTAL SETTLEMENTS row per skill key (the record format as before), all
 *  written in one step under the lock. "This one stands" (KEEP_ROW) keeps
 *  the write the marked row belongs to: each skill's row is its first row in
 *  that write; refused when the writes cannot be told apart - a repeated or
 *  blank EVENT ID in the marked write (JI1), or a skill whose rows in it
 *  count as more than one write by responseWritesV1_ (JI7). */
function settleResponseGroupUnlockedV1_(viewer, trainee, tab, key, dec, why, keepRow, sourceTitle, shownKeys) {
  // JI3 (review RV3BI2-S3): the judgment covers the skills the page showed.
  // A page that sends none predates this and cannot say what it showed.
  if (!Array.isArray(shownKeys)) throw new Error('Reload the page and try again.');
  var shown = Object.create(null);   // no prototype (P11)
  shownKeys.forEach(function (k) { shown[String(k == null ? '' : k).trim()] = true; });
  var g = responseGroupRowsV1_(trainee, tab, key);
  if (g.flagged.length && !g.openKeys.length) {
    return { ok: true, message: 'Already settled. Reload if it still shows on Settle.' };
  }
  // A skill of this response doubled since the page was opened is one nobody
  // looked at: refuse. A shown skill settled in the meantime is skipped.
  if (g.openKeys.some(function (k) { return !shown[k]; })) {
    throw new Error('This item has changed since you opened it. Nothing was written.');
  }
  if (g.open.length < 2) throw new Error('That pair is no longer flagged. Reload Settle.');
  trainee = g.person.name;

  var keepFor = {};
  if (dec === 'KEEP_ROW') {
    var keep = String(keepRow == null ? '' : keepRow).trim();
    var marked = null;
    g.open.forEach(function (s) { if (!marked && Number(s.row) > 0 && String(s.row) === keep) marked = s; });
    if (!keep || !marked) throw new Error('Pick which row on this book stands.');
    var idx = responseWriteIndexV1_(g.open);
    if (!idx) {
      throw new Error('A row of this response has no TIMESTAMP, so which write each row came from cannot be told. ' +
        'Pick Both stand or Not a conflict. Nothing was written.');
    }
    var w = -1;
    idx.forEach(function (x) { if (x.s === marked) w = x.write; });
    // JI1 (review RV3BI2-S1): a write pasted by hand keeps its EVENT IDs and
    // TIMESTAMPs, so it falls in the marked row's time cluster with the write
    // it was copied from. One EVENT ID twice in that cluster - or a skill with
    // more than one row there and no EVENT ID to tell them apart - means the
    // marked write cannot be separated from the other: refuse rather than
    // record the other write's rows.
    var seenEv = Object.create(null), perKey = Object.create(null), mixed = false;   // no prototype (P11)
    idx.forEach(function (x) {
      if (x.write !== w) return;
      var e = fieldValueOfV1_(x.s, /^event\s+id$/i);
      var k = x.s.dupKey;
      perKey[k] = perKey[k] || { n: 0, blank: false };
      perKey[k].n++;
      if (!e) { perKey[k].blank = true; return; }
      if (seenEv[e]) mixed = true;
      seenEv[e] = true;
    });
    Object.keys(perKey).forEach(function (k) { if (perKey[k].n > 1 && perKey[k].blank) mixed = true; });
    // JI7 (review JI1-TIME): the cluster chains rows whenever consecutive rows
    // of the response are no more than a second apart, so two writes a little
    // over a second apart, each spread over a few milliseconds, fall in one
    // cluster. responseWritesV1_, which raised the item, counts each skill's
    // rows on their own. A skill whose rows in the marked cluster count as
    // more than one write there means the cluster holds rows of another write.
    g.openKeys.forEach(function (k) {
      var inW = idx.filter(function (x) { return x.write === w && x.s.dupKey === k; })
        .map(function (x) { return x.s; });
      if (inW.length > 1 && responseWritesV1_(inW) > 1) mixed = true;
    });
    if (mixed) throw new Error('These writes cannot be told apart. Pick Both stand or Not a conflict. Nothing was written.');
    var missing = [];
    g.openKeys.forEach(function (k) {
      var rowsOf = idx.filter(function (x) { return x.write === w && x.s.dupKey === k && Number(x.s.row) > 0; })
        .map(function (x) { return Number(x.s.row); }).sort(function (a, b) { return a - b; });
      // The marked row's own skill records the marked row; every other skill
      // its first row on this book in the same write.
      if (k === marked.dupKey) keepFor[k] = String(marked.row);
      else if (rowsOf.length) keepFor[k] = String(rowsOf[0]);
      else missing.push(k);
    });
    if (missing.length) {
      throw new Error('The write that row belongs to has no row on this book for ' + missing.length +
        ' of the skills written twice, so it cannot stand for all of them. Pick Both stand or Not a conflict. ' +
        'Nothing was written.');
    }
  }

  if (!ensureSettlementsLogV1_()) {
    throw new Error('Could not open or create ' + PORTAL_SETTLEMENTS_TAB + '. Nothing was written.');
  }
  var t = readTabV1_(PORTAL_SETTLEMENTS_TAB);
  if (!t.ok) throw new Error('No settlements log.');
  if (t.col['DUP KEY'] === undefined || t.col['TRAINEE'] === undefined) {
    throw new Error(PORTAL_SETTLEMENTS_TAB + ' is missing its header row. Nothing was written.');
  }
  var when = new Date();
  var lines = g.openKeys.map(function (k) {
    return t.headers.map(function (h) {
      var H = String(h || '').trim().toUpperCase();
      if (H === 'WHEN') return when;
      if (H === 'TRAINEE') return trainee;
      if (H === 'TRAINEE NORM') return normNameV1_(trainee);
      if (H === 'TAB') return tab;
      if (H === 'DUP KEY') return k;
      if (H === 'DECISION') return dec;
      if (H === 'KEEP ROW') return keepFor[k] || '';
      if (H === 'SOURCE') return String(sourceTitle || g.src.title || '').trim();
      if (H === 'BY') return viewer.email;
      if (H === 'REASON') return clean_(why);
      if (H === 'VERSION') return PORTAL.VERSION;
      return '';
    });
  });
  // One write for every key, so the response is settled whole or not at all.
  t.sheet.getRange(t.sheet.getLastRow() + 1, 1, lines.length, lines[0].length).setValues(lines);
  forgetTabsV1_();
  auditRequiredV1_('DUPLICATE SETTLED', viewer.email,
    dec + ' | ' + trainee + ' | ' + tab + ' | one response, ' + lines.length + ' skills | ' + why.slice(0, 100),
    'The settlement for ' + trainee + ' was recorded.');

  var n = lines.length + (lines.length === 1 ? ' skill' : ' skills') + ' of this response';
  var msg = 'Settled for ' + n + '. Both submissions stay on file.';
  if (dec === 'BOTH_STAND') msg = 'Both stand, for ' + n + '. Recorded — Settle will stop raising it.';
  else if (dec === 'KEEP_ROW') msg = 'The write with row ' + String(keepRow).trim() + ' stands, for ' + n + '. Every row stays on file.';
  else if (dec === 'NOT_A_CONFLICT') msg = 'Marked not a conflict, for ' + n + '. Settle will stop raising it.';
  return { ok: true, message: msg };
}

/** One pair with both sides shaped for the settle screen (server → UI). */
function duplicatePairDetailV1(traineeName, tabName, dupKey) {
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may open a Settle pair.');
  }
  return duplicatePairDetailV1_(traineeName, tabName, dupKey);
}

/** One pair with both sides shaped for the settle screen. */
function duplicatePairDetailV1_(traineeName, tabName, dupKey) {
  var trainee = String(traineeName || '').trim();
  var tab = String(tabName || '').trim();
  var key = String(dupKey || '').trim();
  var person = null;
  traineesV1_().forEach(function (t) {
    if (!person && normNameV1_(t.name) === normNameV1_(trainee)) person = t;
  });
  if (!person) throw new Error('No trainee named "' + trainee + '".');

  var src = null;
  PORTAL_SOURCES.forEach(function (s) {
    if (!src && s.tab === tab) src = s;
  });
  if (!src) throw new Error('Unknown source tab ' + tab);

  var list, sides, group = null;
  if (key.indexOf('RESP:') === 0) {
    // PR6 (review RV3BI-N1): a whole response written twice - every doubled
    // skill of it not yet settled.
    group = responseGroupRowsV1_(person.name, tab, key);
    sides = group.open;
  } else {
    list = markCurrentV1_(submissionsFromV1_(src, person.norm), !!src.groupBy, !!src.oncePerDay);
    // Only a group still raised is a pair: the rows of one combined response
    // share a response id and are not one (I7).
    sides = list.filter(function (s) { return s.dupKey === key && s.possibleDuplicate; });
  }
  if (sides.length < 2) {
    throw new Error('That pair is no longer flagged. Reload Settle.');
  }

  var out = {
    trainee: person.name,
    tab: tab,
    source: src.title,
    dupKey: key,
    why: dupWhyV1_(key),
    sides: sides.map(function (s) {
      return {
        row: s.row,
        when: whenTextV1_(s.when),
        by: s.by || '',
        group: s.group || '',
        book: s.book || '',
        fields: (s.fields || []).slice(0, 12)
      };
    })
  };
  // PR6 (review RV3BI-N2): a name on two active rows - the two sides may be
  // two people's. The caution goes with the pair; settling it is refused (K1).
  var caution = k1CautionV1_(traineeK1V1_(person.name));
  if (caution) { out.ambiguous = true; out.caution = caution; }
  if (group) {
    out.keys = group.openKeys.slice();
    out.skills = group.openKeys.map(function (k) {
      var one = null;
      group.open.forEach(function (s) { if (!one && s.dupKey === k) one = s; });
      return (one && one.group) || '';
    });
  }
  return out;
}
