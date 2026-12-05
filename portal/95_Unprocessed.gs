/**
 * Things already in the tracker that nothing is reading.
 *
 * A Google Form linked to a spreadsheet drops every response into a tab of
 * its own - "Form Responses 1" and the like - with its header on row 1. That
 * happens whether or not anything is listening. So a form with no submit
 * trigger does not lose its answers: they arrive, they sit in that tab, and
 * nothing ever turns them into rows in the log that the rest of the system
 * reads.
 *
 * Both reports here are READ ONLY, in every mode, and neither writes to
 * anything. They find what is sitting unused and say what it is.
 *
 * Turning a response into a skill-evidence row is the tracker's own ingestion
 * job and this portal does not do it. Saying exactly what is waiting is
 * something it can do, and that is what this is for.
 */

/** Every tab in the target that looks like a Google Forms response sheet.
 *
 *  The signature: the header sits on ROW 1, its first column is Timestamp,
 *  as Google writes it, and there is an Email Address column. A tab this
 *  portal already knows by name is never one of these. A book that cannot be
 *  opened is an error, never "nothing waiting".
 *
 *  A-R13: a skills-shaped tab (skillsResponseTabV1_) does not need the Email
 *  Address column. The combined skills log does not collect addresses, and
 *  requiring it made its responses invisible to this scan. The relaxation is
 *  for skills tabs only: the hub forms (shift evaluation, self-reflection,
 *  urgent concern, decision record) do not collect addresses either, but
 *  their answers go to 02/03/04/16, never to the skill evidence log, so a
 *  response-id match could never mark them processed and every one of them
 *  would show as waiting on the Division desk.
 *
 *  Phase 3b I8 (tracker T-N2): the Training Decision Record's response tab is
 *  never one of these, recognised by header (decisionResponseTabV1_) the way
 *  the tracker recognises it. Its answers go to 16 DECISIONS RAW. When the
 *  form collects email addresses, Google adds "Email Address" at column B; the
 *  tab used to pass the Email Address test above, and every filing on it
 *  showed as a waiting response on the Division Inbox.
 *
 *  PR6 (review ID-2): only a tab the tracker itself would call the Decision
 *  Record is skipped (responseTabClassV1_, in the tracker's order). A skills
 *  tab that happens to ask "Filed by" is still a skills tab and is listed. */
function formResponseTabsV1_() {
  var out = [];
  var book = targetBookV1_();

  book.getSheets().forEach(function (sh) {
    var name = sh.getName();
    if (knownTabV1_(name)) return;
    if (sh.getLastRow() < 1) return;

    var lastCol = Math.max(sh.getLastColumn(), 1);
    var headers;
    try {
      headers = sh.getRange(1, 1, 1, lastCol).getValues()[0]
        .map(function (h) { return String(h == null ? '' : h).trim(); });
    } catch (e) { return; }

    if (!headers.length) return;
    if (bareV1_(headers[0]) !== 'TIMESTAMP') return;
    if (decisionResponseTabV1_({ name: name, headers: headers })) return;   // I8: with or without Email Address
    var hasEmail = headers.some(function (h) { return bareV1_(h) === 'EMAILADDRESS'; });
    if (!hasEmail && !skillsResponseTabV1_({ name: name, headers: headers })) return;

    var col = {};
    headers.forEach(function (h, i) { if (h) col[h.toUpperCase()] = i; });
    var rows = sh.getLastRow() > 1
      ? sh.getRange(2, 1, sh.getLastRow() - 1, lastCol).getValues() : [];
    rows = rows.filter(function (r) {
      return r.some(function (v) { return v !== '' && v !== null && v !== undefined; });
    });

    out.push({ name: name, headers: headers, col: col, rows: rows, sheet: sh });
  });
  return out;
}

/** The first header on a response tab matching any of these patterns. */
function responseColV1_(tab, patterns) {
  for (var i = 0; i < tab.headers.length; i++) {
    var h = tab.headers[i];
    if (!h) continue;
    for (var j = 0; j < patterns.length; j++) {
      if (patterns[j].test(h)) return i;
    }
  }
  return -1;
}

/** What has arrived and never been turned into anything. Read only. */
function unprocessedResponses() {
  requireOwnerRunV1_('unprocessedResponses');
  var report = waitingFormResponsesV1_();
  var lines = ['UNPROCESSED FORM RESPONSES  (read only, nothing was written)', '',
    'In : ' + safeTargetNameV1_(), ''];

  if (!report.tabs.length) {
    lines.push('No form-response tabs are in this spreadsheet.');
    lines.push('Every form either writes somewhere else or has no responses yet.');
    return noteV1_(lines.join('\n'));
  }

  report.tabs.forEach(function (t) {
    lines.push('=======================================================');
    lines.push(t.name + (t.kind === 'skills' ? '  (skills log)' :
      t.kind === 'handover' ? '  (Trainee Handover Card: not counted below)' : ''));
    lines.push('  ' + t.total + ' response' + (t.total === 1 ? '' : 's') +
               ', ' + t.questions + ' questions');
    lines.push('=======================================================');
    if (!t.total) { lines.push('  nothing in it'); lines.push(''); return; }
    (t.responses || []).forEach(function (r) {
      lines.push('  ' + waitingTagV1_(r) +
        (r.when || 'no date') + '   ' +
        (r.trainee || '(no trainee named)') +
        (r.by ? '   by ' + r.by : '') +
        (r.email ? '   ' + r.email : '') +
        (r.handover && !r.copyOf ? (r.logged ? '   (its HANDOVER CARD row is on 93 ACCESS LOG)'
                                             : '   (no HANDOVER CARD row on 93 ACCESS LOG near its time)') : '') +
        (r.copyOf ? '   (same response as ' + r.copyOf + '; counted once)' : ''));
    });
    lines.push('');
  });

  // Phase 3b PR2: these add up to the tags above, one response once.
  var c = report.counts;
  lines.push('=======================================================');
  lines.push(report.rows + ' row(s) on file: ' + report.total + ' response(s)' +
             (report.copies ? ', ' + report.copies + ' row(s) being a copy of a response on another tab' +
              ' (counted once)' : '') + '.');
  lines.push('  ' + c.inLog + ' in the log, ' + c.evidence + ' with evidence, ' + c.cleared +
             ' cleared from the desk.');
  lines.push('  ' + report.waiting + ' waiting: ' + c.nothing + ' with nothing matching them in ' +
             PORTAL.TAB.EVIDENCE + ', ' + c.dayHint + ' with only a day hint.');
  var hoLine = handoverLineV1_(report.handover);
  if (hoLine) lines.push('Not counted above: ' + hoLine);
  lines.push('');
  lines.push('These are NOT lost. They are in this spreadsheet, in the tabs above,');
  lines.push('exactly as they were submitted. What has not happened is the step');
  lines.push('that turns a response into a row in the evidence log, which is the');
  lines.push('tracker\'s own ingestion job and not something this portal does.');
  lines.push('');
  lines.push('"in the log" means the same source response id is on the evidence log.');
  lines.push('"evidence" (skills responses) is the tracker\'s own join (reconciliation');
  lines.push('preview item 7): a Skills Quick Log row for the same trainee and FTO,');
  lines.push('written from 2 minutes before to 60 minutes after the response, or on its');
  lines.push('shift day. One response is one submit time on any skills tab.');
  lines.push('"cleared" means the Training Division cleared it from the desk.');
  lines.push('"day hint" means the same trainee has evidence that day — a strong hint,');
  lines.push('not a proof that this specific response was ingested. It is still waiting.');
  lines.push('"WAITING" means none of these. Clear from Field Training Home, or Sync matrix');
  lines.push('from evidence when skills are logged but the matrix is stuck.');
  return noteV1_(lines.join('\n'));
}

/**
 * Structured waiting list for Field Training Division.
 * Read only. Same matching rules as unprocessedResponses().
 *
 * Phase 3b PR2. A skills response is matched to its evidence the way the
 * tracker matches it (skillsEvidenceJoinV1_), so this counts what the
 * tracker's reconciliation preview item 7 counts. It used to match only by a
 * response-ID column that no Form Responses tab has, so on the live book
 * every response was "waiting" (57 of 57), and a response copied onto two
 * tabs counted twice. Now one response is one submit time, counted once, and
 * every row says why it is or is not waiting:
 *   inLog     its response id is on 19 SKILL EVIDENCE LOG;
 *   evidence  (skills) the tracker's join finds its evidence;
 *   cleared   (deskCleared) the Division cleared it from the desk;
 *   dayHint   still waiting, but the trainee has evidence that day;
 *   waiting   none of those (true on the one row a response is counted on);
 *   copyOf    'tab row N' when this row is a copy of a response listed there.
 * total counts responses, rows counts rows; counts{} adds up to total.
 *
 * JI6 (review PR2-HANDOVER). A Trainee Handover Card tab
 * (handoverResponseTabV1_) is left out of all of those: its answers never go
 * to the evidence log (the card is e-mailed and its record is a HANDOVER
 * CARD row on 93 ACCESS LOG), so nothing above could ever mark one
 * processed. Its responses are listed on their tab (kind 'handover', never
 * waiting) and counted in handover{}: responses (one submit time once, on
 * any handover tab), rows, logged (paired with a 93 HANDOVER CARD row by the
 * tracker's rule, handoverPairsV1_), unlogged, accessLog (93 could be read),
 * tabs (those with rows).
 */
function waitingFormResponsesV1_() {
  var tabs = formResponseTabsV1_();
  var knownDate = Object.create(null), knownId = Object.create(null);   // no prototype (P11): a response id such as 'toString' is an ordinary key
  var ev = readTabV1_(PORTAL.TAB.EVIDENCE);
  if (ev.ok) {
    ev.rows.forEach(function (r) {
      var who = String(r[ev.col['TRAINEE']] || '').trim();
      var when = evidenceEventDateV1_(ev, r);
      if (normNameV1_(who) && when) knownDate[normNameV1_(who) + '|' + when.toDateString()] = true;
      var sid = '';
      if (ev.col['SOURCE RESPONSE ID'] !== undefined) {
        sid = String(r[ev.col['SOURCE RESPONSE ID']] || '').trim();
      }
      if (sid) knownId[sid] = true;
    });
  }
  var join = skillsEvidenceJoinV1_(tabs, ev, knownId);

  var outTabs = [], rowsTotal = 0;
  var counts = { inLog: 0, evidence: 0, cleared: 0, dayHint: 0, nothing: 0 };
  var waiting = 0, skillsWaiting = 0, responsesTotal = 0;
  var reviewed = reviewedFormKeysV1_();
  var handover = { responses: 0, rows: 0, logged: 0, unlogged: 0, accessLog: false, tabs: [] };
  var hoFirst = Object.create(null), hoCounted = [];   // no prototype (P11)
  tabs.forEach(function (t) {
    var iWho  = responseColV1_(t, [/^trainee/i]);
    var iFto  = responseColV1_(t, [/^(fto|your name)/i]);
    var iWhen = responseColV1_(t, [/shift date|^date/i]);
    var iMail = responseColV1_(t, [/^email address/i]);
    var iTs   = responseColV1_(t, [/^timestamp/i]);
    var responses = [];
    if (handoverResponseTabV1_(t)) {
      // JI6: listed, never counted as intake. One response is one submit time
      // (to the second) on any handover tab; a copy on a later tab says so.
      t.rows.forEach(function (r, i) {
        handover.rows++;
        var sheetRow = i + 2;
        var ts = (iTs >= 0 && r[iTs] !== '' && r[iTs] != null) ? asDateV1_(r[iTs]) : null;
        var key = ts ? 'T' + Math.floor(ts.getTime() / 1000) : 'R' + t.name + '|' + sheetRow;
        var first = hoFirst[key] || '';
        if (!first) hoFirst[key] = t.name + ' row ' + sheetRow;
        var x = {
          tab: t.name, row: sheetRow,
          trainee: iWho >= 0 ? String(r[iWho] || '').trim() : '',
          by: iFto >= 0 ? String(r[iFto] || '').trim() : '',
          email: iMail >= 0 ? String(r[iMail] || '').trim() : '',
          when: ts ? ts.toDateString() : '', stamp: ts ? ts.toDateString() : '',
          inLog: false, evidence: false, dayHint: false, deskCleared: false, waiting: false,
          copyOf: first, kind: 'handover', handover: true, logged: false, responseId: ''
        };
        responses.push(x);
        if (!first) { handover.responses++; hoCounted.push({ rec: x, at: ts ? ts.getTime() : null }); }
      });
      if (t.rows.length) handover.tabs.push(t.name);
      outTabs.push({ name: t.name, kind: 'handover', total: t.rows.length,
                     questions: t.headers.filter(String).length, waiting: 0, responses: responses });
      return;
    }
    var kind = skillsResponseTabV1_(t) ? 'skills' : 'other';
    t.rows.forEach(function (r, i) {
      rowsTotal++;
      var who = iWho >= 0 ? String(r[iWho] || '').trim() : '';
      var when = iWhen >= 0 ? asDateV1_(r[iWhen]) : null;
      if (!when && iTs >= 0) when = asDateV1_(r[iTs]);
      var by = iFto >= 0 ? String(r[iFto] || '').trim() : '';
      var email = iMail >= 0 ? String(r[iMail] || '').trim() : '';
      var sheetRow = i + 2; // header on row 1
      var responseId = formResponseIdGuessV1_(t, r);
      // One response: a skills row joins the others of its submit time; any
      // other row is a response of its own.
      var rec = join.byRow[t.name + '|' + sheetRow] || null;
      var rowsOf = rec ? rec.rows : [t.name + '|' + sheetRow];
      var counted = rowsOf[0] === t.name + '|' + sheetRow;
      // Response-id match is authoritative. Same-day trainee match is only a
      // hint — one skill logged that day must not hide every other form.
      var inLog = rec ? rec.how === 'id' : !!(responseId && knownId[responseId]);
      var evidence = !!(rec && rec.how === 'name');
      var deskCleared = rowsOf.some(function (k) { return !!reviewed[k]; });
      var dayHint = !inLog && !evidence && !deskCleared &&
        !!(who && when && knownDate[normNameV1_(who) + '|' + when.toDateString()]);
      var isWaiting = counted && !inLog && !evidence && !deskCleared;
      if (counted) {
        responsesTotal++;
        if (inLog) counts.inLog++;
        else if (evidence) counts.evidence++;
        else if (deskCleared) counts.cleared++;
        else if (dayHint) counts.dayHint++;
        else counts.nothing++;
      }
      if (isWaiting) {
        waiting++;
        if (kind === 'skills') skillsWaiting++;
      }
      responses.push({
        tab: t.name,
        row: sheetRow,
        trainee: who,
        by: by,
        email: email,
        when: when ? when.toDateString() : '',
        stamp: iTs >= 0 && asDateV1_(r[iTs]) ? asDateV1_(r[iTs]).toDateString() : '',
        inLog: inLog,
        evidence: evidence,
        dayHint: dayHint,
        deskCleared: deskCleared,
        waiting: isWaiting,
        copyOf: counted ? '' : rowsOf[0].replace('|', ' row '),
        kind: kind,
        responseId: responseId || (rec && rec.rid) || ''
      });
    });
    outTabs.push({
      name: t.name,
      kind: kind,
      total: t.rows.length,
      questions: t.headers.filter(String).length,
      waiting: responses.filter(function (x) { return x.waiting; }).length,
      responses: responses
    });
  });

  // JI6: each handover response with a HANDOVER CARD row on 93 ACCESS LOG,
  // paired as the tracker pairs them (B-16).
  if (hoCounted.length) {
    var acc = handoverAccessTimesV1_();
    handover.accessLog = acc.ok;
    var paired = handoverPairsV1_(hoCounted.map(function (h) { return h.at; }), acc.times);
    hoCounted.forEach(function (h, i) { if (paired[i]) { h.rec.logged = true; handover.logged++; } });
  }
  handover.unlogged = handover.responses - handover.logged;

  var waitingList = [];
  outTabs.forEach(function (t) {
    t.responses.forEach(function (r) {
      if (r.waiting) waitingList.push(r);
    });
  });
  // Newest first when we have a date string we can sort loosely
  waitingList.sort(function (a, b) {
    return String(b.when || b.stamp || '').localeCompare(String(a.when || a.stamp || ''));
  });

  return {
    tabs: outTabs,
    total: responsesTotal,
    rows: rowsTotal,
    copies: rowsTotal - responsesTotal,
    waiting: waiting,
    skillsWaiting: skillsWaiting,
    counts: counts,
    handover: handover,
    waitingList: waitingList.slice(0, 40)
  };
}

/** The tag unprocessedResponses() prints for one row of waitingFormResponsesV1_. */
function waitingTagV1_(r) {
  if (r.handover) return 'handover   ';
  return r.inLog ? 'in the log ' : r.evidence ? 'evidence   ' : r.deskCleared ? 'cleared    ' :
    r.dayHint ? 'day hint   ' : 'WAITING    ';
}

/** JI6 (review PR2-HANDOVER). The Trainee Handover Card's response tab, by
 *  header: a tab the tracker's router gives no class (responseTabClassV1_
 *  '') that asks 'Trainee you are covering' and 'Reason', compared trimmed,
 *  upper case, inner whitespace collapsed. Production's (Form Responses 31,
 *  and 21 with no rows) reads Timestamp, Email Address, Your name, Trainee
 *  you are covering, Reason. The tracker knows the form by its title
 *  (FORM_TITLES.HANDOVER); the card is e-mailed and its record is a
 *  HANDOVER CARD row on 93 ACCESS LOG, never the evidence log. */
var PORTAL_ACCESS_LOG_TAB_V1 = '93 ACCESS LOG';
var PORTAL_HANDOVER_KIND_V1 = 'HANDOVER CARD';
function handoverResponseTabV1_(tab) {
  var hs = (tab && tab.headers) || [];
  if (responseTabClassV1_(hs) !== '') return false;
  var up = hs.map(function (h) { return String(h == null ? '' : h).trim().replace(/\s+/g, ' ').toUpperCase(); });
  return up.indexOf('TRAINEE YOU ARE COVERING') >= 0 && up.indexOf('REASON') >= 0;
}

/** JI6. The TIMESTAMPs (ms) of the HANDOVER CARD rows on 93 ACCESS LOG, read
 *  as the tracker reads them (handoverAccessTimesV20_8_: header row 4, KIND
 *  trimmed). ok is false when the tab, or its TIMESTAMP or KIND column, is
 *  not there. */
function handoverAccessTimesV1_() {
  var t = readTabV1_(PORTAL_ACCESS_LOG_TAB_V1);
  if (!t.ok || t.col['TIMESTAMP'] === undefined || t.col['KIND'] === undefined) return { ok: false, times: [] };
  var out = [];
  t.rows.forEach(function (r) {
    if (String(r[t.col['KIND']] == null ? '' : r[t.col['KIND']]).trim() !== PORTAL_HANDOVER_KIND_V1) return;
    var v = r[t.col['TIMESTAMP']];
    var d = (v === '' || v == null) ? null : asDateV1_(v);
    if (d) out.push(d.getTime());
  });
  return { ok: true, times: out };
}

/** JI6. The tracker's pairing of handover responses with 93 ACCESS LOG
 *  HANDOVER CARD rows (handoverPairsV20_8_, B-16): a row is a candidate for
 *  a response when it was written from 1 minute before to 15 minutes after
 *  the response's Timestamp (the handler writes it in the same execution);
 *  the closest pairs are taken first, and each response and each row is used
 *  at most once, so one row never vouches for two responses. `stamps` are ms
 *  (null: no Timestamp, never paired). Returns { index: true }. */
function handoverPairsV1_(stamps, times) {
  var cands = [];
  (stamps || []).forEach(function (a, i) {
    if (typeof a !== 'number' || isNaN(a)) return;
    (times || []).forEach(function (x, j) {
      if (x >= a - 60000 && x <= a + 15 * 60000) cands.push({ i: i, j: j, d: Math.abs(x - a) });
    });
  });
  cands.sort(function (p, q) { return p.d - q.d || p.i - q.i || p.j - q.j; });
  var usedR = Object.create(null), usedT = Object.create(null), matched = Object.create(null);
  cands.forEach(function (c) {
    if (usedR[c.i] || usedT[c.j]) return;
    usedR[c.i] = true; usedT[c.j] = true; matched[c.i] = true;
  });
  return matched;
}

/** JI6. The informational line for handover{} of waitingFormResponsesV1_
 *  ('' when there is no handover response). Counts and tab names only. */
function handoverLineV1_(h) {
  if (!h || !h.responses) return '';
  var n = h.responses;
  return n + ' Trainee Handover Card response' + (n === 1 ? '' : 's') + ' on ' + h.tabs.join(', ') +
    '. The card is e-mailed and its record is a ' + PORTAL_HANDOVER_KIND_V1 + ' row on ' +
    PORTAL_ACCESS_LOG_TAB_V1 + ', not the evidence log, so ' + (n === 1 ? 'it is' : 'they are') +
    ' not waiting. ' + (h.accessLog
      ? h.logged + ' of ' + n + ' found there (written from 1 minute before to 15 minutes after the response, ' +
        'as the tracker pairs them)' + (h.unlogged ? '; ' + h.unlogged + ' not: check ' + PORTAL_ACCESS_LOG_TAB_V1 +
        ', the card may not have been sent' : '') + '.'
      : PORTAL_ACCESS_LOG_TAB_V1 + ' cannot be read here, so none was looked up.');
}

/** Phase 3b PR2. The tracker's join of Skills Quick Log responses to their
 *  evidence (skillsEvidenceGapsV20_8_, behind reconciliation preview item 7),
 *  on the skills response tabs among `tabs`:
 *   - one response is one submit time (to the second) on any skills tab: a
 *     form moved to a new tab copies its old responses there, so the same
 *     response can sit on two tabs; its rows are taken together, in tab order;
 *   - its trainee, FTO and shift date are the first non-blank "Trainee",
 *     "FTO name" and "Shift date" column of any form version (Trainee 2 ...);
 *   - when the tab's form can be opened, its response id joins it to
 *     evidence by SOURCE RESPONSE ID, which is exact (how 'id'). A Response
 *     ID column on the tab, the old rule, still counts;
 *   - otherwise it has evidence when a 19 row from a Skills Quick Log form
 *     (the tab's own form when its title can be read) names the same trainee
 *     and FTO (normalised) and was written from 2 minutes before to 60
 *     minutes after the response, or holds the same shift day (how 'name').
 *  Returns { byRow: 'tab|row' -> { rows, how, rid } }. Reads; writes nothing. */
var PORTAL_SKILLS_FORM_TITLE_V1 = 'SCEMS Skills Quick Log';
function skillsEvidenceJoinV1_(tabs, ev, knownId) {
  var evRows = [];
  if (ev && ev.ok) {
    var at = function (r, h) { return ev.col[h] !== undefined ? r[ev.col[h]] : ''; };
    ev.rows.forEach(function (r) {
      var src = String(at(r, 'SOURCE FORM') || '').trim();
      if (src.indexOf(PORTAL_SKILLS_FORM_TITLE_V1) !== 0) return;
      var ts = asDateV1_(at(r, 'TIMESTAMP'));
      evRows.push({ who: normNameV1_(at(r, 'TRAINEE')), fto: normNameV1_(at(r, 'FTO')), src: src,
        ts: ts ? ts.getTime() : 0, day: shiftDayKeyV1_(at(r, 'SHIFT DATE')) });
    });
  }
  var byKey = Object.create(null), byRow = Object.create(null), order = [];   // no prototype (P11)
  var links = Object.create(null);
  tabs.forEach(function (t) {
    if (!skillsResponseTabV1_(t)) return;
    var cols = function (re) { var o = []; t.headers.forEach(function (h, i) { if (re.test(h)) o.push(i); }); return o; };
    var cT = cols(/^Trainee( \d+)?$/), cF = cols(/^FTO name( \d+)?$/), cS = cols(/^Shift date( \d+)?$/);
    var first = function (r, list) {
      for (var i = 0; i < list.length; i++) if (String(r[list[i]] == null ? '' : r[list[i]]).trim() !== '') return r[list[i]];
      return '';
    };
    var link = skillsTabFormLinkV1_(t, links);
    t.rows.forEach(function (r, i) {
      var when = asDateV1_(r[0]);
      if (!when) return;
      var key = String(Math.floor(when.getTime() / 1000));
      var rec = byKey[key];
      if (!rec) {
        rec = byKey[key] = { ms: when.getTime(), who: '', fto: '', day: '', titles: Object.create(null),
                             rid: '', rows: [], how: '' };
        order.push(key);
      }
      rec.rows.push(t.name + '|' + (i + 2));
      byRow[t.name + '|' + (i + 2)] = rec;
      if (!rec.rid && link.ridBySec[key]) rec.rid = link.ridBySec[key];
      if (!rec.rid) rec.rid = formResponseIdGuessV1_(t, r);
      if (!rec.who) rec.who = normNameV1_(first(r, cT));
      if (!rec.fto) rec.fto = normNameV1_(first(r, cF));
      if (!rec.day) rec.day = shiftDayKeyV1_(first(r, cS));
      if (link.title) rec.titles[link.title] = true;
    });
  });
  order.forEach(function (key) {
    var rec = byKey[key];
    if (rec.rid && knownId[rec.rid]) { rec.how = 'id'; return; }
    var titled = Object.keys(rec.titles).length > 0;
    var hit = evRows.some(function (e) {
      // a trainee or FTO name that cleans to '' matches nothing, not a blank name
      if (!rec.who || !rec.fto || e.who !== rec.who || e.fto !== rec.fto) return false;
      if (titled && !rec.titles[e.src]) return false;
      return (e.ts && e.ts >= rec.ms - 120000 && e.ts <= rec.ms + 3600000) || (rec.day && e.day === rec.day);
    });
    rec.how = hit ? 'name' : '';
  });
  return { byRow: byRow };
}

/** The form a skills response tab is linked to, as the tracker reads it
 *  (formForDestinationSheetV20_1_): its title and its responses' ids by
 *  submit second. Nothing when the link cannot be read; each form is opened
 *  once per call (memo by address). */
function skillsTabFormLinkV1_(t, memo) {
  var none = { title: '', ridBySec: Object.create(null) };
  var url = '';
  try { url = (t.sheet && t.sheet.getFormUrl) ? String(t.sheet.getFormUrl() || '') : ''; } catch (e) { url = ''; }
  if (!url) return none;
  if (memo[url]) return memo[url];
  var out = { title: '', ridBySec: Object.create(null) };   // no prototype (P11)
  try {
    var f = FormApp.openByUrl(url);
    out.title = String(f.getTitle() || '').trim();
    try {
      f.getResponses().forEach(function (fr) {
        out.ridBySec[String(Math.floor(fr.getTimestamp().getTime() / 1000))] = String(fr.getId());
      });
    } catch (eR) {}
  } catch (eF) { out = none; }
  memo[url] = out;
  return out;
}

/** The shift day a cell means, as the tracker keys it (shiftDayKeyV20_8_): a
 *  value at UTC midnight that is not local midnight was stored by the
 *  pre-v20.8 parse and is read on its UTC day. */
function shiftDayKeyV1_(v) {
  var d = asDateV1_(v);
  if (!d) return '';
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && (d.getHours() !== 0 || d.getMinutes() !== 0)) {
    d = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }
  return dayKeyV1_(d);
}

/** Keys Division has already reviewed so Waiting on you stops nagging. */
function reviewedFormKeysV1_() {
  var out = {};
  var t = readTabV1_('PORTAL FORM REVIEWS');
  if (!t.ok) return out;
  t.rows.forEach(function (r) {
    var tab = String(r[t.col['TAB']] || '').trim();
    var row = String(r[t.col['ROW']] || '').trim();
    if (!tab || !row) return;
    out[tab + '|' + row] = true;
  });
  return out;
}

function ensureFormReviewsLogV1_() {
  try {
    var book = targetBookV1_();
    if (book.getSheetByName('PORTAL FORM REVIEWS')) return true;
    var sh = book.insertSheet('PORTAL FORM REVIEWS');
    sh.getRange(1, 1).setValue(
      'Form responses Division reviewed from Field Training. Raw tabs stay.')
      .setFontWeight('bold');
    sh.getRange(PORTAL.HEADER_ROW, 1, 1, 7).setValues([[
      'WHEN', 'TAB', 'ROW', 'TRAINEE', 'BY', 'REASON', 'VERSION'
    ]]).setFontWeight('bold').setBackground('#12233b').setFontColor('#ffffff');
    sh.setFrozenRows(PORTAL.HEADER_ROW);
    forgetTabsV1_();
    return true;
  } catch (e) { return false; }
}

/**
 * Clear a waiting form response from the Division desk without ingesting it.
 * The Form Responses tab is untouched. Tracker ingest remains separate.
 */
function reviewFormResponseV1(tabName, sheetRow, reason) {
  // Phase 3b I4: under the portal lock, so the "already cleared?" check and
  // the append are one step (a second tab cannot write a second review row).
  return withPortalWriteLockV1_(function () {
    return reviewFormResponseUnlockedV1_(tabName, sheetRow, reason);
  });
}

function reviewFormResponseUnlockedV1_(tabName, sheetRow, reason) {
  requireWritableV1_('review a form response');
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may clear a waiting form response from the desk.');
  }
  var tab = String(tabName || '').trim();
  var row = String(sheetRow == null ? '' : sheetRow).trim();
  var why = String(reason || '').trim();
  if (!tab || !row || row === '0') throw new Error('Missing response identity.');
  if (reasonVisibleLengthV1_(why) < 8) {
    throw new Error('Type why you are clearing this from the desk. It goes on the record.');
  }
  if (reviewedFormKeysV1_()[tab + '|' + row]) {
    return { ok: true, message: 'Already cleared from the desk.' };
  }
  // Confirm the row still exists
  formResponseDetailV1_(tab, Number(row));

  if (!ensureFormReviewsLogV1_()) {
    throw new Error('Could not open or create PORTAL FORM REVIEWS. Nothing was written.');
  }
  var t = readTabV1_('PORTAL FORM REVIEWS');
  if (!t.ok) throw new Error('No form-reviews log.');
  var detail = formResponseDetailV1_(tab, Number(row));
  var line = t.headers.map(function (h) {
    var H = String(h || '').trim().toUpperCase();
    if (H === 'WHEN') return new Date();
    if (H === 'TAB') return tab;
    if (H === 'ROW') return row;
    if (H === 'TRAINEE') return detail.trainee || '';
    if (H === 'BY') return viewer.email;
    if (H === 'REASON') return clean_(why);
    if (H === 'VERSION') return PORTAL.VERSION;
    return '';
  });
  t.sheet.appendRow(line);
  forgetTabsV1_();
  auditRequiredV1_('FORM RESPONSE REVIEWED', viewer.email, tab + ' | row ' + row + ' | ' + why.slice(0, 100),
    'The review of ' + tab + ' row ' + row + ' was recorded.');
  return { ok: true, message: 'Cleared from Waiting on you. The form-response tab is unchanged.' };
}

/** Phase 3b I8. The Training Decision Record's response tab, by header, as
 *  the tracker reads it. Its live header is Timestamp, Filed by, Your role,
 *  Trainee, Item type, Decision, Rationale, Effective date; with email
 *  collection on, Email Address sits at B and Filed by at C.
 *  PR6 (review ID-2): it used to be any tab with a "Filed by" header,
 *  tested before anything else, so a skills tab carrying that question
 *  vanished from every waiting count. It is now the tracker's own answer. */
function decisionResponseTabV1_(tab) {
  return responseTabClassV1_(tab.headers) === 'decision';
}

/** PR6 (review ID-2). What the tracker calls a form-response tab, in the
 *  tracker's order (classifySheetEventV20_1_):
 *    'skill-combined'  skills-shaped (skillsResponseHeadersV20_8_): an
 *                      'Attestation' column and a skills question;
 *    'eval' / 'reflect' / 'urgent'  column B is 'FTO name' / 'Trainee' /
 *                      starts 'Have you called';
 *    'decision'        (tracker TR12) 'Filed by' at column B, or at C when B
 *                      is 'Email Address'; these two compared trimmed,
 *                      upper-cased, inner whitespace collapsed, as the
 *                      tracker's decision reader compares them;
 *    ''                anything else.
 *  The other headers are compared trimmed, as the tracker compares them.
 *  test/fixtures/response-tab-classes.json holds the header rows and classes
 *  both sides are tested against. */
var PORTAL_LAB_GRID_TITLE_V1 = 'Classroom or skills lab';   // tracker LAB_GRID_TITLE_V20
var PORTAL_REPS_SUFFIX_V1 = ' : repetitions';              // tracker REPS_SUFFIX_V20
function responseTabClassV1_(headers) {
  var hs = (headers || []).map(function (h) { return String(h == null ? '' : h).trim(); });
  var up = function (h) { return String(h == null ? '' : h).trim().replace(/\s+/g, ' ').toUpperCase(); };
  var h2 = hs[1] || '';
  if (skillsResponseHeadersV1_(hs)) return 'skill-combined';
  if (h2 === 'FTO name') return 'eval';
  if (h2 === 'Trainee') return 'reflect';
  if (h2.indexOf('Have you called') === 0) return 'urgent';
  if (up(hs[1]) === 'FILED BY' || (up(hs[1]) === 'EMAIL ADDRESS' && up(hs[2]) === 'FILED BY')) return 'decision';
  return '';
}

/** The tracker's skillsResponseHeadersV20_8_: every version of the Skills
 *  Quick Log ends with 'Attestation', and carries a skills question (the v19
 *  'Skill' column, a 'Category [Skill]' grid column, a '... : repetitions'
 *  answer or the unsafe-outcome question). */
function skillsResponseHeadersV1_(headers) {
  var hs = (headers || []).map(function (h) { return String(h == null ? '' : h).trim(); });
  if (hs.indexOf('Attestation') < 0) return false;
  return hs.some(function (h) {
    return h === 'Skill' || h === 'Any skill above unsuccessful or unsafe' ||
      h.indexOf(PORTAL_LAB_GRID_TITLE_V1 + ' [') === 0 ||
      (h.length > PORTAL_REPS_SUFFIX_V1.length && h.slice(-PORTAL_REPS_SUFFIX_V1.length) === PORTAL_REPS_SUFFIX_V1) ||
      /^[^\[\]]+ \[[^\[\]]+\]$/.test(h);
  });
}

/** Skills-grid response tabs tend to carry many skill/stage columns. A tab
 *  the tracker reads as a skills log (Attestation plus a skills question,
 *  PR6 / review ID-2) is one too, whatever else it asks. */
function skillsResponseTabV1_(tab) {
  if (skillsResponseHeadersV1_(tab.headers)) return true;
  var n = 0;
  (tab.headers || []).forEach(function (h) {
    if (/skill|stage|independent|assisted|successful|unsuccessful|rep\b|grid/i.test(h)) n++;
  });
  if (n >= 3) return true;
  if (/skill/i.test(tab.name || '')) return true;
  return false;
}

function formResponseIdGuessV1_(tab, row) {
  var i = responseColV1_(tab, [/response\s*id|source\s*response/i]);
  if (i < 0) return '';
  return String(row[i] || '').trim();
}

/**
 * One raw form response for Division to read in Field Training.
 * Read only. Does not ingest.
 */
function formResponseDetailV1(tabName, sheetRow) {
  var viewer = resolveViewerV1_(whoIsVisitingV1_());
  if (viewer.role !== PORTAL.ROLE.DIVISION) {
    throw new Error('Only the Training Division may open raw form responses here.');
  }
  return formResponseDetailV1_(tabName, sheetRow);
}

function formResponseDetailV1_(tabName, sheetRow) {
  var name = String(tabName || '').trim();
  var rowNum = Number(sheetRow);
  if (!name || !(rowNum >= 2)) throw new Error('Missing response identity. Reload and try again.');

  var hit = null;
  formResponseTabsV1_().forEach(function (t) {
    if (!hit && t.name === name) hit = t;
  });
  if (!hit) throw new Error('No form-response tab named "' + name + '".');

  var idx = rowNum - 2;
  if (idx < 0 || idx >= hit.rows.length) {
    throw new Error('That response is gone from the tab. Reload.');
  }
  var r = hit.rows[idx];
  var iWho  = responseColV1_(hit, [/^trainee/i]);
  var iFto  = responseColV1_(hit, [/^(fto|your name)/i]);
  var iWhen = responseColV1_(hit, [/shift date|^date/i]);
  var iMail = responseColV1_(hit, [/^email address/i]);
  var iTs   = responseColV1_(hit, [/^timestamp/i]);
  var fields = [];
  hit.headers.forEach(function (h, ci) {
    if (!h) return;
    if (ci === iWho || ci === iFto || ci === iWhen || ci === iMail || ci === iTs) return;
    var v = r[ci];
    if (v === '' || v === null || v === undefined) return;
    fields.push({ label: labelForV1_(h), value: displayValueV1_(v) });
  });

  var when = iWhen >= 0 ? asDateV1_(r[iWhen]) : null;
  if (!when && iTs >= 0) when = asDateV1_(r[iTs]);
  var trainee = iWho >= 0 ? String(r[iWho] || '').trim() : '';
  var responseId = formResponseIdGuessV1_(hit, r);
  var inLog = false;
  var dayHint = false;
  var ev = readTabV1_(PORTAL.TAB.EVIDENCE);
  if (ev.ok) {
    if (responseId && ev.col['SOURCE RESPONSE ID'] !== undefined) {
      inLog = ev.rows.some(function (er) {
        return String(er[ev.col['SOURCE RESPONSE ID']] || '').trim() === responseId;
      });
    }
    if (trainee && when) {
      var day = when.toDateString();
      dayHint = ev.rows.some(function (er) {
        var d = evidenceEventDateV1_(ev, er);
        return sameNameV1_(er[ev.col['TRAINEE']], trainee) &&
          d && d.toDateString() === day;
      });
    }
  }

  return {
    tab: name,
    row: rowNum,
    kind: skillsResponseTabV1_(hit) ? 'skills' : 'other',
    trainee: trainee,
    by: iFto >= 0 ? String(r[iFto] || '').trim() : '',
    email: iMail >= 0 ? String(r[iMail] || '').trim() : '',
    when: when ? when.toDateString() : '',
    stamp: iTs >= 0 && asDateV1_(r[iTs]) ? asDateV1_(r[iTs]).toDateString() : '',
    inLog: inLog,
    dayHint: dayHint,
    deskCleared: !!reviewedFormKeysV1_()[name + '|' + rowNum],
    fields: fields.slice(0, 40),
    note: 'Read only. Ingest into ' + PORTAL.TAB.EVIDENCE +
      ' still runs in the tracker (catchUpUnprocessed / form trigger). ' +
      'If skills are on the log but the matrix is stuck, use Sync matrix from evidence on Home.'
  };
}

var PORTAL_DIRECTORY_PROPERTY = 'PORTAL_DIRECTORY_EMAILS';

/** The directory, however it was pasted in.
 *
 *  A bare list of addresses is one line each. A staff list is a line with a
 *  name on it as well - "Robins, Ada, C, ada.robins248@example.org" or
 *  "Ada Robins <ada.robins248@example.org>" or a tab-separated row out of a
 *  report. Anything on the line that is not the address is taken as the name.
 *
 *  A name is worth far more than an address on its own: matching Ada Robins
 *  to that row is a fact, and matching ada.robins248@ to it by its shape is
 *  a guess that happens to be right. */
function directoryEntriesV1_() {
  var raw = String(PropertiesService.getScriptProperties()
    .getProperty(PORTAL_DIRECTORY_PROPERTY) || '');

  // Names first, by the same word walk the roster list uses - the property
  // editor is one line and eats the line breaks out of a pasted block.
  var seen = {}, out = [];
  nameEmailPairsV1_(raw).forEach(function (e) {
    if (seen[e.email]) return;
    seen[e.email] = true;
    out.push({ email: e.email, name: e.name });
  });

  // then any address that had no name in front of it
  var all = raw.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g) || [];
  all.forEach(function (a) {
    var email = a.toLowerCase().replace(/[.,;]+$/, '');
    if (seen[email]) return;
    seen[email] = true;
    out.push({ email: email, name: '' });
  });
  return out;
}

/** Just the addresses, for the shape matching. */
function directoryEmailsV1_() {
  return directoryEntriesV1_().map(function (e) { return e.email; });
}

/** Does a directory line name this person? Tries the name as written and
 *  reversed, because a staff list is usually surname first. */
function directoryNameMatchV1_(name, entryName) {
  var a = normNameV1_(name);
  var b = normNameV1_(entryName);
  if (!a || !b) return false;
  if (a === b) return true;
  var bp = b.split(' ');
  if (bp.length >= 2) {
    if (bp.slice(1).join(' ') + ' ' + bp[0] === a) return true;   // "Robins Ada"
    if (bp[bp.length - 1] + ' ' + bp.slice(0, -1).join(' ') === a) return true;
  }
  return false;
}

/** How much an address LOOKS like it belongs to a name, and why.
 *
 *  This is shape, not evidence. jhale@ looks like Juniper Hale and probably is,
 *  but it looks exactly as much like Jane Hale. The score exists so the report
 *  can separate what it is confident about from what it is guessing at, and
 *  the "why" exists so a person can judge it rather than trust it. */
function nameShapeScoreV1_(name, address) {
  var local = String(address).split('@')[0].toLowerCase().replace(/[^a-z]/g, '');
  var p = String(name).toLowerCase().split(/\s+/)
    .map(function (x) { return x.replace(/[^a-z]/g, ''); })
    .filter(Boolean);
  if (p.length < 2 || !local) return { score: 0, why: '' };

  var first = p[0], last = p[p.length - 1];
  var fi = first.charAt(0), li = last.charAt(0);

  if (local === first + last || local === last + first) return { score: 100, why: 'the whole name' };
  if (local.indexOf(first + last) >= 0 || local.indexOf(last + first) >= 0) {
    return { score: 92, why: 'the whole name, inside' };
  }
  if (local.indexOf(fi + last) === 0) return { score: 86, why: 'initial and surname' };
  if (local.length > last.length + 1 && local.charAt(0) === fi &&
      local.slice(2, 2 + last.length) === last) {
    return { score: 84, why: 'two initials and surname' };
  }
  if (local.indexOf(first + li) === 0) return { score: 80, why: 'given name and initial' };
  for (var cut = first.length - 1; cut > 2; cut--) {
    if (local.indexOf(first.slice(0, cut) + last) === 0) {
      return { score: 76, why: 'shortened given name and surname' };
    }
  }
  for (var lc = last.length; lc >= 4; lc--) {
    if (local.indexOf(fi + last.slice(0, lc)) === 0 && lc >= 4) {
      return { score: 72, why: 'initial and part of the surname' };
    }
    if (local.indexOf(first.slice(0, 2) + last.slice(0, lc)) === 0 && lc >= 4) {
      return { score: 70, why: 'part of both names' };
    }
  }
  if (local.indexOf(last) === 0 && last.length >= 5) return { score: 62, why: 'surname only' };
  if (local.indexOf(first) === 0 && first.length >= 5) return { score: 56, why: 'given name only' };
  if (local.indexOf(last) > 0 && last.length >= 6) return { score: 54, why: 'surname somewhere inside' };
  return { score: 0, why: '' };
}

/** Addresses for the roster, taken from what people actually submitted.
 *
 *  Every FTO on the roster has no email, so no FTO can sign in. But they have
 *  been submitting forms for months, and a Google Form that collects the
 *  respondent's address has been recording it every time. This pairs the name
 *  they typed with the account they submitted from.
 *
 *  Read only. It suggests; it does not write to the roster. */
function suggestFtoEmails() {
  requireOwnerRunV1_('suggestFtoEmails');
  var pairs = Object.create(null);      // normalised name -> { name, emails{} }; no prototype (P11)
  function note(name, email) {
    var n = normNameV1_(name), e = String(email || '').trim().toLowerCase();
    if (!n || e.indexOf('@') < 1) return;
    if (!pairs[n]) pairs[n] = { name: String(name).trim(), emails: Object.create(null) };
    pairs[n].emails[e] = (pairs[n].emails[e] || 0) + 1;
  }

  // the form-response tabs
  formResponseTabsV1_().forEach(function (t) {
    var iFto = responseColV1_(t, [/^(fto|your name)/i]);
    var iMail = responseColV1_(t, [/^email address/i]);
    if (iFto < 0 || iMail < 0) return;
    t.rows.forEach(function (r) { note(r[iFto], r[iMail]); });
  });

  // and the processed evaluation log, which may carry both as well
  var ev = readTabV1_(PORTAL.TAB.EVAL);
  if (ev.ok) {
    var fi = -1, mi = -1;
    ev.headers.forEach(function (h, i) {
      if (fi < 0 && /^(fto|evaluator|your name)/i.test(h)) fi = i;
      if (mi < 0 && /email/i.test(h)) mi = i;
    });
    if (fi >= 0 && mi >= 0) ev.rows.forEach(function (r) { note(r[fi], r[mi]); });
  }

  // who on the roster is missing one
  var roster = readTabV1_(PORTAL.TAB.ROSTER);
  var missing = [], haveAlready = 0, retiredNames = [];
  rosterPeopleV1_().forEach(function (p) {
    if (!p.active) { retiredNames.push(p.name); return; }
    if (p.email.indexOf('@') > 0) { haveAlready++; return; }
    missing.push(p.name);
  });

  var lines = ['ADDRESSES FOR THE ROSTER  (read only, nothing was written)', '',
    'In : ' + safeTargetNameV1_(), ''];

  if (!roster.ok) {
    lines.push(PORTAL.TAB.ROSTER + ' is not in this spreadsheet.');
    return noteV1_(lines.join('\n'));
  }

  lines.push((haveAlready + missing.length) + ' on the roster, ' + haveAlready +
             ' with an address, ' + missing.length + ' without.');
  if (retiredNames.length) {
    lines.push(retiredNames.length + ' more are marked as no longer here and are not ' +
               'looked for: ' + retiredNames.join(', ') + '.');
  }
  lines.push('');
  if (!missing.length) {
    lines.push('Every one of them can sign in. Nothing to do.');
    return noteV1_(lines.join('\n'));
  }

  lines.push('An FTO with no address on the roster cannot be recognised, and');
  lines.push('opening the portal tells them they are not set up. These are the');
  lines.push('accounts each of them has actually submitted forms from:');
  lines.push('');

  var found = 0, ambiguous = 0, none = [];
  missing.forEach(function (nm) {
    var hit = pairs[normNameV1_(nm)];
    if (!hit) { none.push(nm); return; }
    var addrs = Object.keys(hit.emails).sort(function (a, b) {
      return hit.emails[b] - hit.emails[a]; });
    if (addrs.length === 1) {
      found++;
      lines.push('  ' + nm + '\n      ' + addrs[0] +
                 '   (' + hit.emails[addrs[0]] + ' submission' +
                 (hit.emails[addrs[0]] === 1 ? '' : 's') + ')');
    } else {
      ambiguous++;
      lines.push('  ' + nm + '   MORE THAN ONE ACCOUNT, pick one:');
      addrs.forEach(function (a) {
        lines.push('      ' + a + '   (' + hit.emails[a] + ')');
      });
    }
  });

  if (none.length) {
    lines.push('');
    lines.push('No submission on file for these, so there is nothing to suggest:');
    none.forEach(function (n) { lines.push('  ' + n); });
  }

  // The directory, if one has been pasted in. Shape matching only, kept well
  // apart from the submissions above, because a name that merely LOOKS like an
  // address is not the same kind of fact as an address someone submitted from.
  var dir = directoryEmailsV1_();
  if (dir.length && none.length) {
    lines.push('');
    lines.push('=======================================================');
    lines.push('FROM THE DIRECTORY  (' + dir.length + ' addresses)');
    lines.push('These are matched on what the address LOOKS like. That is a guess,');
    lines.push('and a good-looking guess is still a guess.');
    lines.push('=======================================================');

    var entries = directoryEntriesV1_();
    var named = entries.filter(function (e) { return e.name; }).length;
    if (named) {
      lines.push(named + ' of them have a name on the line, which is worth more');
      lines.push('than any amount of guessing at an address.');
    }

    var tiers = { named: [], sure: [], likely: [], weak: [] };
    none.forEach(function (nm) {
      // a line that NAMES this person settles it, whatever the address looks like
      var byName = entries.filter(function (e) {
        return e.name && directoryNameMatchV1_(nm, e.name); });
      if (byName.length === 1) {
        tiers.named.push({ name: nm, hits: [{ email: byName[0].email,
          why: 'the directory names them', score: 100 }] });
        return;
      }
      if (byName.length > 1) {
        tiers.named.push({ name: nm, hits: byName.map(function (e) {
          return { email: e.email, why: 'MORE THAN ONE line names them', score: 100 }; }) });
        return;
      }
      var hits = [];
      dir.forEach(function (a) {
        var sc = nameShapeScoreV1_(nm, a);
        if (sc.score) hits.push({ score: sc.score, why: sc.why, email: a });
      });
      hits.sort(function (a, b) { return b.score - a.score; });
      if (!hits.length) { tiers.weak.push({ name: nm, hits: [] }); return; }
      var t = hits[0].score >= 92 ? 'sure' : (hits[0].score >= 70 ? 'likely' : 'weak');
      tiers[t].push({ name: nm, hits: hits.slice(0, 3) });
    });

    [['NAMED IN THE DIRECTORY, not guessed at', tiers.named],
     ['MATCHED WITH CONFIDENCE', tiers.sure],
     ['PROBABLE, check each one', tiers.likely],
     ['GUESSWORK, ask the person', tiers.weak]].forEach(function (pair) {
      lines.push('');
      lines.push(pair[0]);
      if (!pair[1].length) { lines.push('  none'); return; }
      pair[1].forEach(function (e) {
        if (!e.hits.length) { lines.push('  ' + e.name + '   nothing in the directory resembles this'); return; }
        lines.push('  ' + e.name);
        e.hits.forEach(function (h, i) {
          lines.push('      ' + (i ? 'or ' : '   ') + h.email + '   (' + h.why + ')');
        });
      });
    });
  } else if (!dir.length) {
    lines.push('');
    lines.push('If you have a staff list, paste it into the script property');
    lines.push(PORTAL_DIRECTORY_PROPERTY + ' and run this again. One line each.');
    lines.push('A line with a NAME as well as an address is worth far more than');
    lines.push('the address alone, because then nothing has to be guessed:');
    lines.push('  Robins, Ada, C, ada.robins248@example.org');
  }

  lines.push('');
  lines.push('=======================================================');
  lines.push(found + ' with one clear address, ' + ambiguous + ' with more than one, ' +
             none.length + ' with none.');
  lines.push('');
  lines.push('Nothing here has been written to the roster. Each of these is a');
  lines.push('guess from a name someone typed into a form, and a name typed twice');
  lines.push('is not proof of identity. Put them in the EMAIL column yourself,');
  lines.push('checking as you go.');
  return noteV1_(lines.join('\n'));
}
