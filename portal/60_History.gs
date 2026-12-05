/**
 * Everything that was ever submitted, arranged newest first.
 *
 * The raw tabs are the archive and they stay exactly as they are. Nothing in
 * this file deletes a row, moves a row, overwrites a row, or decides that an
 * old submission no longer matters. It reads, groups, and orders.
 *
 * What it produces for one person:
 *
 *   CURRENT   the most recent submission of each kind, in full
 *   EARLIER   every submission before it, also in full, in order
 *
 * A submission is never summarised or trimmed on the way through. Every named
 * column that had a value in it comes out the other side with its own label,
 * because the whole point is that nothing gathered so far is lost.
 *
 * Two rows of the same kind on the same day are flagged as a possible
 * duplicate. Flagged, not removed. Which one is right is a judgement about a
 * personnel record and this code does not make it.
 */

/** The raw tabs a person's record is assembled from.
 *
 *  Columns are found by header, with a positional fallback for the tabs whose
 *  headers a form rewrote. `who` and `when` are structural; everything else
 *  is carried through as-is, so a column added to a form tomorrow appears in
 *  the record without this file changing. */
var PORTAL_SOURCES = [
  // One evaluation per shift is the model, so two for one shift is worth
  // raising even when they differ - the second is usually a correction and
  // somebody has to say which stands.
  { key: 'EVAL', tab: PORTAL.TAB.EVAL, title: 'Shift evaluation', oncePerDay: true,
    who:  { re: /^trainee/i,                    at: 2 },
    when: { re: /shift date|^timestamp|^date/i, at: 0 },
    by:   { re: /^(fto|evaluator|training officer)/i, at: 1 } },

  { key: 'REFLECT', tab: PORTAL.TAB.REFLECT, title: 'Self-reflection', oncePerDay: true,
    who:  { re: /^trainee|^your name|^name/i,   at: 1 },
    when: { re: /^timestamp|^date/i,            at: 0 },
    by:   null },

  // The positional fallback for `who` used to be column 3. On the live tab
  // column 3 is Role, not the trainee - the header is at column 4. Falling
  // back to a fixed position on a form-response tab is how a record ends up
  // attributed to "FTO" instead of to a person, so this one resolves by
  // header or not at all. `Reporter` is the live header and matched none of
  // the old patterns; it does now.
  { key: 'URGENT', tab: PORTAL.TAB.URGENT, title: 'Urgent concern',
    who:  { re: /^trainee/i,                          at: -1 },
    when: { re: /^timestamp|^date$|^date /i,          at: 0 },
    by:   { re: /^reporter|^your name|reported by/i,  at: 2 },
    restricted: true },

  { key: 'EVIDENCE', tab: PORTAL.TAB.EVIDENCE, title: 'Skill logged',
    who:  { re: /^trainee/i,                    at: -1 },
    when: { re: /event date|^timestamp|^date/i, at: -1 },
    by:   { re: /^(fto|logged by)/i,            at: -1 },
    groupBy: { re: /^skill$|^skill name/i,      at: -1 } },

  { key: 'SIGNOFF', tab: PORTAL.TAB.SIGNOFF, title: 'Sign-off',
    who:  { re: /^trainee/i,                    at: -1 },
    when: { re: /^(sign-?off )?date|^timestamp/i, at: -1 },
    by:   { re: /signed off by|approved by|decided by/i, at: -1 },
    groupBy: { re: /^skill$|^skill name/i,      at: -1 } },

  { key: 'COACHING', tab: PORTAL.TAB.COACHING, title: 'Coaching note',
    who:  { re: /^trainee/i,                    at: 1 },
    when: { re: /^date|^timestamp/i,            at: 0 },
    by:   { re: /^from/i,                       at: 2 } }
];

/** Column index by header pattern, falling back to a fixed position.
 *  Returns -1 when neither finds one, and callers treat that as "no column"
 *  rather than guessing at column A. */
function colIndexV1_(t, spec) {
  if (!spec) return -1;
  for (var i = 0; i < t.headers.length; i++) {
    if (t.headers[i] && spec.re.test(t.headers[i])) return i;
  }
  return spec.at >= 0 ? spec.at : -1;
}

var PORTAL_ACRONYMS = ['FTO','EMT','AEMT','EMS','ALS','BLS','ID','PCR','IV','IO',
                       'CPR','ECG','EKG','QA','QI','MD','NREMT'];

/** 'WHAT WENT WELL' reads as shouting in a record someone has to sit and
 *  read for twenty minutes. Sentence case, and acronyms keep their case. */
function labelForV1_(header) {
  return String(header || '').split(/\s+/).map(function (w, i) {
    var bare = w.replace(/[^A-Za-z]/g, '');
    if (bare && PORTAL_ACRONYMS.indexOf(bare.toUpperCase()) >= 0) return w.toUpperCase();
    var lower = w.toLowerCase();
    return i === 0 ? lower.charAt(0).toUpperCase() + lower.slice(1) : lower;
  }).join(' ');
}

/** A cell as a person would read it. Dates become dates; nothing is cut. */
function displayValueV1_(v) {
  if (v instanceof Date && !isNaN(v.getTime())) return v.toDateString();
  if (typeof v === 'number') return String(v);
  return String(v).replace(/\s+$/, '');
}

function dayKeyV1_(d) {
  return (d instanceof Date && !isNaN(d.getTime()))
    ? d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate() : '';
}

/** Phase 3c P5 (acceptance check 12, and check 1: never a silent nothing).
 *  Why a source's rows could not be read for anybody, or '' when they could:
 *  its tab is not in this spreadsheet, or it has no column naming the trainee
 *  (URGENT, EVIDENCE and SIGNOFF have no positional fallback). submissionsFromV1_
 *  gives [] in both cases, which a record or a report must not present as
 *  "none on file". The read is the cached one submissionsFromV1_ makes. */
function sourceUnreadV1_(source) {
  var t = readTabAllV1_(source.tab);
  // PORTAL COACHING is the portal's own tab, made by goLive: in PRODUCTION
  // (read only, before goLive) its absence is not a fault (coachingUnreadV1_).
  if (!t.ok && source.tab === PORTAL.TAB.COACHING && safeModeV1_() === PORTAL.MODE_PRODUCTION) return '';
  if (!t.ok) return source.tab + ' could not be read';
  if (colIndexV1_(t, source.who) < 0) {
    return source.tab + ' has no column naming the trainee, so no row on it could be matched to this trainee';
  }
  return '';
}

/** The sources in `only` (every source when not given) that could not be
 *  read, as { key, title, tab, why }. */
function unreadSourcesV1_(only) {
  var out = [];
  PORTAL_SOURCES.forEach(function (src) {
    if (only && only.indexOf(src.key) < 0) return;
    var why = sourceUnreadV1_(src);
    if (why) out.push({ key: src.key, title: src.title, tab: src.tab, why: why });
  });
  return out;
}

/** One 'Not in this report:' / 'Not in this record:' line, in the words the
 *  skills matrix's line uses (U1-a). */
function unreadSourceLineV1_(u) {
  return u.title + ': ' + u.why + '. Nothing from it is listed here; this is not a finding that there is none.';
}

/** Every submission in one tab belonging to one person, newest first.
 *  Undated rows sort last rather than being dropped. */
function submissionsFromV1_(source, norm) {
  if (!norm) return [];                      // no name is nobody's: not the rows with a blank Trainee
  var t = readTabAllV1_(source.tab);
  if (!t.ok) return [];

  var whoIdx  = colIndexV1_(t, source.who);
  if (whoIdx < 0) return [];
  var whenIdx = colIndexV1_(t, source.when);
  var byIdx   = colIndexV1_(t, source.by);
  var grpIdx  = colIndexV1_(t, source.groupBy);
  // Phase 3b I3: a 19 SKILL EVIDENCE LOG row belongs to the person the tracker
  // counts it for (computeSkillMatrixV20_8_): the 90 PERSON REGISTRY TRAINEE
  // whose PERSON ID it carries (TYPE exactly 'TRAINEE', with a name, active or
  // not), else the name in its TRAINEE cell.
  var pidIdx = -1, byPid = null;
  if (source.key === 'EVIDENCE') {
    t.headers.forEach(function (h, ci) { if (pidIdx < 0 && /^person\s+id$/i.test(String(h || '').trim())) pidIdx = ci; });
    if (pidIdx >= 0) byPid = evidenceTraineeByPersonIdV1_();
  }

  var out = [];
  t.rows.forEach(function (r, i) {
    var owner = normNameV1_(r[whoIdx]);
    if (byPid) {
      var pid = String(r[pidIdx] == null ? '' : r[pidIdx]).trim();
      if (pid && byPid[pid]) owner = byPid[pid];
    }
    if (owner !== norm) return;
    var fields = [];
    t.headers.forEach(function (h, ci) {
      if (!h) return;
      if (ci === whoIdx || ci === whenIdx || ci === byIdx) return;
      var v = r[ci];
      if (v === '' || v === null || v === undefined) return;
      fields.push({ label: labelForV1_(h), value: displayValueV1_(v) });
    });
    out.push({
      key: source.key,
      source: source.title,
      tab: source.tab,
      row: realRowV1_(t, i),
      book: rowSourceV1_(t, i),
      when: whenIdx >= 0 ? asDateV1_(r[whenIdx]) : null,
      by: byIdx >= 0 ? String(r[byIdx] || '').trim() : '',
      group: grpIdx >= 0 ? String(r[grpIdx] || '').trim() : '',
      fields: fields
    });
  });

  out.sort(function (a, b) {
    if (a.when && b.when) return b.when - a.when;
    if (a.when) return -1;
    if (b.when) return 1;
    return b.row - a.row;
  });
  return out;
}

/** What makes two rows the SAME submission rather than two of them.
 *
 *  This used to be "same person, same day", and it was wrong enough to matter:
 *  it called 119 things duplicates on a real tracker. An FTO logging three
 *  reps of a skill across one shift produces three rows on one day, and that
 *  is the system working. A number that large is not a warning, it is noise,
 *  and noise is how a real duplicate gets ignored.
 *
 *  So: if the rows carry the id of the form response they came from, they are
 *  the same submission only when that id matches. Two different submissions
 *  are two different events however alike they look.
 *
 *  Phase 3b I7: one response id is not one row. The tracker writes a combined
 *  skills log (40_skills.gs writeSkillEventsBatchV20_1_) as one 19 row per
 *  skill tapped, per grid, times the reps typed, in one batch: each row has
 *  its own EVENT ID and TIMESTAMP and the same SOURCE RESPONSE ID. So the key
 *  is the response id AND the skill, and markCurrentV1_ raises a group only
 *  when its rows came from more than one write (responseWritesV1_).
 *
 *  Only where there is no id to go on does it fall back to content: same
 *  author, same day, every field identical. */
function dupKeyV1_(s, oncePerDay, byName) {
  // Some things happen once. An evaluation covers a shift, so two of them for
  // one shift is a correction and worth raising whatever they say. Skill
  // evidence is the opposite: three reps across one shift is three events.
  if (oncePerDay) {
    var day = dayKeyV1_(s.when);
    // Undated once-a-day rows must not all collapse onto DAY:| and flag each other.
    if (!day) return 'DAY:UNDATED:' + String(s.row);
    return 'DAY:' + (s.group || '') + '|' + day;
  }
  var id = responseIdOfV1_(s);
  if (id) return 'ID:' + id + '|' + (byName ? responseSkillNameOfV1_(s) : responseItemOfV1_(s));

  var parts = (s.fields || []).map(function (f) {
    return String(f.label).toLowerCase() + '=' +
           String(f.value == null ? '' : f.value).trim().toLowerCase();
  });
  parts.sort();
  return 'C:' + String(s.by || '').toLowerCase() + '|' + dayKeyV1_(s.when) + '|' + parts.join('|');
}

/** The value of the first field whose label matches, trimmed ('' if none). */
function fieldValueOfV1_(s, re) {
  var out = '';
  (s.fields || []).forEach(function (f) {
    if (!out && re.test(String(f.label))) out = String(f.value == null ? '' : f.value).trim();
  });
  return out;
}
/** The id of the form response a row was written from ('' if it has none). */
function responseIdOfV1_(s) {
  return fieldValueOfV1_(s, /^(source\s+)?response\s+id$/i);
}
/** Which item of a response a row is: its SKILL ID, else its skill (the
 *  group), lower case. Two rows of one response with different items are two
 *  parts of it, not two copies (I7). */
function responseItemOfV1_(s) {
  var id = fieldValueOfV1_(s, /^skill\s+id$/i);
  return skillItemKeyV1_(id || s.group || '');
}
/** A SKILL ID (or skill) as the duplicate rule compares it: any run of
 *  whitespace, a no-break space included, as one space, trimmed, lower case.
 *  JI11 (review JI8-SKILLID-NORM): evidenceMergeIndexV1_ keys a SKILL ID with
 *  this too, so 'SK 1' and 'SK  1' are one item there as they are here. */
function skillItemKeyV1_(v) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().toLowerCase();
}
/** The skill a row records, by name (normNameV1_), for a response whose rows
 *  of that skill do not all carry a SKILL ID (PR6, review RV3BI-L2): keyed by
 *  id on one side and by name on the other, one skill was two keys and a
 *  second write of it was never raised. */
function responseSkillNameOfV1_(s) {
  return normNameV1_(s.group || '');
}

/** Phase 3b I7: rows written in ONE batch are this close together. The
 *  tracker builds every row of a response in one pass with no I/O between
 *  rows; on the production export the largest gap between consecutive rows of
 *  one response is 13 ms (the largest whole-response spread 21 ms). */
var PORTAL_ONE_WRITE_GAP_MS_V1 = 1000;

/** How many separate writes a group of rows with one response id and one
 *  item came from. Reps of a skill on one response are one write: many rows,
 *  their own EVENT IDs, TIMESTAMPs milliseconds apart. A second write of the
 *  same response is seen as (a) a gap of more than a second between
 *  consecutive TIMESTAMPs, or (b) one EVENT ID on two rows (a row copied).
 *  Rows with no TIMESTAMP add no write of their own. */
function responseWritesV1_(rows) {
  // PR6 (review RV3BI-L2): time tells writes apart only when every row has a
  // TIMESTAMP. A group with an undated row cannot be told from reps of one
  // write, so it is raised, as it was before I7.
  var undated = rows.some(function (s) { return !(s.when instanceof Date && !isNaN(s.when.getTime())); });
  if (rows.length > 1 && undated) return 2;
  var seenId = Object.create(null), copied = false;
  rows.forEach(function (s) {
    var e = fieldValueOfV1_(s, /^event\s+id$/i);
    if (!e) return;
    if (seenId[e]) copied = true;
    seenId[e] = true;
  });
  var times = rows.map(function (s) {
    return (s.when instanceof Date && !isNaN(s.when.getTime())) ? s.when.getTime() : null;
  }).filter(function (t) { return t !== null; }).sort(function (a, b) { return a - b; });
  var writes = times.length ? 1 : 0;
  for (var i = 1; i < times.length; i++) {
    if (times[i] - times[i - 1] > PORTAL_ONE_WRITE_GAP_MS_V1) writes++;
  }
  if (!writes && rows.length) writes = 1;
  return copied ? Math.max(writes, 2) : writes;
}

/** Marks the newest of each group as current, everything else as earlier, and
 *  true duplicates as duplicates. Nothing is removed. */
function markCurrentV1_(list, grouped, oncePerDay) {
  var seen = Object.create(null), byKey = Object.create(null);
  // PR6 (review RV3BI-L2): the skills (by name) of each response that have a
  // row with no SKILL ID; every row of such a skill in that response is keyed
  // by the skill's name, so one skill is one key.
  var blankId = Object.create(null);   // no prototype (P11)
  if (!oncePerDay) {
    list.forEach(function (s) {
      var rid = responseIdOfV1_(s);
      if (rid && !fieldValueOfV1_(s, /^skill\s+id$/i)) blankId[rid + '|' + responseSkillNameOfV1_(s)] = true;
    });
  }
  list.forEach(function (s) {
    var g = grouped ? (s.group || '(unnamed)') : '*';
    s.current = !seen[g];
    seen[g] = true;
    var rid0 = oncePerDay ? '' : responseIdOfV1_(s);
    var byName = !!(rid0 && blankId[rid0 + '|' + responseSkillNameOfV1_(s)]);
    s.dupKey = dupKeyV1_(s, oncePerDay, byName);
    // A settlement filed under the key this row had before (by SKILL ID) still counts.
    s.altDupKey = byName ? dupKeyV1_(s, oncePerDay, false) : '';
    // A settlement filed before I7 is keyed by the response id alone; it still
    // speaks for every row of that response (recordForV1_, duplicateSubmissionsV1_).
    var rid = oncePerDay ? '' : responseIdOfV1_(s);
    s.legacyDupKey = rid ? 'ID:' + rid : '';
    (byKey[s.dupKey] = byKey[s.dupKey] || []).push(s);
  });
  Object.keys(byKey).forEach(function (k) {
    var rows = byKey[k];
    var dup = rows.length > 1 && (k.indexOf('ID:') !== 0 || responseWritesV1_(rows) > 1);
    rows.forEach(function (s) { s.possibleDuplicate = dup; });
  });
  return list;
}

/** Whether a flagged row's pair has been settled: under its key, or (I7)
 *  under the response-id-only key a settlement before I7 was filed with. */
function settledForV1_(settled, name, tab, s) {
  if (settled[settlementIdV1_(name, tab, s.dupKey)]) return true;
  if (s.altDupKey && s.altDupKey !== s.dupKey && settled[settlementIdV1_(name, tab, s.altDupKey)]) return true;
  return !!(s.legacyDupKey && settled[settlementIdV1_(name, tab, s.legacyDupKey)]);
}

/** PR6 (review RV3BI-N1): the Settle key of a whole response written twice. */
function responseGroupKeyV1_(rid) { return 'RESP:' + rid; }

/** Why Settle raises a key, in the words the Division reads. */
function dupWhyV1_(key) {
  var k = String(key);
  if (k.indexOf('ID:') === 0 || k.indexOf('RESP:') === 0) return 'the SAME form response, written twice';
  if (k.indexOf('DAY:') === 0) return 'two of these for one day, and there should be one';
  return 'identical in every field, same author, same day';
}

function whenTextV1_(d) {
  return (d instanceof Date && !isNaN(d.getTime())) ? d.toDateString() : 'no date recorded';
}

/** One person's whole record: what is current, and everything before it.
 *  `only` restricts which sources are read, which is how the Medical Director
 *  gets urgent concerns and nothing else. */
function recordForV1_(name, only) {
  var norm = normNameV1_(name);
  var sections = [], timeline = [], total = 0, duplicates = 0;
  var settled = settledDuplicateKeysV1_();

  PORTAL_SOURCES.forEach(function (src) {
    if (only && only.indexOf(src.key) < 0) return;
    var list = markCurrentV1_(submissionsFromV1_(src, norm), !!src.groupBy, !!src.oncePerDay);
    if (!list.length) return;
    total += list.length;

    list.forEach(function (s) {
      if (!s.possibleDuplicate) return;
      if (settledForV1_(settled, name, src.tab, s)) {
        s.possibleDuplicate = false;
        s.settledDuplicate = true;
      }
    });

    var current = list.filter(function (s) { return s.current; });
    var earlier = list.filter(function (s) { return !s.current; });
    duplicates += list.filter(function (s) { return s.possibleDuplicate; }).length;

    sections.push({
      key: src.key,
      title: src.title,
      grouped: !!src.groupBy,
      count: list.length,
      newest: list[0].when ? whenTextV1_(list[0].when) : '',
      newestAgo: daysAgoTextV1_(list[0].when),
      current: current.map(shapeV1_),
      earlier: earlier.map(shapeV1_)
    });

    list.forEach(function (s) { timeline.push(shapeV1_(s)); });
  });

  timeline.sort(function (a, b) {
    if (a.at && b.at) return b.at - a.at;
    if (a.at) return -1;
    if (b.at) return 1;
    return 0;
  });
  timeline.forEach(function (s) { delete s.at; });

  return {
    name: String(name || ''),
    sections: sections,
    timeline: timeline,
    total: total,
    duplicates: duplicates,
    // Phase 3c P5: the categories in scope that could not be read at all, so
    // the record and the printed report say so instead of leaving them out.
    unread: unreadSourcesV1_(only)
  };
}

function shapeV1_(s) {
  return {
    key: s.key, source: s.source, tab: s.tab, row: s.row, book: s.book || '',
    when: whenTextV1_(s.when), ago: daysAgoTextV1_(s.when),
    at: s.when instanceof Date && !isNaN(s.when.getTime()) ? s.when.getTime() : 0,
    by: s.by, group: s.group,
    current: !!s.current, possibleDuplicate: !!s.possibleDuplicate,
    settledDuplicate: !!s.settledDuplicate,
    fields: s.fields
  };
}

/** How fresh is each kind of submission for one person. This is the
 *  at-a-glance form of the same question: what is the current state. */
function freshnessForV1_(name) {
  var norm = normNameV1_(name);
  return PORTAL_SOURCES.filter(function (s) { return !s.restricted; })
    .map(function (src) {
      // Phase 3c P2/P5: a source that could not be read is 'not read', never 'never'.
      var why = sourceUnreadV1_(src);
      if (why) return { key: src.key, title: src.title, count: null, ago: 'not read', when: '', unread: why };
      var list = submissionsFromV1_(src, norm);
      return { key: src.key, title: src.title, count: list.length,
               ago: list.length ? daysAgoTextV1_(list[0].when) : 'never',
               when: list.length ? whenTextV1_(list[0].when) : '' };
    });
}

/** Which sources a role may read of another person's record. Returning a
 *  list rather than a yes or no is what lets the Medical Director open a
 *  record at all without seeing routine training detail. */
function recordScopeV1_(viewer, name) {
  var norm = normNameV1_(name);
  var all = PORTAL_SOURCES.map(function (s) { return s.key; });
  if (!norm) return null;                    // no name: no record to open

  if (viewer.role === PORTAL.ROLE.DIVISION) return all;

  if (viewer.role === PORTAL.ROLE.TRAINEE) {
    return normNameV1_(viewer.traineeName) === norm ? all : null;
  }
  if (viewer.role === PORTAL.ROLE.FTO) {
    // Phase 3b I2: only through the row rule K1 picks. With one active row of
    // the name, a cleared or closed row naming this officer grants nothing;
    // with none, any row of the name (as before); with more than one, any
    // active row (and the record is then the K1 notice only, recordV1).
    var k = traineeK1V1_(name);
    var through = k.ambiguous ? k.active : (k.rec ? [k.rec] : k.rows);
    var mine = through.filter(function (t) { return sameNameV1_(t.fto, viewer.name); });
    return mine.length ? all : null;
  }
  if (viewer.role === PORTAL.ROLE.MEDICAL) {
    // Urgent concerns always. The shift evaluations too, but only for a
    // trainee with an item open on 12 DECISION QUEUE that is routed to the
    // Medical Director, who has to see the evaluation that raised it to
    // decide it, and nothing more of routine training detail than that.
    var scope = ['URGENT'];
    if (medicalOpenItemTraineesV1_()[norm]) scope.push('EVAL');
    return scope;
  }

  // A supervisor gets situational awareness on their shift, not a training
  // record. That was the rule before this file existed and it does not change
  // because a new screen made it convenient.
  return null;
}

/* ---------------- where two submissions compete ---------------- */

/** Every place two submissions of the same kind landed on the same day, for
 *  everyone still active. This is the list of decisions to make, not a list
 *  of rows to delete: both halves of every pair stay exactly where they are.
 *
 *  Read only in every mode. */
function duplicateSubmissionsV1_() {
  var settled = settledDuplicateKeysV1_();
  var out = [];
  // One name, one look: a name on two active rows (K1) is read once, not once
  // per row - its records cannot be told apart, so listing them twice adds nothing.
  var done = Object.create(null);
  traineesV1_().filter(function (t) { return !t.closed; }).forEach(function (t) {
    if (done[t.norm]) return;
    done[t.norm] = true;
    // PR6 (review RV3BI-N2): for a name on two active rows, the item carries
    // the K1 caution; the page shows it and offers no settle buttons.
    var caution = k1CautionV1_(traineeK1V1_(t.name));
    PORTAL_SOURCES.forEach(function (src) {
      var list = markCurrentV1_(submissionsFromV1_(src, t.norm), !!src.groupBy, !!src.oncePerDay);
      var byKey = Object.create(null);
      list.forEach(function (s) {
        if (!s.possibleDuplicate) return;
        if (settledForV1_(settled, t.name, src.tab, s)) return;
        var k = s.dupKey;
        (byKey[k] = byKey[k] || []).push(s);
      });
      // PR6 (review RV3BI-N1): a response written twice is ONE item listing
      // the skills it doubled ('RESP:<response id>'), settled once. The keys
      // stay one per skill: the settlement writes one PORTAL SETTLEMENTS row
      // per key, together under the lock, and the record's flags read them
      // as before. A response with one doubled skill keeps its own key.
      var groups = Object.create(null), order = [];   // no prototype (P11)
      Object.keys(byKey).forEach(function (k) {
        var rid = k.indexOf('ID:') === 0 ? responseIdOfV1_(byKey[k][0]) : '';
        var g = rid ? 'R|' + rid : 'K|' + k;
        if (!groups[g]) { groups[g] = { rid: rid, keys: [] }; order.push(g); }
        groups[g].keys.push(k);
      });
      order.forEach(function (g) {
        var keys = groups[g].keys, item;
        if (keys.length === 1) {
          var pair = byKey[keys[0]];
          item = {
            trainee: t.name, source: src.title, tab: src.tab, dupKey: keys[0],
            group: pair[0].group || '', when: whenTextV1_(pair[0].when),
            why: dupWhyV1_(keys[0]),
            count: pair.length, rows: pair.map(function (s) { return s.row; })
          };
        } else {
          var rows = [], skills = [];
          keys.forEach(function (k) {
            skills.push(byKey[k][0].group || '');
            byKey[k].forEach(function (s) { rows.push(s); });
          });
          var key = responseGroupKeyV1_(groups[g].rid);
          item = {
            trainee: t.name, source: src.title, tab: src.tab, dupKey: key,
            group: skills.join(', '), when: whenTextV1_(rows[0].when),
            why: dupWhyV1_(key),
            count: rows.length, rows: rows.map(function (s) { return s.row; }),
            keys: keys, skills: skills
          };
        }
        if (caution) { item.ambiguous = true; item.caution = caution; }
        out.push(item);
      });
    });
  });
  return out;
}

/** The same thing as a report you can read in the script editor, for when the
 *  question is "where do I need to make a call" rather than "show me Jamie". */
function duplicateSubmissionsReport() {
  requireOwnerRunV1_('duplicateSubmissionsReport');
  var dupes = duplicateSubmissionsV1_();
  if (!dupes.length) {
    return noteV1_('No two submissions of the same kind landed on the same day ' +
      'for anyone currently active. Nothing to decide.');
  }
  var lines = ['POSSIBLE DUPLICATE SUBMISSIONS  (read only, nothing was changed)', ''];
  dupes.forEach(function (d) {
    lines.push(d.trainee + '  —  ' + d.source + (d.group ? ' (' + d.group + ')' : ''));
    lines.push('  ' + d.when + '   ' + d.count + ' rows   ' +
      d.why);
    lines.push('  ' + d.tab + ' rows ' + d.rows.join(', '));
    lines.push('');
  });
  lines.push('An evaluation covers a shift, so two for one shift is raised whatever');
  lines.push('they say. Skill evidence is the opposite: three reps across one shift');
  lines.push('are three events, and only a response written twice is a duplicate.');
  lines.push('');
  lines.push('Both halves of every pair are still on file and both are shown in');
  lines.push('the portal. Which one stands is a decision about a personnel');
  lines.push('record, so nothing here makes it for you.');
  return noteV1_(lines.join('\n'));
}
