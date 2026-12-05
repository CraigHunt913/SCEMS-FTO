/**
 * SCEMS Field Training Tracker — 10_identity
 *
 * Resolving a person to a role, and the roster behind it.
 *
 *
 * What the blocks these came from used to say, kept because for several
 * of them it is the only record of why they exist:
 *
 *   Stable identity: the person registry, name resolution, FTO scope,
 *   authorization by verified email, and the read-only identity migration
 *   preview.
 *   DESIGN
 *   - Display names remain human-readable everywhere users look.
 *   - Code joins on PERSON IDs once the registry exists; before migration
 *   it falls back to normalized-name resolution that REFUSES ambiguity.
 *   - Two people are never merged because their names match. An ambiguous
 *   resolution returns the ambiguity for human review; it never guesses.
 *   - Historical rows are never rewritten here. The registry is additive.
 */

/* ---------------------------------------------------------------- *
 *  Registry access
 * ---------------------------------------------------------------- */

/** Loads 90 PERSON REGISTRY into lookup maps. Safe before migration:
 *  returns ok:false and empty maps if the sheet does not exist yet. */
function loadRegistryV20_1_() {
  var t = readTableV20_1_(TAB.REGISTRY, 4);
  var out = {
    // Phase 3b T-N5 (as R5): no prototype, so a PERSON ID, name, employee id or
    // email such as '__proto__' or 'constructor' is an ordinary key (byNorm
    // threw for a row normalised to 'constructor').
    ok: t.ok, byId: Object.create(null), byNorm: Object.create(null), byEmployeeId: Object.create(null),
    byEmail: Object.create(null), rows: []
  };
  if (!t.ok) return out;
  t.rows.forEach(function (r) {
    var id = String(r[t.col['PERSON ID']] || '').trim();
    if (!id) return;
    var rec = {
      personId: id,
      type: String(r[t.col['TYPE']] || '').trim(),
      name: cleanNameV20_1_(r[t.col['DISPLAY NAME']]),
      norm: String(r[t.col['NORMALIZED NAME']] || '').trim() ||
            normalizeNameV20_1_(r[t.col['DISPLAY NAME']]),
      employeeId: String(r[t.col['EMPLOYEE ID']] || '').trim(),
      email: String(r[t.col['EMAIL']] || '').trim().toLowerCase(),
      certLevel: String(r[t.col['CERT LEVEL']] || '').trim(),
      shift: String(r[t.col['SHIFT']] || '').trim(),
      trainsEmt: String(r[t.col['TRAINS EMT']] || '').trim().toUpperCase() === 'Y',
      trainsAemt: String(r[t.col['TRAINS AEMT']] || '').trim().toUpperCase() === 'Y',
      trainsPmd: String(r[t.col['TRAINS PARAMEDIC']] || '').trim().toUpperCase() === 'Y',
      role: String(r[t.col['ROLE']] || '').trim(),
      // v20.8 (review8 F3): 'N' or 'No', any case, trimmed, is inactive. It
      // used to be 'N' only, so a row marked 'No' still granted its roles.
      // A blank cell still reads as active, as before. Round 8b cleanup (T9):
      // read after the invisible characters are removed (activeCellIsNoV20_8_),
      // so 'N' + U+200B is 'N' and grants no role.
      active: !activeCellIsNoV20_8_(r[t.col['ACTIVE']])
    };
    out.rows.push(rec);
    out.byId[id] = rec;
    if (rec.norm) {
      if (!out.byNorm[rec.norm]) out.byNorm[rec.norm] = [];
      out.byNorm[rec.norm].push(rec);
    }
    if (rec.employeeId) {
      if (!out.byEmployeeId[rec.employeeId]) out.byEmployeeId[rec.employeeId] = [];
      out.byEmployeeId[rec.employeeId].push(rec);
    }
    if (rec.email) out.byEmail[rec.email] = rec;
  });
  return out;
}

/** Round 8b cleanup (T9; CONTRACT "Registry ACTIVE for roles"). True when an
 *  ACTIVE cell reads N or No, in any case, once the invisible characters
 *  U+200B-U+200D, U+2060, U+FEFF, U+00C2 and U+00AD are removed, U+00A0 is
 *  read as a space and the text is trimmed. Everything else, a blank cell
 *  included, is active. The one reading for every ACTIVE cell that grants a
 *  role or names a person: loadRegistryV20_1_, the 22 FTO ROSTER reader
 *  (rosterFtoRecordsV20_1_) and registryPersonIdForEmailV20_8_. Not the K2
 *  Medical Director reading (blank / y / yes), which is stricter on purpose.
 *  v20.8 (Phase 3b A3): the cell is read through activeCellTextV20_8_, so
 *  every other invisible or look-alike character is removed too ('N' with
 *  U+2063, U+180E, U+034F or U+200E, and a fullwidth N, read N). */
function activeCellIsNoV20_8_(v) {
  return /^(n|no)$/i.test(activeCellTextV20_8_(v));
}

/** v20.8 (Phase 3b A3). An ACTIVE cell as activeCellIsNoV20_8_ compares it:
 *  NFKC-normalised (a fullwidth or other compatibility N reads N; U+00A0
 *  reads as a space); every format (Cf) and non-spacing mark (Mn) character
 *  removed, with the T9 set (U+200B-U+200D, U+2060, U+FEFF, U+00C2, U+00AD);
 *  then trimmed. Apps Script V8 has String.prototype.normalize and u-flag
 *  property escapes; where either is missing the fallback below maps the
 *  fullwidth ASCII block and removes the listed Cf / Mn ranges. */
function activeCellTextV20_8_(v) {
  var s = String(v == null ? '' : v);
  var normalized = false;
  if (typeof s.normalize === 'function') {
    try { s = s.normalize('NFKC'); normalized = true; } catch (e) {}
  }
  if (!normalized) {
    s = s.replace(/[\uFF01-\uFF5E]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/\u3000/g, ' ');
  }
  var invisible;
  try { invisible = new RegExp('[\\p{Cf}\\p{Mn}]', 'gu'); } catch (e2) { invisible = null; }
  s = invisible ? s.replace(invisible, '') : s.replace(ACTIVE_CELL_CF_MN_FALLBACK_V20_8_, '');
  return s.replace(/[\u200B\u200C\u200D\u2060\uFEFF\u00C2\u00AD]/g, '').replace(/\u00A0/g, ' ').trim();
}

/** v20.8 (Phase 3b A3). activeCellTextV20_8_'s removal set where u-flag
 *  property escapes are not available: the Cf characters and the combining
 *  (Mn) blocks an ACTIVE cell can plausibly carry, plus the tag and
 *  variation-selector supplement planes (as surrogate pairs). */
var ACTIVE_CELL_CF_MN_FALLBACK_V20_8_ = new RegExp('[' +
  '\\u00AD\\u0300-\\u036F\\u0483-\\u0489\\u0591-\\u05BD\\u0600-\\u0605\\u061C\\u06DD\\u070F\\u0890\\u0891\\u08E2' +
  '\\u180B-\\u180F\\u1AB0-\\u1AFF\\u1DC0-\\u1DFF\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u2064\\u2066-\\u206F' +
  '\\u20D0-\\u20F0\\uFE00-\\uFE0F\\uFE20-\\uFE2F\\uFEFF\\uFFF9-\\uFFFB' +
  ']|\\uD804\\uDCBD|\\uD804\\uDCCD|\\uD80D[\\uDC30-\\uDC3F]|\\uDB40[\\uDC01-\\uDC7F\\uDD00-\\uDDEF]', 'g');

/* ---------------------------------------------------------------- *
 *  Trainee master and FTO roster readers (legacy sheets, read-only)
 * ---------------------------------------------------------------- */

/** v20.8.1 (Phase 3c T8). READ-ONLY. '' when 01 TRAINEE MASTER can be read
 *  as a list of trainees; otherwise what is wrong, naming the tab: it is
 *  missing (renamed or deleted), or its row-4 header has no trainee column.
 *  masterTraineeRowsV20_1_ then returns no rows, which every count would
 *  read as 0 trainees; the counters and the health check ask this first. */
function masterReadProblemV20_8_() {
  var t = readTableV20_1_(TAB.MASTER, 4);
  if (!t.ok) return TAB.MASTER + ' is missing: no tab has that name (renamed or deleted?)';
  if (t.col['TRAINEE'] === undefined) return TAB.MASTER + ' has no Trainee column in its row-4 header';
  return '';
}

/** All trainee rows from 01 TRAINEE MASTER, header-mapped. */
function masterTraineeRowsV20_1_() {
  var t = readTableV20_1_(TAB.MASTER, 4);
  var out = [];
  if (!t.ok) return out;
  t.rows.forEach(function (r, i) {
    var name = cleanNameV20_1_(r[t.col['TRAINEE']]);
    if (!name) return;
    out.push({
      row: t.firstDataRow + i,
      name: name,
      rawName: String(r[t.col['TRAINEE']] == null ? '' : r[t.col['TRAINEE']]),
      norm: normalizeNameV20_1_(name),
      employeeId: String(r[t.col['EMPLOYEE ID']] || '').trim(),
      level: String(r[t.col['LEVEL']] || '').trim(),
      entryProfile: String(r[t.col['ENTRY PROFILE']] || '').trim(),
      fto: cleanNameV20_1_(r[t.col['ASSIGNED FTO']]),
      startDate: parseDateSafeV20_1_(r[t.col['START DATE']]),
      phase: String(r[t.col['CURRENT PHASE']] || '').trim(),
      setStatus: String(r[t.col['SET STATUS']] || '').trim(),
      email: String(r[t.col['TRAINEE EMAIL']] || '').trim().toLowerCase(),
      phaseStart: parseDateSafeV20_1_(r[t.col['PHASE START DATE']]),
      // Match portal: Cleared / Independent, Closed / Released, withdrawn, archived.
      closed: INACTIVE_STATUS_RE_V20_8.test(String(r[t.col['SET STATUS']] || ''))
    });
  });
  return out;
}

/* ---------------------------------------------------------------- *
 *  v20.8 : ONE definition of "active trainee" for every status consumer
 *
 *  06 PHASE - STATUS ENGINE carries a row for EVERY master row, and keeps
 *  computing for a Cleared or Closed trainee: days since evaluation climbs,
 *  and COMPUTED STATUS reads "Cleared to Independent Practice (engine:
 *  Delayed)". Each consumer used to decide for itself whether that row was
 *  a live trainee: the Monday digest checked, the HOME action panel, the
 *  daily overdue mail and the analytics fallback did not. That is how HOME
 *  listed OVERDUE and SHIFT EVALUATION NEEDED for people already released.
 *  Everything below asks the same question the same way.
 * ---------------------------------------------------------------- */

/** A Program status that means the person is no longer in training. */
var INACTIVE_STATUS_RE_V20_8 = /closed|released|cleared|independent|withdraw|archiv/i;

/** Normalised names of master trainees who are out of training: EVERY master
 *  row with that name has an inactive Program status.
 *  v20.8 round 8b (G2, the single active-trainee definition shared with rule
 *  K1): a name with an active row is not closed. One active row beside an old
 *  cleared row (re-enrolment) is that trainee; two or more active rows are
 *  kept visible, and the readers that show a reason say that more than one
 *  trainee row matches the name. It marked a name closed when ANY row was, so
 *  a re-enrolled trainee dropped off the digest, the overdue mails and HOME. */
function closedTraineeNormsV20_8_() {
  var closed = Object.create(null), open = Object.create(null), out = Object.create(null);   // no prototype: a name such as 'constructor' is an ordinary key
  try {
    masterTraineeRowsV20_1_().forEach(function (m) { if (m.closed) closed[m.norm] = true; else open[m.norm] = true; });
  } catch (e) {}
  Object.keys(closed).forEach(function (k) { if (!open[k]) out[k] = true; });
  return out;
}

/** True when an engine row (positional: A trainee, F human-set status) is a
 *  trainee still in training. A row is inactive when its own human-set status
 *  says so, or the master marks that person closed. */
function engineRowIsActiveV20_8_(r, closedNorms) {
  var name = cleanNameV20_1_(r && r[0]);
  if (!name) return false;
  if (INACTIVE_STATUS_RE_V20_8.test(String((r && r[5]) || ''))) return false;
  return !(closedNorms || closedTraineeNormsV20_8_())[normalizeNameV20_1_(name)];
}

/** v20.8 (D-11). Every engine row from row 5 to the last row, `width`
 *  columns wide. The engine holds one row per master row, so a reader that
 *  stops at row 44 silently loses everyone below it. [] when there is none. */
function engineValuesV20_8_(width) {
  var sh = getSheetOrNullV20_1_(TAB.ENGINE);
  if (!sh || sh.getLastRow() < 5) return [];
  return sh.getRange(5, 1, sh.getLastRow() - 4, width || 22).getValues();
}

/** Engine rows (every row, not just the first 40) for active trainees only.
 *  Pass an array as `sheetRows` to receive each kept row's sheet row number. */
function activeEngineRowsV20_8_(width, sheetRows) {
  var closed = closedTraineeNormsV20_8_();
  var out = [];
  engineValuesV20_8_(width).forEach(function (r, i) {
    if (!engineRowIsActiveV20_8_(r, closed)) return;
    out.push(r);
    if (sheetRows) sheetRows.push(5 + i);
  });
  return out;
}

/** Active (not closed/cleared/released) trainees. ZZ TEST rows appear only in
 *  test mode so drills never pollute live dropdowns. */
function activeTraineesV20_1_() {
  var testOk = isTestMode_();
  return masterTraineeRowsV20_1_().filter(function (r) {
    if (r.closed) return false;
    if (r.name.indexOf('EXAMPLE') === 0) return false;
    if (r.name.indexOf(TEST_PREFIX) === 0 && !testOk) return false;
    return true;
  });
}

/** All FTO rows from 22 FTO ROSTER, header-mapped. EMAIL and EMPLOYEE ID
 *  columns are read when present (added by migration). */
function rosterFtoRecordsV20_1_() {
  var t = readTableV20_1_(TAB.FTO_ROSTER, 4);
  var out = [];
  if (!t.ok) return out;
  t.rows.forEach(function (r, i) {
    var name = cleanNameV20_1_(r[t.col['FTO NAME']]);
    if (!name) return;
    out.push({
      row: t.firstDataRow + i,
      name: name,
      norm: normalizeNameV20_1_(name),
      shift: String(r[t.col['SHIFT']] || '').trim(),
      certLevel: String(r[t.col['CERT LEVEL']] || '').trim(),
      trainsEmt: String(r[t.col['TRAINS EMT']] || '').trim().toUpperCase() === 'Y',
      trainsAemt: String(r[t.col['TRAINS AEMT']] || '').trim().toUpperCase() === 'Y',
      trainsPmd: String(r[t.col['TRAINS PARAMEDIC']] || '').trim().toUpperCase() === 'Y',
      // Round 8b cleanup (T9): the registry's reading (activeCellIsNoV20_8_).
      // It was 'N' only, as written: 'No' or 'N' + U+200B kept the FTO role.
      active: !activeCellIsNoV20_8_(r[t.col['ACTIVE']]),
      email: t.col['EMAIL'] !== undefined ? String(r[t.col['EMAIL']] || '').trim().toLowerCase() : '',
      employeeId: t.col['EMPLOYEE ID'] !== undefined ? String(r[t.col['EMPLOYEE ID']] || '').trim() : ''
    });
  });
  return out;
}

/** Active FTO display names. Name and behavior preserved from v19/v20 —
 *  this remains the single effective definition. */
function ftoList_() {
  var out = [];
  rosterFtoRecordsV20_1_().forEach(function (f) {
    if (f.active && out.indexOf(f.name) < 0) out.push(f.name);
  });
  return out;
}

/** Whether an FTO's roster scope permits training the given level. */
function ftoScopeAllowsV20_1_(ftoRec, level) {
  if (!ftoRec) return false;
  if (level === 'EMT') return ftoRec.trainsEmt;
  if (level === 'Advanced EMT') return ftoRec.trainsAemt;
  if (level === 'Paramedic') return ftoRec.trainsPmd;
  return false;
}

/* ---------------------------------------------------------------- *
 *  Resolution : names to people, refusing ambiguity
 * ---------------------------------------------------------------- */

/** Resolves a trainee by display name. Registry first; master fallback.
 *  Returns { ok, record, personId, ambiguous:[], reason }. Never merges,
 *  never guesses between two candidates. */
function resolveTraineeV20_1_(name) {
  var norm = normalizeNameV20_1_(name);
  if (!norm) return { ok: false, record: null, personId: '', ambiguous: [], reason: 'empty name' };
  var reg = loadRegistryV20_1_();
  if (reg.ok) {
    var hits = (reg.byNorm[norm] || []).filter(function (p) { return p.type === 'TRAINEE'; });
    if (hits.length === 1) {
      var masterHit = masterTraineeRowsV20_1_().filter(function (m) { return m.norm === norm; });
      // v20.8 (B-14): a registry person with no master row (closed and cleared,
      // or archived) used to resolve as valid with no record, which skipped the
      // closed, FTO-scope and level checks and let evidence be ACCEPTED.
      if (!masterHit.length) {
        return { ok: false, record: null, personId: hits[0].personId, ambiguous: [],
                 reason: 'not on 01 TRAINEE MASTER (closed or archived?)' };
      }
      // v20.8 round 8b (rule K1): with more than one master row of the name, the
      // single active row (it took the first row, which could be the cleared one).
      // Two or more active rows: ambiguous (fail closed). No active row: the first
      // row, as before; it is closed, and every caller refuses a closed trainee.
      if (masterHit.length > 1) {
        var regPick = singleActiveMasterRowV20_8_(masterHit);
        if (regPick.record) return { ok: true, record: regPick.record, personId: hits[0].personId, ambiguous: [], reason: '' };
        if (regPick.active > 1 || regPick.inDoubt.length) {
          return { ok: false, record: null, personId: hits[0].personId,
                   ambiguous: masterHit.map(function (x) { return 'master row ' + x.row; }),
                   reason: regPick.inDoubt.length ? hiddenStatusReasonV20_8_(regPick.inDoubt)
                     : 'ambiguous: ' + regPick.active + ' active master rows share this name (' +
                       DUPLICATE_TRAINEE_PHRASE_V20_8 + ')' };
        }
      }
      return { ok: true, record: masterHit[0], personId: hits[0].personId, ambiguous: [], reason: '' };
    }
    if (hits.length > 1) {
      return { ok: false, record: null, personId: '', ambiguous: hits.map(function (h) { return h.personId; }),
               reason: 'ambiguous: ' + hits.length + ' registry people share this name' };
    }
  }
  var m = masterTraineeRowsV20_1_().filter(function (r) { return r.norm === norm; });
  if (m.length === 1) return { ok: true, record: m[0], personId: '', ambiguous: [], reason: '' };
  if (m.length > 1) {
    // v20.8 round 8b (rule K1): a cleared row beside one active row is that
    // trainee (re-enrolment), not 'ambiguous'. Not exactly one active: ambiguous.
    var pick = singleActiveMasterRowV20_8_(m);
    if (pick.record) return { ok: true, record: pick.record, personId: '', ambiguous: [], reason: '' };
    return { ok: false, record: null, personId: '', ambiguous: m.map(function (x) { return 'master row ' + x.row; }),
             reason: pick.inDoubt.length ? hiddenStatusReasonV20_8_(pick.inDoubt)
               : 'ambiguous: ' + m.length + ' master rows share this name' };
  }
  return { ok: false, record: null, personId: '', ambiguous: [], reason: 'not found' };
}

/** v20.8 round 8b (rule K1). Which of one name's 01 TRAINEE MASTER rows (as
 *  masterTraineeRowsV20_1_ reads them) is the trainee: one row is; of more
 *  than one, the single row that is active by the one active-trainee
 *  definition (`closed` false, as closedTraineeNormsV20_8_ and
 *  traineeRecordV19_ read it). { record: that row, or null when not exactly
 *  one is active; active: how many rows are active; inDoubt: the rows whose
 *  status hides an inactive word (statusHidesInactiveV20_8_) }.
 *  Round 8b cleanup (T8b): with more than one row, a row in doubt is never
 *  picked: the name is unresolved (fail closed), as it was before K1 came to
 *  this function. A 'Clo'+U+200B+'sed' row beside an old 'Closed / Released'
 *  row would otherwise be the one active row, and could be advanced, given
 *  evidence or archived. One row on its own is unchanged. */
function singleActiveMasterRowV20_8_(rows) {
  if (rows.length === 1) return { record: rows[0], active: rows[0].closed ? 0 : 1, inDoubt: [] };
  var act = rows.filter(function (r) { return !r.closed; });
  var doubt = rows.filter(function (r) { return statusHidesInactiveV20_8_(r.setStatus); });
  return { record: act.length === 1 && !doubt.length ? act[0] : null, active: act.length, inDoubt: doubt };
}

/** Round 8b cleanup (T8b). True when a PROGRAM STATUS reads active as the
 *  cell reads (INACTIVE_STATUS_RE_V20_8 on the raw text, the one definition)
 *  but inactive once the invisible characters U+200B-U+200D, U+2060, U+FEFF,
 *  U+00C2 and U+00AD are removed and U+00A0 is read as a space: 'Clo' +
 *  U+200B + 'sed'. It does not change the definition; resolveTraineeV20_1_
 *  uses it only to refuse to choose. */
function statusHidesInactiveV20_8_(status) {
  var raw = String(status == null ? '' : status);
  if (INACTIVE_STATUS_RE_V20_8.test(raw)) return false;
  return INACTIVE_STATUS_RE_V20_8.test(raw.replace(/[\u200B\u200C\u200D\u2060\uFEFF\u00C2\u00AD]/g, '')
    .replace(/\u00A0/g, ' '));
}

/** The refusal reason for rows whose status hides an inactive word. `single`:
 *  the name is on one master row only, so it is not called ambiguous. */
function hiddenStatusReasonV20_8_(rows, single) {
  return (single ? '' : 'ambiguous: ' + DUPLICATE_TRAINEE_PHRASE_V20_8 + ', and ') +
    'PROGRAM STATUS on ' + TAB.MASTER + ' row ' +
    rows.map(function (x) { return x.row; }).join(', ') + ' holds an invisible character inside a word that ' +
    'reads closed or cleared, so it cannot be told whether that row is active. Retype that cell, then try again.';
}

/** Round 8b cleanup (T8c; CONTRACT "Master STATUS (lead, REVISED)"). The
 *  WRITE GUARD for release, close and advance (and, since F1, every writer
 *  that acts for a trainee: a skill sign-off, skill evidence, the stranded
 *  migration, the guided queue, the backfill cleanup, a handover card): null
 *  when they may write, or
 *  { rows, reason } when a 01 TRAINEE MASTER row with this cleaned name (the
 *  row they would write, or another row of the name) is in doubt
 *  (statusHidesInactiveV20_8_). Only the writers call it: key computation
 *  (releaseKeysV20_8_, traineeRecordV19_, rule K1) never does, and still reads
 *  PROGRAM STATUS as the cell reads. READ-ONLY. */
function masterStatusWriteHoldV20_8_(name) {
  var norm = normalizeNameV20_1_(name);
  if (!norm) return null;
  var mine = masterTraineeRowsV20_1_().filter(function (r) { return r.norm === norm; });
  var doubt = mine.filter(function (r) { return statusHidesInactiveV20_8_(r.setStatus); });
  return doubt.length ? { rows: doubt, reason: hiddenStatusReasonV20_8_(doubt, mine.length === 1) } : null;
}

/** Round 8b cleanup (F1). masterStatusWriteHoldV20_8_ remembered per cleaned
 *  name, for a writer that walks many queue rows. A writer that reads
 *  closedTraineeNormsV20_8_ to decide it may act asks this as well: a name
 *  whose rows are [an old 'Closed / Released', a current 'Clo'+U+200B+'sed']
 *  is not closed by that rule (the second row reads active as written), so
 *  without the hold it was treated as re-enrolled and written for. READ-ONLY. */
function writeHoldLookupV20_8_() {
  // A map with no prototype, so a name that normalises to '__proto__' or
  // 'constructor' is an ordinary key (review R5).
  var seen = Object.create(null);
  return function (name) {
    var norm = normalizeNameV20_1_(name);
    if (!norm) return null;
    if (!(norm in seen)) seen[norm] = masterStatusWriteHoldV20_8_(name);
    return seen[norm];
  };
}

/** Resolves an FTO by display name against the roster. */
function resolveFtoV20_1_(name) {
  var norm = normalizeNameV20_1_(name);
  if (!norm) return { ok: false, record: null, reason: 'empty name' };
  var hits = rosterFtoRecordsV20_1_().filter(function (f) { return f.norm === norm; });
  if (hits.length === 1) return { ok: true, record: hits[0], reason: '' };
  if (hits.length > 1) return { ok: false, record: null, reason: 'ambiguous: ' + hits.length + ' roster rows' };
  return { ok: false, record: null, reason: 'not on the FTO roster' };
}

/* ---------------------------------------------------------------- *
 *  Authorization : verified email → roles
 * ---------------------------------------------------------------- */

/** v20.8 (D1). True only when a 90 PERSON REGISTRY ROLE title, normalised,
 *  is exactly 'division chief of training': the documented title, the one the
 *  migration writes for CONFIG.TCO_EMAIL (DUAL_ROLE_TRAINING_V19).
 *  Normalised: the stray U+00C2 and the invisible U+200B, U+200C, U+200D,
 *  U+2060 and U+FEFF removed, U+00A0 read as a space, whitespace collapsed,
 *  trimmed, case ignored. 'Training Division', 'Medical Director', 'Chief',
 *  'Assistant Chief', 'Leader' and every other title are not (review8 F1:
 *  which other titles mean Training Division is an owner question). */
function registryTitleIsDivisionV20_8_(title) {
  var t = String(title == null ? '' : title)
    .replace(/[\u00C2\u200B\u200C\u200D\u2060\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ').trim().toLowerCase();
  return t === 'division chief of training';
}

/** Maps a VERIFIED email address to roles. The allowlist is the person
 *  registry's EMAIL column plus the configured leadership addresses.
 *  A typed name is never an identity; only this function grants roles. */
function resolveAuthorizedActorV20_1_(email) {
  var e = String(email || '').trim().toLowerCase();
  var out = { email: e, roles: [], person: null, ftoRecord: null, ok: false };
  if (!isValidEmailV20_1_(e)) return out;

  if (e === String(CONFIG.FTO_PROGRAM_DIRECTOR || '').toLowerCase()) out.roles.push('PROGRAM_DIRECTOR');
  if (e === String(CONFIG.TCO_EMAIL).toLowerCase()) out.roles.push('TRAINING_DIVISION');
  if (e === String(CONFIG.CHIEF_EMAIL).toLowerCase()) out.roles.push('COMMAND');
  if (e === String(CONFIG.ACHIEF_EMAIL).toLowerCase()) out.roles.push('COMMAND');
  if (e === String(CONFIG.MD_EMAIL).toLowerCase()) out.roles.push('MEDICAL_DIRECTOR');
  String(CONFIG.SUPERVISOR_EMAILS).toLowerCase().split(/[,;\s]+/).forEach(function (s) {
    if (s && s === e && out.roles.indexOf('PROGRAM') < 0) out.roles.push('PROGRAM');
  });
  Object.keys(SHIFT_SUPERVISORS_V19).forEach(function (s) {
    var v = SHIFT_SUPERVISORS_V19[s];
    if (String(v.email || '').toLowerCase() === e || String(v.assist || '').toLowerCase() === e) {
      if (out.roles.indexOf('SUPERVISOR') < 0) out.roles.push('SUPERVISOR');
    }
  });

  var reg = loadRegistryV20_1_();
  // v20.1.0e: the roster's EMAIL column is part of the allowlist directly,
  // so filling tab 22 alone authorizes an FTO — no registry mirroring step.
  if (reg.ok && !reg.byEmail[e]) {
    var rosterHit = rosterFtoRecordsV20_1_().filter(function (f) {
      return f.email === e && f.active;
    })[0];
    if (rosterHit) {
      reg.byEmail[e] = {
        personId: 'ROSTER:' + rosterHit.norm, type: 'FTO', name: rosterHit.name,
        norm: rosterHit.norm, employeeId: rosterHit.employeeId, email: e,
        certLevel: rosterHit.certLevel, role: '', active: true
      };
    }
  }
  if (reg.ok && reg.byEmail[e]) {
    out.person = reg.byEmail[e];
    if (out.person.type === 'FTO' && out.person.active) out.roles.push('FTO');
    if (out.person.type === 'TRAINEE' && out.person.active) out.roles.push('TRAINEE');
    // v20.8 (D1, R2): only an active row titled for the Training Division adds
    // TRAINING_DIVISION, and never to someone CONFIG already names Medical
    // Director or Chief / Assistant Chief. It used to be any title containing
    // chief|director|leader, which handed the Medical Director and both Chiefs
    // ADVANCE, CLOSE, CHANGE DELIVERY MODE and RUN BACKUP. The row must also be
    // TYPE 'LEADER' (review8 F2): the migration writes titles only on LEADER
    // rows, and every active titled row in production is one.
    if (out.person.active && out.person.type === 'LEADER' &&
        registryTitleIsDivisionV20_8_(out.person.role) &&
        out.roles.indexOf('MEDICAL_DIRECTOR') < 0 && out.roles.indexOf('COMMAND') < 0) {
      if (out.roles.indexOf('TRAINING_DIVISION') < 0) out.roles.push('TRAINING_DIVISION');
    }
  }
  if (out.roles.indexOf('FTO') >= 0 && out.person) {
    var f = rosterFtoRecordsV20_1_().filter(function (r) { return r.norm === out.person.norm; });
    out.ftoRecord = f.length === 1 ? f[0] : null;
  }
  out.ok = out.roles.length > 0;
  return out;
}

/** True when the actor may view/receive this trainee's development record:
 *  Training Division and Medical Director always; an FTO when the trainee
 *  is active and the FTO's roster scope covers the trainee's level. */
function actorMayViewTraineeV20_1_(actor, traineeRecord) {
  if (!actor || !actor.ok || !traineeRecord) return false;
  if (actor.roles.indexOf('PROGRAM_DIRECTOR') >= 0) return true;
  if (actor.roles.indexOf('TRAINING_DIVISION') >= 0) return true;
  if (actor.roles.indexOf('MEDICAL_DIRECTOR') >= 0) return true;
  if (actor.roles.indexOf('COMMAND') >= 0) return true;
  if (actor.roles.indexOf('FTO') >= 0 && actor.ftoRecord && actor.ftoRecord.active) {
    if (traineeRecord.closed) return false;
    return ftoScopeAllowsV20_1_(actor.ftoRecord, traineeRecord.level);
  }
  return false;
}

/* ---------------------------------------------------------------- *
 *  Identity issue detection (read-only)
 * ---------------------------------------------------------------- */

function levenshteinV20_1_(a, b) {
  a = String(a); b = String(b);
  if (a === b) return 0;
  var m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  var prev = [], cur = [];
  for (var j = 0; j <= n; j++) prev[j] = j;
  for (var i = 1; i <= m; i++) {
    cur[0] = i;
    for (var k = 1; k <= n; k++) {
      cur[k] = Math.min(prev[k] + 1, cur[k - 1] + 1,
        prev[k - 1] + (a.charAt(i - 1) === b.charAt(k - 1) ? 0 : 1));
    }
    var t = prev; prev = cur; cur = t;
  }
  return prev[n];
}

/** Scans master, roster, archive, and decision logs for identity defects.
 *  Read-only; returns a structured report used by the audit and by the
 *  migration preview. */
function identityIssuesV20_1_() {
  var issues = { duplicateEmployeeIds: [], whitespaceNames: [], nearDuplicates: [],
                 missingEmployeeIds: [], missingEmails: [], archiveConflicts: [],
                 deciderVariants: [], closedWithOpenWork: [] };
  var trainees = masterTraineeRowsV20_1_();

  var byEmp = Object.create(null);                   // Phase 3b T-N5
  trainees.forEach(function (r) {
    if (!r.employeeId) { issues.missingEmployeeIds.push(r.name + ' (row ' + r.row + ')'); return; }
    if (!byEmp[r.employeeId]) byEmp[r.employeeId] = [];
    byEmp[r.employeeId].push(r);
  });
  Object.keys(byEmp).forEach(function (id) {
    if (byEmp[id].length > 1) {
      issues.duplicateEmployeeIds.push(id + ' → ' +
        byEmp[id].map(function (r) { return r.name + ' (row ' + r.row + ')'; }).join(' AND '));
    }
  });

  trainees.forEach(function (r) {
    if (r.rawName !== r.name) {
      issues.whitespaceNames.push('master row ' + r.row + ': "' + r.rawName + '" → "' + r.name + '"');
    }
    if (!r.email) issues.missingEmails.push(r.name + ' (row ' + r.row + ')');
  });

  for (var i = 0; i < trainees.length; i++) {
    for (var j = i + 1; j < trainees.length; j++) {
      var d = levenshteinV20_1_(trainees[i].norm, trainees[j].norm);
      if (d > 0 && d <= 2 && trainees[i].employeeId !== trainees[j].employeeId) {
        issues.nearDuplicates.push('"' + trainees[i].name + '" (row ' + trainees[i].row +
          ', ' + (trainees[i].employeeId || 'no ID') + ') vs "' + trainees[j].name +
          '" (row ' + trainees[j].row + ', ' + (trainees[j].employeeId || 'no ID') +
          ') : distance ' + d + ' — HUMAN REVIEW, never auto-merged');
      }
    }
  }

  var arch = readTableV20_1_(TAB.ARCHIVE, 4);
  if (arch.ok) {
    arch.rows.forEach(function (r, k) {
      var an = normalizeNameV20_1_(r[arch.col['TRAINEE']]);
      if (!an) return;
      // A VOID annotation in NOTES marks an archive row recorded in error
      // (trainee never actually left). Honored here; the row itself stays.
      if (arch.col['NOTES'] !== undefined &&
          String(r[arch.col['NOTES']] || '').indexOf('VOID') >= 0) return;
      trainees.forEach(function (t) {
        if (t.norm === an && !t.closed) {
          issues.archiveConflicts.push(cleanNameV20_1_(r[arch.col['TRAINEE']]) +
            ': archived (archive row ' + (arch.firstDataRow + k) + ') yet active on master row ' + t.row);
        }
      });
    });
  }

  var so = readTableV20_1_(TAB.SKILL_SIGNOFF, 4);
  var variants = Object.create(null);                // Phase 3b T-N5
  if (so.ok && so.col['DECIDED BY'] !== undefined) {
    so.rows.forEach(function (r) {
      var raw = String(r[so.col['DECIDED BY']] || '').trim();
      if (!raw) return;
      var key = normalizeNameV20_1_(raw).replace(/[.\s]/g, '');
      if (!variants[key]) variants[key] = {};
      variants[key][raw] = true;
    });
    Object.keys(variants).forEach(function (k) {
      var forms = Object.keys(variants[k]);
      if (forms.length > 1) issues.deciderVariants.push(forms.join(' / '));
    });
  }

  var q = readTableV20_1_(TAB.SKILL_VALIDATION, 4);
  if (q.ok) {
    // v20.8 round 8b (G2): a name is closed only when EVERY master row with it is
    // inactive (closedTraineeNormsV20_8_); a re-enrolled trainee is not.
    var allClosed = closedTraineeNormsV20_8_(), closedNorms = Object.create(null);
    trainees.forEach(function (t) { if (allClosed[t.norm]) closedNorms[t.norm] = t.name; });
    q.rows.forEach(function (r, k) {
      var tn = normalizeNameV20_1_(r[q.col['TRAINEE']]);
      var st = String(r[q.col['RECORD STATUS']] || '').trim();
      if (closedNorms[tn] && st === 'OPEN') {
        issues.closedWithOpenWork.push(closedNorms[tn] + ': open queue row ' + (q.firstDataRow + k));
      }
    });
  }
  return issues;
}

/* ---------------------------------------------------------------- *
 *  Identity migration preview (READ-ONLY)
 * ---------------------------------------------------------------- */

/** Builds the proposed person registry without writing anything.
 *  Every proposed row, ambiguity, duplicate, and orphan is listed.
 *  Ambiguous people are marked NEEDS HUMAN REVIEW and are excluded from
 *  any later apply step until resolved. */
function previewIdentityMigrationV20_1() {
  var deny8 = editorOnlyV20_8_('previewIdentityMigrationV20_1'); if (deny8) return deny8;
  var trainees = masterTraineeRowsV20_1_();
  var ftos = rosterFtoRecordsV20_1_();
  var issues = identityIssuesV20_1_();
  var proposed = [];
  var flagged = [];

  var empSeen = Object.create(null);                 // Phase 3b T-N5
  trainees.forEach(function (r) {
    var dupEmp = r.employeeId && empSeen[r.employeeId];
    empSeen[r.employeeId] = true;
    var problems = [];
    if (!r.employeeId) problems.push('missing employee ID');
    if (dupEmp) problems.push('duplicate employee ID ' + r.employeeId);
    if (r.rawName !== r.name) problems.push('whitespace repaired in display name');
    var entry = {
      personId: 'P-TRN-' + (r.employeeId ? r.employeeId.replace(/\s+/g, '') : 'ROW' + r.row),
      type: 'TRAINEE', name: r.name, norm: r.norm,
      employeeId: r.employeeId, email: r.email, certLevel: r.level,
      active: !r.closed, source: 'master row ' + r.row, problems: problems
    };
    if (dupEmp || !r.employeeId) { flagged.push(entry); } else { proposed.push(entry); }
  });

  ftos.forEach(function (f) {
    var problems = [];
    if (!f.email) problems.push('no verified email on roster (EMAIL column) — cannot be authorized until added');
    proposed.push({
      personId: 'P-FTO-' + f.norm.replace(/[^a-z0-9]+/g, '').slice(0, 16).toUpperCase(),
      type: 'FTO', name: f.name, norm: f.norm, employeeId: f.employeeId,
      email: f.email, certLevel: f.certLevel, active: f.active,
      source: 'roster row ' + f.row, problems: problems
    });
  });

  var L = [];
  L.push('IDENTITY MIGRATION PREVIEW — READ ONLY. Nothing was written.');
  L.push('');
  L.push('Proposed registry rows : ' + proposed.length);
  L.push('Held for human review  : ' + flagged.length);
  L.push('');
  L.push('HELD ROWS (excluded from any apply until a human resolves them):');
  if (!flagged.length) L.push('   none');
  flagged.forEach(function (p) {
    L.push('   ' + p.name + ' [' + (p.employeeId || 'NO ID') + '] : ' + p.problems.join('; '));
  });
  L.push('');
  L.push('DUPLICATE EMPLOYEE IDS : ' + issues.duplicateEmployeeIds.length);
  issues.duplicateEmployeeIds.forEach(function (x) { L.push('   ' + x); });
  L.push('NEAR-DUPLICATE NAMES (never auto-merged) : ' + issues.nearDuplicates.length);
  issues.nearDuplicates.forEach(function (x) { L.push('   ' + x); });
  L.push('WHITESPACE-DAMAGED NAMES : ' + issues.whitespaceNames.length);
  issues.whitespaceNames.forEach(function (x) { L.push('   ' + x); });
  L.push('ARCHIVE / MASTER CONFLICTS : ' + issues.archiveConflicts.length);
  issues.archiveConflicts.forEach(function (x) { L.push('   ' + x); });
  L.push('DECIDED-BY SPELLING VARIANTS : ' + issues.deciderVariants.length);
  issues.deciderVariants.forEach(function (x) { L.push('   ' + x); });
  L.push('FTOs WITHOUT VERIFIED EMAIL : ' +
    proposed.filter(function (p) { return p.type === 'FTO' && p.problems.length; }).length);
  L.push('');
  L.push('Historical records are NOT rewritten by this migration. New writes');
  L.push('carry person IDs; old rows keep their original text and are joined');
  L.push('through the registry at read time.');

  var msg = L.join('\n');
  Logger.log(msg);
  return { text: msg, proposed: proposed, flagged: flagged, issues: issues };
}

/* ---- ported from zz (effective winner) ---- */
/** Who is using the sheet, as a name rather than an address. */
function currentDeciderV19_() {
  var email = '';
  try { email = String(Session.getActiveUser().getEmail() || '').toLowerCase(); } catch (e) {}
  if (!email) {
    try { email = String(Session.getEffectiveUser().getEmail() || '').toLowerCase(); } catch (e) {}
  }
  var map = {
    'kstuckey@sumtercountysc.gov':  'K. Stuckey',
    'craighunt913@gmail.com':       'C. Hunt',
    'leeturnermd@gmail.com':        'Dr. J. Turner',
    'kehall@sumtercountysc.gov':    'Chief K. Hall',
    'jparnell@sumtercountysc.gov':  'A/C J. Parnell'
  };
  if (map[email]) return map[email];
  if (!email) return 'unidentified user';
  return email;
}

/* ---- ported from master (effective winner) ---- */
function masterTraineeMapV19_() {
  var map = Object.create(null);   // Phase 3b T-N5: a trainee named '__proto__' is a row, not the map's prototype
  var sh = ss().getSheetByName(TAB.MASTER);
  if (!sh) return map;
  // v20.8 (A-R09): every master row, names cleaned (inner spaces collapsed).
  var n = Math.max(sh.getLastRow() - 4, 0);
  if (!n) return map;
  sh.getRange(5, 1, n, 10).getValues().forEach(function (r) {
    var name = cleanNameV20_1_(r[0]);
    if (!name || name.indexOf('EXAMPLE') === 0) return;
    map[name] = {
      level: String(r[2] || '').trim(),
      phase: String(r[6] || '').trim(),
      status: String(r[7] || '').trim(),
      // v20.8 (A-R09): the cell exactly as written. The skill matrix writes
      // this into its column A because the engine's COUNTIFS compares that
      // column with its own column A, which is the raw master name.
      raw: String(r[0])
    };
  });
  return map;
}

/* ---- ported from zz (effective winner) ---- */
/** The 01 TRAINEE MASTER row for a trainee name, or null when no row has it.
 *
 *  v20.8 (rule K1, round 8; release-key-vectors.json R8). A name can be on the
 *  master more than once: a trainee who was cleared or closed and came back
 *  for another level keeps the old row. Every row whose TRAINEE normalises to
 *  the name is a candidate. One candidate is the record. With more than one,
 *  a candidate is active by the tracker's one definition of an active trainee
 *  (round 8b): its PROGRAM STATUS (column H), as the cell reads, does not match
 *  INACTIVE_STATUS_RE_V20_8 - the test masterTraineeRowsV20_1_ `closed` applies
 *  for every status consumer, and the portal's traineeRowsV1_ `closed` too - and
 *  exactly one active candidate is the record. ('Inactive' is active under
 *  it.) It used to be the FIRST row of the name, so an old cleared EMT row
 *  above the current Paramedic row made the Paramedic's Phase 4 release a
 *  one-key release (Phase 3 D5).
 *
 *  Added fields: candidates (how many rows have the name), rows (their sheet
 *  rows), ambiguous (more than one candidate and not exactly one active: the
 *  first row is returned, as before, and the release rule treats the trainee
 *  as unresolved) and levelInDoubt (the candidates' LEVELs differ). For a name
 *  on one row nothing changes. Callers (each wants the current trainee):
 *  decisionAlerts_ (phase stamp, release), traineeViewHeader, roster-sync gaps,
 *  needsDualSignoffV19_, releaseKeysV20_8_, the handover card, snapshotFacts
 *  and shiftProgressV19_. v20.8 (round 5 TR31): activeCandidates, how many of
 *  the candidate rows are active, for reconciliationPlanV20_8_ section 5. */
function traineeRecordV19_(name) {
  var sh = ss().getSheetByName(TAB.MASTER);
  if (!sh) return null;
  // v20.8: every master row (it used to stop at row 44), and the name compared
  // the way every other join compares it — trimmed, inner spaces collapsed,
  // case-folded — so a double space in a cell is not a different person.
  var n = Math.max(sh.getLastRow() - 4, 0);
  if (!n) return null;
  var rows = sh.getRange(5, 1, n, 10).getValues();
  var want = normalizeNameV20_1_(name);
  if (!want) return null;
  var cands = [];
  for (var i = 0; i < rows.length; i++) {
    if (normalizeNameV20_1_(rows[i][0]) === want) cands.push(i);
  }
  if (!cands.length) return null;
  var pick = cands[0], ambiguous = false, levelInDoubt = false;
  var active = cands.filter(function (k) {
    return !INACTIVE_STATUS_RE_V20_8.test(String(rows[k][7] || ''));     // as masterTraineeRowsV20_1_ reads it
  });
  if (cands.length > 1) {
    if (active.length === 1) pick = active[0];
    else ambiguous = true;
    var lvl0 = normalizeNameV20_1_(rows[cands[0]][2]);
    levelInDoubt = cands.some(function (k) { return normalizeNameV20_1_(rows[k][2]) !== lvl0; });
  }
  var r = rows[pick];
  return {
    row: pick + 5,
    name: String(r[0]).trim(),
    level: String(r[2] || '').trim(),
    entry: String(r[3] || '').trim(),
    fto: String(r[4] || '').trim(),
    phase: String(r[6] || '').trim(),
    status: String(r[7] || '').trim(),
    email: String(r[8] || '').trim(),
    // v20.8 (rule B' R2, R6): column J, PHASE START DATE; null when blank or
    // unreadable. Read strictly: its only reader is the release rule.
    phaseStart: readableDateV20_8_(r[9]),
    candidates: cands.length,
    // v20.8 (round 5 TR31): how many of the candidate rows are active now.
    activeCandidates: active.length,
    rows: cands.map(function (k) { return k + 5; }),
    ambiguous: ambiguous,
    levelInDoubt: levelInDoubt
  };
}

/* ---- ported from zz (effective winner) ---- */
/** Maps a grid column back to the single-letter stage the system stores. */
function stageLetterV19_(columnLabel) {
  var map = {
    'Observed': 'O',
    'Assisted': 'A',
    'Performed with coaching': 'P',
    'Performed independently': 'I'
  };
  return map[String(columnLabel).trim()] || '';
}

/* ---- ported from zz (effective winner) ---- */
/** Prompting, derived from the stage rather than asked. */
function promptingForStageV19_(letter) {
  if (letter === 'I') return 'None';
  if (letter === 'P') return 'Moderate coaching';
  if (letter === 'A') return 'Full takeover';
  return 'Minimal verbal cue';
}

function stageRankV19_(stage) {
  return { '': 0, O: 1, A: 2, P: 3, I: 4 }[String(stage || '').toUpperCase()] || 0;
}
