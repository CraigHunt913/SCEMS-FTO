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
 */
function settleDuplicateV1(traineeName, tabName, dupKey, decision, reason, keepRow, sourceTitle) {
  // Phase 3b I4: under the portal lock, like every other write, so the
  // "already settled?" check and the append are one step: a second Division
  // tab cannot pass the check while the first is still writing.
  return withPortalWriteLockV1_(function () {
    return settleDuplicateUnlockedV1_(traineeName, tabName, dupKey, decision, reason, keepRow, sourceTitle);
  });
}

function settleDuplicateUnlockedV1_(traineeName, tabName, dupKey, decision, reason, keepRow, sourceTitle) {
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
  if (why.length < 8) {
    throw new Error('Type why. It goes on the permanent record in your name.');
  }

  // Rule K1: a name on two active master rows cannot be settled until the
  // Training Division corrects 01 TRAINEE MASTER.
  refuseIfTraineeAmbiguousV1_(trainee);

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

  var list = markCurrentV1_(submissionsFromV1_(src, person.norm), !!src.groupBy, !!src.oncePerDay);
  // Only a group still raised is a pair: the rows of one combined response
  // share a response id and are not one (I7).
  var sides = list.filter(function (s) { return s.dupKey === key && s.possibleDuplicate; });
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
  return out;
}
