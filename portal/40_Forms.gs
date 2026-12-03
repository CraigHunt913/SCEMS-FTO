/**
 * The form registry.
 *
 * The nine Google Forms already in service stay exactly as they are. They are
 * the WRITE surface of this system: a submission goes where it has always
 * gone, through the triggers that already exist. This portal is the READ
 * surface and the router. It never changes a trigger, never rewrites form
 * structure, and never submits on anyone's behalf.
 *
 * One exception, on purpose: when a trainee or FTO is added here,
 * syncRegisteredFormChoicesV1_ refreshes Trainee / FTO LIST choices on those
 * same registered forms so the dropdowns already in service offer the new
 * name. That is how Field Training links a new person to the forms you already have
 * — without creating a tenth form.
 *
 * What this file adds is the part that was missing: one authoritative list of
 * which form is which, who it belongs to, and what it is for, so that a person
 * is shown the one form their situation calls for instead of a page of nine
 * links they have to choose between.
 *
 * Two things are cached in script properties because they cost an API call:
 *   PORTAL_FORM_URL_<KEY>   the published URL
 *   PORTAL_FORM_FIELDS_<KEY> the entry.NNN ids used for prefilling
 * Both are discovered by READING the form. Discovery uses createResponse(),
 * which builds a response object in memory; it is never submitted. Nothing in
 * this file writes to a form.
 */

/** Level a form belongs to, when it is level-specific. '' means any level. */
var PORTAL_FORMS = [

  { key: 'FTO_EVAL',
    id: '1VzbpZvnOqpxOFReKctU6XeJdQDZPIlcgL3a4JkomCrQ',
    title: 'End-of-shift evaluation',
    blurb: 'The shift you just worked. Ratings, one strength, one thing to work on.',
    roles: ['FTO'],
    perTrainee: true,
    level: '',
    landsIn: '02 FTO SHIFT EVAL RAW',
    prefill: { fto: /^(fto|your name|evaluat|training officer)/i,
               trainee: /trainee/i } },

  { key: 'SELF_REFLECTION',
    id: '1L5SOaVOlpaZLn-Xn5ZJxyFUtCFZ0PLsQLpENbUqNVm0',
    title: 'Self-reflection',
    blurb: 'Your own account of how it went. Your FTO reads it before your next shift.',
    roles: ['TRAINEE'],
    perTrainee: false,
    level: '',
    landsIn: '03 SELF-REFLECTION RAW',
    prefill: { trainee: /^(trainee|your name|name)/i } },

  { key: 'URGENT_CONCERN',
    id: '1L5qB6Mqq9kGir1jdlQrjl7HznPcdyPmHXQocoMvness',
    title: 'Urgent concern',
    blurb: 'Patient safety or conduct that cannot wait for the next evaluation.',
    roles: ['TRAINEE', 'FTO', 'SUPERVISOR', 'TRAINING_DIVISION'],
    perTrainee: false,
    level: '',
    urgent: true,
    landsIn: '04 URGENT CONCERNS RAW',
    prefill: { fto: /^(your name|reported by|name)/i,
               trainee: /trainee/i } },

  { key: 'DECISION_RECORD',
    id: '1SkwoC-RxkNPu85F4OXFUVj41Jvv8vj8YBI_QqWizNgU',
    title: 'Training decision record',
    blurb: 'Advance a phase, extend, or hold. The written record of the decision.',
    roles: ['TRAINING_DIVISION'],
    perTrainee: true,
    level: '',
    landsIn: '12 DECISION QUEUE',
    // round 8 (rule K2): FILED BY, for the Medical Director on record
    prefill: { trainee: /trainee/i, filedBy: /^(filed by|your name)/i } },

  { key: 'HANDOVER',
    id: '1IKwMUneMjH-OL3nx_r_k-d4gnq6WlwLQxEbxOKHL_uE',
    title: 'Handover card',
    blurb: 'Covering someone else’s trainee today. What the regular FTO needs to know.',
    roles: ['FTO'],
    perTrainee: true,
    level: '',
    landsIn: '',
    prefill: { fto: /^(your name|covering|name)/i, trainee: /trainee/i } },

  { key: 'SKILLS_EMT',
    id: '1nhl49xC6v6gMzFb_CZafJaM1zlIVEvbrquDOGSg6YDQ',
    title: 'Log a skill',
    blurb: 'One skill your trainee performed. Takes under a minute.',
    roles: ['FTO'],
    perTrainee: true,
    level: 'emt',
    landsIn: '19 SKILL EVIDENCE LOG',
    prefill: { fto: /^(fto|your name|name)/i, trainee: /trainee/i } },

  { key: 'SKILLS_AEMT',
    id: '1H39FqiIQGIJ-CWFnhDfWs7MWjJMJyMIYfdGqVhFOdgw',
    title: 'Log a skill',
    blurb: 'One skill your trainee performed. Takes under a minute.',
    roles: ['FTO'],
    perTrainee: true,
    level: 'aemt',
    landsIn: '19 SKILL EVIDENCE LOG',
    prefill: { fto: /^(fto|your name|name)/i, trainee: /trainee/i } },

  { key: 'SKILLS_PMD',
    id: '1Ykg2qmx-C3Q2TzUPK287loucSPYlOhW8t6dtpYR0VTI',
    title: 'Log a skill',
    blurb: 'One skill your trainee performed. Takes under a minute.',
    roles: ['FTO'],
    perTrainee: true,
    level: 'pmd',
    landsIn: '19 SKILL EVIDENCE LOG',
    prefill: { fto: /^(fto|your name|name)/i, trainee: /trainee/i } },

  /* Retired, and the reason is not cosmetic - but it is narrower than it
     first looked. This form IS linked to the tracker, so its responses do
     arrive: Google drops them into a response tab of their own. What has
     never happened is the step that turns a response into a row in the
     evidence log, because no submit trigger is bound to the form. So the
     answers are present and unused rather than absent.

     The portal must not send anyone here while that is true, and the Training
     Division view says so. unprocessedResponses() lists what is waiting.
     Nothing about the form itself is changed by this portal. */
  { key: 'SKILLS_COMBINED',
    id: '1Q1R2bQPQe3eDbiDQTGJJHtzgAOC9jhEJJUkeh2w2u4s',
    title: 'Skills quick log (all levels)',
    blurb: 'Superseded by the three level-specific logs.',
    roles: [],
    perTrainee: false,
    level: '',
    retired: true,
    retiredWhy: 'No submit trigger is bound to it. Responses do land in the ' +
      'tracker, in a response tab of their own, but nothing turns them into rows ' +
      'in the evidence log. Run unprocessedResponses() to see them.',
    landsIn: '19 SKILL EVIDENCE LOG',
    prefill: {} }
];

/** Registry lookup by key. Returns null rather than throwing, because a
 *  missing form must degrade to "no link" and never to a broken page. */
function formByKeyV1_(key) {
  for (var i = 0; i < PORTAL_FORMS.length; i++) {
    if (PORTAL_FORMS[i].key === key) return PORTAL_FORMS[i];
  }
  return null;
}

/** Are form links live? Off in staging by default: a sandbox user tapping a
 *  link would land on the REAL form, and a submission there is a production
 *  write nobody approved. Turn it on deliberately with enableFormLinks(). */
function formLinksLiveV1_() {
  var p = String(PropertiesService.getScriptProperties()
    .getProperty('PORTAL_FORM_LINKS') || '').toUpperCase();
  if (p === 'ON') return true;
  if (p === 'OFF') return false;
  return modeV1_() !== PORTAL.MODE_STAGING;
}

/* ---------------- URLs ---------------- */

/* PR6 (review RV3BI-N3). A lookup that failed (the form could not be read,
 * or a readable form gave no usable answer) is remembered in CacheService for
 * ten minutes, so a page load does not open the form again on every screen,
 * and a passing failure is still retried soon. Successes stay in script
 * properties as before. warmFormCache looks again whatever is remembered;
 * clearFormCache forgets both. */
var PORTAL_FORM_FAIL_SECONDS_V1 = 600;
function formFailKeyV1_(what, entry) { return 'portal-form-fail|' + what + '|' + entry.key; }
function formFailRememberedV1_(what, entry) {
  if (typeof CacheService === 'undefined' || !CacheService) return false;
  try { return CacheService.getScriptCache().get(formFailKeyV1_(what, entry)) != null; } catch (e) { return false; }
}
function rememberFormFailV1_(what, entry) {
  if (typeof CacheService === 'undefined' || !CacheService) return;
  try { CacheService.getScriptCache().put(formFailKeyV1_(what, entry), '1', PORTAL_FORM_FAIL_SECONDS_V1); } catch (e) {}
}
function forgetFormFailV1_(what, entry) {
  if (typeof CacheService === 'undefined' || !CacheService) return;
  try { CacheService.getScriptCache().remove(formFailKeyV1_(what, entry)); } catch (e) {}
}

/** The published URL, cached. Falls back to the document URL, which resolves
 *  for anyone in the county domain, so a forms-scope failure costs prefill
 *  but never costs the link. Only a published URL read from the form is
 *  cached (v6 N2): the fallback is answered, not written to script
 *  properties, so a moment when FormApp could not read the form is not
 *  remembered as the answer. A failure is remembered for ten minutes in
 *  CacheService (PR6); recheck (warmFormCache) looks again regardless. */
function formUrlV1_(entry, recheck) {
  var props = PropertiesService.getScriptProperties();
  var cacheKey = 'PORTAL_FORM_URL_' + entry.key;
  var hit = props.getProperty(cacheKey);
  if (hit) return hit;
  var fallback = 'https://docs.google.com/forms/d/' + entry.id + '/viewform';
  if (!recheck && formFailRememberedV1_('url', entry)) return fallback;
  var url = '';
  try { url = String(FormApp.openById(entry.id).getPublishedUrl() || '').trim(); } catch (e) { url = ''; }
  if (!url) { rememberFormFailV1_('url', entry); return fallback; }
  try { props.setProperty(cacheKey, url); } catch (e) {}
  forgetFormFailV1_('url', entry);
  return url;
}

/** entry.NNN ids for the fields this portal knows how to prefill, cached.
 *  Discovery reads the form and builds an unsubmitted response to see which
 *  parameter carries which item. It never calls submit(). recheck (round 8b,
 *  warmFormCache): look again for the fields cached as null (not found),
 *  keeping the ids already found.
 *
 *  What is written to script properties (v6 N2): only a lookup that read the
 *  form and found at least one id. A field the readable form has no item for
 *  is kept as null beside them (so a page load does not open the form again
 *  for it; warmFormCache looks again). A lookup that could not read the form,
 *  a field whose matching item could not be probed, and a lookup that found
 *  nothing at all are answered (as null) but not written, so the next load
 *  looks again. */
function formFieldsV1_(entry, recheck) {
  var props = PropertiesService.getScriptProperties();
  var cacheKey = 'PORTAL_FORM_FIELDS_' + entry.key;
  var hit = props.getProperty(cacheKey);
  var cached = null;
  if (hit) { try { cached = JSON.parse(hit); } catch (e) { cached = null; } }
  var wanted = entry.prefill || {};
  // Round 8: a cache written before a field was added to entry.prefill is
  // topped up once for that field; the ids already cached are kept. A field
  // looked for on a readable form and not found is cached as null, so a page
  // load does not look for it again; warmFormCache (recheck) does.
  var todo = Object.keys(wanted).filter(function (field) {
    return !cached || !(field in cached) || (recheck && !cached[field]);
  });
  if (cached && !todo.length) return cached;
  // PR6 (review RV3BI-N3): a lookup that failed in the last ten minutes is
  // answered as it was (null for what is still unknown), without the form.
  if (!recheck && todo.length && formFailRememberedV1_('fields', entry)) {
    var held = {};
    if (cached) Object.keys(cached).forEach(function (k) { held[k] = cached[k]; });
    todo.forEach(function (field) { if (!(field in held)) held[field] = null; });
    return held;
  }

  var map = {};
  if (cached) Object.keys(cached).forEach(function (k) { map[k] = cached[k]; });
  var read = false;
  try {
    var form = FormApp.openById(entry.id);
    var items = form.getItems();
    read = true;
    todo.forEach(function (field) {
      var re = wanted[field], why = { failed: false }, found = null;
      for (var i = 0; i < items.length; i++) {
        found = probeItemV1_(form, items[i], re, why);
        if (found) break;
      }
      if (found) map[field] = found;
      else if (!why.failed) map[field] = null;     // the readable form has no such item
    });
  } catch (e) { read = false; }

  var anyId = false;
  if (read) {
    anyId = Object.keys(map).some(function (k) { return !!map[k]; });
    var json = JSON.stringify(map);
    if (anyId && json !== hit) {
      try { props.setProperty(cacheKey, json); } catch (e) {}
    }
  }
  // A failure: the form could not be read, nothing usable was found, or a
  // field still has no answer (its item could not be probed). Remembered for
  // ten minutes, so the next loads do not open the form for it again.
  var unresolved = todo.some(function (field) { return !(field in map); });
  if (!read || !anyId || unresolved) rememberFormFailV1_('fields', entry);
  else forgetFormFailV1_('fields', entry);
  var out = {};
  Object.keys(map).forEach(function (k) { out[k] = map[k]; });
  todo.forEach(function (field) { if (!(field in out)) out[field] = null; });
  return out;
}

/** One item: does its title match, and if so what is its entry id?
 *  Text items prefill with anything. Choice items prefill only with a value
 *  the form already offers, so the choices come back with the id. */
function probeItemV1_(form, item, re, why) {
  var fail = function () { if (why) why.failed = true; return null; };   // v6 N2: not "not found"
  var title = '';
  try { title = String(item.getTitle() || ''); } catch (e) { return fail(); }
  if (!re.test(title)) return null;

  var type = String(item.getType());
  var response = null, choices = null;
  try {
    if (type === 'TEXT') {
      response = item.asTextItem().createResponse('SCEMSPREFILLPROBE');
    } else if (type === 'PARAGRAPH_TEXT') {
      response = item.asParagraphTextItem().createResponse('SCEMSPREFILLPROBE');
    } else if (type === 'LIST') {
      choices = item.asListItem().getChoices().map(function (c) { return c.getValue(); });
      if (!choices.length) return null;
      response = item.asListItem().createResponse(choices[0]);
    } else if (type === 'MULTIPLE_CHOICE') {
      choices = item.asMultipleChoiceItem().getChoices().map(function (c) { return c.getValue(); });
      if (!choices.length) return null;
      response = item.asMultipleChoiceItem().createResponse(choices[0]);
    } else {
      return null;
    }
  } catch (e) { return fail(); }

  var url = '';
  try { url = String(form.createResponse().withItemResponse(response).toPrefilledUrl() || ''); } catch (e) { return fail(); }
  var m = url.match(/[?&](entry\.[0-9]+(?:_sentinel)?)=/);
  if (!m) return fail();
  return { id: m[1], type: type, choices: choices, title: title };
}

/** A prefilled link, or the plain link when nothing can be prefilled.
 *  values is { fto: 'Dana Whitlock', trainee: 'Jamie Rivers' }. */
function prefilledUrlV1_(entry, values) {
  var base = formUrlV1_(entry);
  var vals = values || {};
  var fields;
  try { fields = formFieldsV1_(entry); } catch (e) { fields = {}; }

  var parts = [];
  Object.keys(vals).forEach(function (field) {
    var v = String(vals[field] == null ? '' : vals[field]).trim();
    var f = fields[field];
    if (!v || !f || !f.id) return;
    if (f.choices && f.choices.length) {
      var match = null;
      for (var i = 0; i < f.choices.length; i++) {
        if (sameNameV1_(f.choices[i], v)) { match = f.choices[i]; break; }
      }
      if (!match) return;              // never prefill a choice the form does not offer
      v = match;
    }
    parts.push(f.id + '=' + encodeURIComponent(v));
  });

  if (!parts.length) return base;
  return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'usp=pp_url&' + parts.join('&');
}

/* ---------------- what a person is offered ---------------- */

/** Turns a registry entry into the card the page renders. */
function formCardV1_(entry, values, subtitle) {
  return {
    key: entry.key,
    title: entry.title,
    blurb: subtitle || entry.blurb,
    urgent: !!entry.urgent,
    live: formLinksLiveV1_(),
    url: formLinksLiveV1_() ? prefilledUrlV1_(entry, values || {}) : ''
  };
}

/** The forms a role may open that are not tied to one trainee. */
function generalFormsForV1_(role, values) {
  var out = [];
  PORTAL_FORMS.forEach(function (f) {
    if (f.retired) return;
    if (f.perTrainee) return;
    if (f.roles.indexOf(role) < 0) return;
    out.push(formCardV1_(f, values));
  });
  return out;
}

/** The forms an FTO opens against ONE named trainee, with the right skills
 *  log for that trainee's level already chosen. This is the whole point of
 *  the registry: the FTO never picks a form, and never picks a level. */
function traineeFormsForV1_(role, trainee, values) {
  var out = [];
  var levelKey = trainee && trainee.levelKey ? trainee.levelKey : '';
  PORTAL_FORMS.forEach(function (f) {
    if (f.retired) return;
    if (!f.perTrainee) return;
    if (f.roles.indexOf(role) < 0) return;
    if (f.level && f.level !== levelKey) return;
    out.push(formCardV1_(f, values));
  });
  return out;
}

/** Every form a role can reach, general and per-trainee, deduplicated by key.
 *  Used by the Training Division view, which is allowed to see the whole set. */
function allFormsForV1_(role, values) {
  var seen = {}, out = [];
  generalFormsForV1_(role, values).concat(traineeFormsForV1_(role, null, values))
    .forEach(function (c) { if (!seen[c.key]) { seen[c.key] = true; out.push(c); } });
  return out;
}

/** Registry entries that are retired, for the Division's system view. */
function retiredFormsV1_() {
  return PORTAL_FORMS.filter(function (f) { return f.retired; })
    .map(function (f) { return { key: f.key, title: f.title, why: f.retiredWhy || '' }; });
}

/**
 * Keep the existing forms' Trainee / FTO dropdowns in step with the master
 * and roster. Called after addTrainee / addFto / undo.
 *
 * Only touches LIST items whose titles match the names the tracker already
 * syncs. Never adds questions, never changes destinations, never submits.
 */
var LAST_FORM_SYNC_V1 = null;

/** Joint review PJ12 (tracker review RV3BTR3-DEC-1), matched to the tracker
 *  rule by PJ18. CLOSE TRAINEE leaves a clinical-disagreement item open on
 *  12 DECISION QUEUE for the Medical Director on record, whose filing on the
 *  Training Decision Record is the one way it closes; the tracker's own sync
 *  (refreshDropdownsV20_8_) therefore keeps the name on that form's Trainee
 *  list. This portal's sync rewrites the same list, so it keeps the same
 *  names, by the tracker's rule (decisionRecordKeptNamesV20_8_, round 4 TR23)
 *  step for step:
 *   - known names: 01 TRAINEE MASTER, then 17 TRAINEE ARCHIVE, of THIS book
 *     only (no other listed book), each read by its TRAINEE column alone and
 *     spelled as the tracker cleans it (trackerCleanNameV1_). The first row
 *     with a name wins, the master before the archive;
 *   - VOID: an archive row whose NOTES cell holds 'VOID' (that word, upper
 *     case, anywhere in the cell) names no one. No other cell is read for it,
 *     and an archive with no NOTES column voids nothing;
 *   - covered: the master rows the tracker counts as active
 *     (activeTraineesV20_1_): not closed, not starting 'EXAMPLE', and not
 *     starting 'ZZ TEST' outside TEST mode;
 *   - the queue: 12 DECISION QUEUE by position from row 5, whatever its
 *     header row says (openClinicalItemTraineesV20_8_): ITEM contains
 *     'Clinical', DECISION blank, STATUS not CLOSED, the name cleaned;
 *   - kept: a queue name that is not covered and is known, unless it or the
 *     known spelling starts 'EXAMPLE', or 'ZZ TEST' outside TEST mode (both
 *     prefixes case-sensitive). Compared by normalised name, once, in queue
 *     order, spelled as the master or archive row spells it.
 *  testOk: the tracker's own delivery mode is TEST. The tracker keeps that in
 *  its own script properties, which this portal cannot read, so the sync
 *  passes false (LIVE). READ-ONLY.
 *  coveredNorms (joint review PJ25), optional: the normalised names already
 *  offered beside the kept ones, used as the covered set in place of the
 *  master rows the tracker counts as active; the tracker's own rule takes
 *  its active list the same way (decisionRecordKeptNamesV20_8_(active)).
 *  Left out, the list is the tracker's. The sync passes its own active list:
 *  where this portal and the tracker read a master's status differently (a
 *  blank SET STATUS beside a Program status, a status header spelled with
 *  two spaces or a no-break space), a closed trainee with an open
 *  clinical-disagreement item would otherwise be on neither list.
 *  { names, note }: note says why nothing could be kept, when the queue
 *  is not there. */
var TRACKER_TEST_PREFIX_V1 = 'ZZ TEST';   // the tracker's TEST_PREFIX

/** The tracker's cleanNameV20_1_: drop the stray U+00C2 and the zero-width
 *  characters U+200B, U+200C, U+200D and U+FEFF, collapse whitespace, trim.
 *  Case is kept. normNameV1_ of the result is the tracker's normalised key
 *  (normalizeNameV20_1_). */
function trackerCleanNameV1_(s) {
  return String(s == null ? '' : s).split('\u00C2').join('')
    .replace(/[\u200B\u200C\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ').trim();
}

/** Joint review PJ26: a drill row's name, as the tracker's
 *  activeTraineesV20_1_ tells it in LIVE mode: the cleaned spelling starts
 *  with 'EXAMPLE' or with TRACKER_TEST_PREFIX_V1 (both case-sensitive). The
 *  tracker never offers EXAMPLE rows on its forms, and offers ZZ TEST rows
 *  only in its TEST mode, which this portal cannot read (as for the kept
 *  list, it is taken as LIVE). */
function trackerDrillNameV1_(name) {
  var n = trackerCleanNameV1_(name);
  return n.indexOf('EXAMPLE') === 0 || n.indexOf(TRACKER_TEST_PREFIX_V1) === 0;
}

/** A header lookup built from a header row as the tracker's readTableV20_1_
 *  builds it: each header upper-cased (of two equal headers, the later one
 *  wins), then a renamed header answering to its canonical name when no
 *  header already has that name. aliases: pretty name (upper case, spaces
 *  collapsed) to canonical name, or null. */
function trackerHeaderColsV1_(headers, aliases) {
  var col = Object.create(null);   // no prototype (P11)
  (headers || []).forEach(function (h, i) { if (h) col[String(h).toUpperCase()] = i; });
  (headers || []).forEach(function (h, i) {
    var k = String(h == null ? '' : h).trim().toUpperCase().replace(/\s+/g, ' ');
    var canon = k && aliases && Object.prototype.hasOwnProperty.call(aliases, k) ? aliases[k] : '';
    if (canon && col[canon] === undefined) col[canon] = i;
  });
  return col;
}

function decisionRecordKeptTraineesV1_(testOk, coveredNorms) {
  var out = { names: [], note: '' };
  var excluded = function (n) {
    return n.indexOf('EXAMPLE') === 0 || (n.indexOf(TRACKER_TEST_PREFIX_V1) === 0 && !testOk);
  };
  var covered = Object.create(null), known = Object.create(null);   // no prototype (P11)
  var given = !!coveredNorms;   // PJ25: the caller's covered set (copied; never changed)
  if (given) Object.keys(coveredNorms).forEach(function (k) { if (k && coveredNorms[k]) covered[k] = true; });
  var master = readTabV1_(PORTAL.TAB.MASTER);
  if (master.ok) {
    var mc = trackerHeaderColsV1_(master.headers, HEADER_ALIASES_BY_TAB_V1[PORTAL.TAB.MASTER]);
    master.rows.forEach(function (r) {
      var name = trackerCleanNameV1_(r[mc['TRAINEE']]);
      if (!name) return;
      var k = normNameV1_(name);
      if (!known[k]) known[k] = name;
      if (!given && !masterStatusClosedV1_(r[mc['SET STATUS']] || '') && !excluded(name)) covered[k] = true;
    });
  }
  var arch = readTabV1_(PORTAL_ARCHIVE_TAB_V1);
  if (arch.ok) {
    var ac = trackerHeaderColsV1_(arch.headers, null);
    if (ac['TRAINEE'] !== undefined) {
      arch.rows.forEach(function (r) {
        if (ac['NOTES'] !== undefined && String(r[ac['NOTES']] || '').indexOf('VOID') >= 0) return;
        var n = trackerCleanNameV1_(r[ac['TRAINEE']]), k = normNameV1_(n);
        if (k && !known[k]) known[k] = n;
      });
    }
  }
  var queue = readTabV1_(PORTAL.TAB.DECISION_QUEUE);
  if (!queue.ok) {
    out.note = 'Training decision record: ' + PORTAL.TAB.DECISION_QUEUE + ' is not in this spreadsheet, ' +
      'so no closed trainee name was kept for an open clinical-disagreement item.';
    return out;
  }
  queue.rows.forEach(function (r) {
    var q = trackerCleanNameV1_(r[DQ_POS_V1.trainee]);
    if (!q || String(r[DQ_POS_V1.item] == null ? '' : r[DQ_POS_V1.item]).indexOf('Clinical') < 0) return;
    if (!decisionQueueRowOpenV1_(r)) return;
    var k = normNameV1_(q);
    if (!k || covered[k] || !known[k]) return;
    if (excluded(q) || excluded(known[k])) return;
    covered[k] = true;
    out.names.push(known[k]);
  });
  return out;
}

function syncRegisteredFormChoicesV1_() {
  var out = { ok: false, forms: 0, notes: [], why: '', skipped: false, decisionRecordLeft: false };
  LAST_FORM_SYNC_V1 = out;
  // The registered forms are the PRODUCTION forms. Only LIVE, pointed at
  // something other than the practice sandbox, may rewrite their dropdowns:
  // a STAGING add or release used to open all eight and replace their
  // Trainee / FTO lists with the sandbox's invented names.
  if (!isLiveV1_() || targetIsStagingBookV1_()) {
    out.skipped = true;
    out.why = 'the registered forms are the production forms, and only LIVE mode on the ' +
      'real tracker refreshes them (this portal is ' + (targetIsStagingBookV1_()
        ? 'pointed at the practice sandbox' : 'in ' + modeV1_() + ' mode') + ')';
    return out;
  }
  var all, active;
  try {
    all = traineesV1_();
    // Joint review PJ26 (review of PJ18, F2): no drill row (EXAMPLE, or ZZ
    // TEST) on the production forms, from this book or another listed one,
    // as the tracker's own sync leaves them off in LIVE.
    active = all.filter(function (t) { return !t.closed && !trackerDrillNameV1_(t.name); });
  } catch (e) {
    out.why = String(e.message || e);
    return out;
  }
  // Joint review PJ12: the Training Decision Record keeps the closed trainees
  // with an open clinical-disagreement item (decisionRecordKeptTraineesV1_),
  // by the tracker's rule (PJ18). The tracker's delivery mode cannot be read
  // from here, so its LIVE rule is used: ZZ TEST names are not kept.
  // Joint review PJ20 (PJ12-QUEUE-UNREADABLE-STILL-REWRITES): when the kept
  // names cannot be worked out (the read threw, or answered unknown), that
  // form's Trainee lists are left as they were: rewritten from the active
  // trainees alone, they would drop a closed trainee the Medical Director
  // still has to file for. Its other lists are refreshed as before. A missing
  // 12 DECISION QUEUE is not unknown: with no queue there is no open clinical
  // item, so nothing is kept, as the tracker's own sync keeps nothing then
  // (openClinicalItemTraineesV20_8_ reads no row).
  // Joint review PJ25: covered means offered by this sync, so a name is kept
  // exactly when this sync does not already offer it (PJ18's rule beside the
  // tracker-active set, then a filter by this list, left a closed trainee with
  // an open item off both where the two read a master's status differently).
  // A name is still offered once.
  var activeNorm = Object.create(null);   // no prototype (P11)
  active.forEach(function (t) { activeNorm[normNameV1_(t.name)] = true; });
  var kept = { names: [], note: '', unknown: false };
  try { kept = decisionRecordKeptTraineesV1_(false, activeNorm); }
  catch (eKept) {
    kept = { names: [], unknown: true, note: 'Training decision record: the open clinical-disagreement items ' +
      'could not be read (' + String(eKept.message || eKept) + '), so its Trainee list was left as it was.' };
  }
  if (kept.note) out.notes.push(kept.note);
  // Joint review PJ27 (review of PJ18, F3): every name is offered in the
  // tracker's cleaned spelling (cleanNameV20_1_, as its activeTraineesV20_1_
  // offers it), as the kept names already are, so the two syncs no longer
  // swap a master cell's double space, zero-width character, stray U+00C2 or
  // no-break space back and forth. The cleaned name has the same
  // normNameV1_ key as the cell, so it still joins to the same master row.
  // Nothing is deduplicated that the tracker does not: two active rows of
  // one name are listed twice, as the tracker lists them.
  var offered = function (t) { return trackerCleanNameV1_(t.name); };
  var allNames = active.map(offered).sort();
  var byLevel = { emt: [], aemt: [], pmd: [] };
  active.forEach(function (t) {
    var k = t.levelKey || levelKeyV1_(t.level);
    if (byLevel[k]) byLevel[k].push(offered(t));
  });
  Object.keys(byLevel).forEach(function (k) { byLevel[k].sort(); });

  var ftos = [];
  try {
    rosterActivePeopleV1_().forEach(function (p) {
      if (p.name && ftos.indexOf(p.name) < 0) ftos.push(p.name);
    });
  } catch (e2) {}
  ftos.sort();

  if (typeof FormApp === 'undefined' || !FormApp.openById) {
    out.why = 'FormApp is not available in this runtime';
    return out;
  }

  var touched = 0;
  PORTAL_FORMS.forEach(function (entry) {
    if (entry.retired) return;
    var form;
    try { form = FormApp.openById(entry.id); }
    catch (eOpen) {
      out.notes.push((entry.title || entry.key) + ' unreadable');
      return;
    }
    var traineeList = entry.level
      ? (byLevel[entry.level] || []).slice()
      : allNames.slice();
    var keepsClosed = entry.key === 'DECISION_RECORD' && kept.names.length > 0;
    if (keepsClosed) traineeList = traineeList.concat(kept.names).sort();
    var leaveTrainee = entry.key === 'DECISION_RECORD' && !!kept.unknown;   // PJ20
    var left = false;
    var items;
    try {
      items = FormApp.ItemType && FormApp.ItemType.LIST
        ? form.getItems(FormApp.ItemType.LIST)
        : form.getItems().filter(function (it) {
            try { return it.getType && String(it.getType()) === 'LIST'; }
            catch (eT) { return false; }
          });
    } catch (eItems) {
      try { items = form.getItems(); } catch (e2) { items = []; }
    }
    var changed = false;
    (items || []).forEach(function (it) {
      var title = '';
      try { title = String(it.getTitle() || '').trim(); } catch (eTitle) { return; }
      var li;
      try { li = it.asListItem(); } catch (eLi) { return; }
      if (!li || !li.setChoiceValues) return;

      if (title === 'Trainee' || title === 'Trainee involved') {
        if (leaveTrainee) { left = true; return; }
        var list = traineeList.length ? traineeList
                 : (entry.level ? ['none at this level'] : ['none']);
        try { li.setChoiceValues(list); changed = true; } catch (eSet) {}
      } else if (title === 'Trainee you are covering') {
        try {
          li.setChoiceValues(allNames.length ? allNames : ['none']);
          changed = true;
        } catch (eSet2) {}
      } else if (title === 'FTO name') {
        try {
          li.setChoiceValues(ftos.length ? ftos : ['none in scope']);
          changed = true;
        } catch (eSet3) {}
      }
    });
    if (left) out.decisionRecordLeft = true;
    if (changed) {
      touched++;
      out.notes.push((entry.title || entry.key) + ' refreshed' + (keepsClosed
        ? ' (' + kept.names.length + ' closed trainee name(s) kept for an open clinical-disagreement item)' : '') +
        (left ? ' (its Trainee list left as it was)' : ''));
    } else if (left) {
      out.notes.push((entry.title || entry.key) + ': its Trainee list left as it was');
    }
  });

  out.ok = touched > 0 || allNames.length === 0;
  out.forms = touched;
  if (!touched && allNames.length) {
    out.why = 'no LIST items matched on the registered forms';
    out.ok = false;
  }
  return out;
}

/** One sentence for a screen about what happened to the form dropdowns on
 *  the last sync, so a person is never told someone is "on the forms" when
 *  the refresh was skipped or failed. */
function formSyncSentenceV1_(sync, who) {
  if (sync && sync.ok && sync.forms > 0) {
    return (who || 'They') + ' now appear on the existing forms (' + sync.forms +
      ' form dropdown' + (sync.forms === 1 ? '' : 's') + ' refreshed).' + formSyncDecisionRecordLeftV1_(sync);
  }
  var why = sync && sync.why ? sync.why : 'the refresh did not run';
  // Skipped on purpose (not LIVE): nothing to run - the tracker's own
  // refreshDropdowns would only put the production roster back.
  if (sync && sync.skipped) return 'Form dropdowns were not refreshed: ' + why + '.';
  return 'Form dropdowns were NOT refreshed: ' + why + '. Run refreshDropdowns in the ' +
    'tracker\'s script so the forms offer the change.';
}

/** Joint review PJ20: the words added wherever a person is told the forms
 *  were refreshed, when the sync left the Training Decision Record's Trainee
 *  list as it was (sync.decisionRecordLeft); otherwise ''.
 *  Joint review PJ29 (PJ20-SENTENCE-BLAMES-12-ON-ARCHIVE-READ): the list is
 *  left on any failure while the kept names are worked out, a failed read of
 *  17 TRAINEE ARCHIVE as well as of 12 DECISION QUEUE, so the words name no
 *  tab; the sync's own note carries the error itself. */
function formSyncDecisionRecordLeftV1_(sync) {
  return sync && sync.decisionRecordLeft
    ? ' The Training Decision Record\'s Trainee list was left as it was: the names to keep for open ' +
      'clinical-disagreement items could not be worked out just now.'
    : '';
}

/* ---------------- one-click operator functions ---------------- */

/** Turn the real form links on. Deliberate, because in staging this points
 *  sandbox users at production forms. */
function enableFormLinks() {
  requireOwnerRunV1_('enableFormLinks');
  PropertiesService.getScriptProperties().setProperty('PORTAL_FORM_LINKS', 'ON');
  return noteV1_('Form links are ON. In ' + safeModeV1_() + ' mode, cards now open the real forms.');
}

function disableFormLinks() {
  requireOwnerRunV1_('disableFormLinks');
  PropertiesService.getScriptProperties().setProperty('PORTAL_FORM_LINKS', 'OFF');
  return noteV1_('Form links are OFF. Cards render but do not open anything.');
}

/** Reads all nine forms once and caches their URLs and field ids, so the
 *  first person to open the portal does not pay for discovery. Read-only. */
function warmFormCache() {
  requireOwnerRunV1_('warmFormCache');
  var lines = [];
  PORTAL_FORMS.forEach(function (f) {
    var url = '', fields = {}, err = '';
    try { url = formUrlV1_(f, true); fields = formFieldsV1_(f, true); }   // round 8b: null fields are looked for again; PR6: so are remembered failures
    catch (e) { err = String(e.message || e); }
    lines.push(f.key + '\n  url    : ' + (url || '(could not read)') +
      '\n  prefill: ' + (Object.keys(fields).filter(function (k) { return fields[k]; }).join(', ') || 'none found') +
      (err ? '\n  error  : ' + err : '') + (f.retired ? '\n  RETIRED: ' + f.retiredWhy : ''));
  });
  return noteV1_('FORM REGISTRY\n\n' + lines.join('\n\n') +
    '\n\nNothing was written to any form.');
}

/** Forgets the cached URLs and field ids. Run after a form is edited. */
function clearFormCache() {
  requireOwnerRunV1_('clearFormCache');
  var props = PropertiesService.getScriptProperties();
  PORTAL_FORMS.forEach(function (f) {
    props.deleteProperty('PORTAL_FORM_URL_' + f.key);
    props.deleteProperty('PORTAL_FORM_FIELDS_' + f.key);
    forgetFormFailV1_('url', f);       // PR6: and the remembered failures
    forgetFormFailV1_('fields', f);
  });
  return noteV1_('Form cache cleared. It rebuilds on the next page load.');
}

/** Logs and, when there is a UI, shows a message. Returns it either way. */
function noteV1_(msg) {
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) {}
  return msg;
}
