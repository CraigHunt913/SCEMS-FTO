/**
 * SCEMS Field Training Tracker — 05_governance
 *
 * Who is allowed to do what, and the gates every mutating path passes
 * through.
 *
 *
 * What the blocks these came from used to say, kept because for several
 * of them it is the only record of why they exist:
 *
 *   THE RULE THIS FILE ENFORCES
 *   Anything that becomes part of a person's permanent record has exactly
 *   one way in, and that way is never bulk, never defaulted, and never
 *   self-attested. Everything else may be as convenient as we can make it.
 *   Full reasoning, scope and acceptance checks: SPEC-v20.2.md.
 *   Nothing in this file deletes a row from any tab.
 */

var OVERRIDE_MARKER_V20_2 = '[THRESHOLD OVERRIDE]';

/* ---------------------------------------------------------------- *
 *  Identity  (v20.2)
 * ---------------------------------------------------------------- */

/** Script property holding the one account allowed to operate this system
 *  when the platform will not name the session. Set it with
 *  setOperatorAccountV20_2(); it is deliberately not editable from a sheet
 *  cell, because a value a form or a formula can reach is not a credential. */
var OPERATOR_PROP_V20_2 = 'SCEMS_OPERATOR_EMAIL';

/** How sure we are about who is running this, strongest first.
 *
 *  ACTIVE     Session.getActiveUser(). The platform names the human at the
 *             keyboard. Only reliable on Workspace accounts.
 *  EFFECTIVE  Session.getEffectiveUser(). The account the script RUNS AS.
 *             For a container-bound script invoked from its own menu, that
 *             is the person clicking, and on a consumer account it is
 *             usually the only answer available. Inside an installable
 *             trigger it is the trigger's owner rather than whoever caused
 *             the event, so it is attested, not verified.
 *  OPERATOR   The account configured in script properties. A deliberate,
 *             one-time declaration by whoever owns the script, stored where
 *             no sheet formula or form response can reach it.
 *
 *  All three are the platform or the owner answering. None of them is the
 *  thing v20.2 removed: reading a name a user typed into a spreadsheet cell
 *  at decision time and treating it as authority. */
var IDENTITY_TIERS_V20_2 = ['ACTIVE', 'EFFECTIVE', 'OPERATOR'];

/* ---------------------------------------------------------------- *
 *  Execution context  (v20.8)
 *
 *  The tracker is also deployed as a web app (doGet). Every HtmlService
 *  page a web app serves carries google.script.run, and google.script.run
 *  can call ANY function in this project whose name does not end in an
 *  underscore: goLive, setOperatorAccountV20_2, the apply/repair runners,
 *  all of them. When that deployment executes as its owner, a visitor the
 *  platform does not name has an empty active user and the owner as the
 *  effective user, so the EFFECTIVE tier used to answer "the owner" and
 *  every role gate passed.
 *
 *  Apps Script has no call that says "this execution came from
 *  google.script.run", so trust is established positively instead:
 *    UI       SpreadsheetApp.getUi() answers only inside the spreadsheet
 *             (a menu click or dialog). Only an editor of the spreadsheet
 *             gets there, and an editor can already open the script.
 *    TRIGGER  set for the length of an installable-trigger execution whose
 *             event carried real platform objects (google.script.run can
 *             only send plain data, never a Range).
 *    EDITOR   the platform names the person and it is the account the
 *             script runs as (active user non-empty and equal to the
 *             effective user): the owner in the script editor, or anyone
 *             running under their own authority.
 *  A web request is none of these, so it can never borrow the owner.
 * ---------------------------------------------------------------- */

/** Set by a genuine installable-trigger entry point for its own execution
 *  only (each Apps Script execution starts with fresh globals). '' otherwise. */
var TRIGGER_CONTEXT_V20_8_ = '';

/** True when a spreadsheet UI is present (menu, dialog, sidebar). */
function uiContextV20_8_() {
  try { return !!SpreadsheetApp.getUi(); } catch (e) { return false; }
}

/** The attested tiers (EFFECTIVE, OPERATOR) may be used only where the
 *  platform puts a human or a genuine trigger behind the call. */
function attestedTiersAllowedV20_8_() {
  return !!TRIGGER_CONTEXT_V20_8_ || uiContextV20_8_();
}

/** Editor-only / destructive entry points call this first.
 *  Returns '' when the caller is trusted, else the refusal (logged).
 *  Allowed: the owner in the script editor (active user non-empty and equal
 *  to the effective user), a menu click inside the spreadsheet, or a
 *  genuine trigger execution. Refused: everything else, which includes any
 *  web-app visitor calling the function through google.script.run.
 *  v20.8 (Phase 3b A2, R2): a grant is one AUTHORIZED YES row on 93 ACCESS
 *  LOG too, in the refusal's shape (KIND EDITOR-ONLY ACTION, DETAIL naming
 *  the function and why it was allowed). No scheduled job or trigger path
 *  calls this per run: a clock or form job fired by its own trigger passes
 *  clockTriggerOnlyV20_8_ / eventTriggerOnlyV20_8_ before reaching it, and
 *  the edit trigger calls the private bodies (refreshDropdownsV20_8_,
 *  tidyForOperationsV20_8_, buildTraineeConsoleV20_8_,
 *  buildTraineeFileV20_8_), not the guarded entry points.
 *  v20.8 (Phase 3b TR9): one grant row per top-level action. A guarded
 *  function that calls other guarded functions (reviewDeepV20_1 runs ten,
 *  catchUpUnprocessed one replay per response) writes its own YES row only;
 *  the calls it makes are granted without a row (editorOnlyDepthV20_8_).
 *  Every refusal still writes its row. */
function editorOnlyV20_8_(fnName) {
  var g = editorOnlyGateV20_8_(fnName);
  if (g.allowed) {
    editorOnlyGrantV20_8_(fnName, g);
    return '';
  }
  try {
    systemLog_('WARN', 'EDITOR-ONLY ACTION REFUSED', g.why);
  } catch (e3) {}
  // v20.8 (D13, R2): every denial also goes to 93 ACCESS LOG.
  accessLogRowV20_8_('EDITOR-ONLY ACTION', g.active, false, g.why);
  Logger.log(g.msg);
  return g.msg;
}

/** v20.8 (Phase 3b TR9). The editor-only functions granted so far in this
 *  execution (name -> true). Apps Script starts every execution (a menu
 *  click, a Run in the script editor, a web call, a trigger) with fresh
 *  globals, so this never outlives the action that filled it. */
var EDITOR_ONLY_GRANTED_V20_8_ = Object.create(null);

/** v20.8 (Phase 3b TR9). Records the grant of editor-only function `fnName`
 *  (gate result `g`): one AUTHORIZED YES row on 93 ACCESS LOG when it is a
 *  top-level action (depth 0), none when a granted editor-only function that
 *  is still running called it. */
function editorOnlyGrantV20_8_(fnName, g) {
  var depth = editorOnlyDepthV20_8_(fnName);
  EDITOR_ONLY_GRANTED_V20_8_[String(fnName)] = true;
  if (depth === 0) accessLogRowV20_8_('EDITOR-ONLY ACTION', g.active, true, g.why);
}

/** v20.8 (Phase 3b TR9). How many editor-only functions granted in this
 *  execution are still running beneath the call that is asking for `fnName`:
 *  0 for a top-level action, 1 or more when one guarded function called
 *  another. The guards are one line at the top of each function and have no
 *  exit hook, so the depth is read from the call stack (the frames of
 *  granted functions other than `fnName` itself) instead of being counted up
 *  and down. If the stack cannot be read the depth is 0 and the row is
 *  written: never fewer grant rows than top-level actions. */
function editorOnlyDepthV20_8_(fnName) {
  var stack = '', limit;
  try {
    limit = Error.stackTraceLimit;
    Error.stackTraceLimit = Infinity;
    stack = String(new Error().stack || '');
  } catch (e) { stack = ''; }
  try { Error.stackTraceLimit = limit; } catch (e2) {}
  var lines = stack.split('\n'), depth = 0;
  for (var i = 0; i < lines.length; i++) {
    var m = /^\s*at (?:new )?([A-Za-z_$][\w$]*) \(/.exec(lines[i]);
    if (m && m[1] !== String(fnName) && EDITOR_ONLY_GRANTED_V20_8_[m[1]] === true) depth++;
  }
  return depth;
}

/** v20.8 (Phase 3b TR1). editorOnlyV20_8_'s decision, with nothing logged:
 *  { allowed, active, why (the 93 ACCESS LOG DETAIL), msg (the refusal) }.
 *  editorOnlyV20_8_ and clockTriggerOnlyV20_8_ log it, each in its own way. */
function editorOnlyGateV20_8_(fnName) {
  var a = '', f = '';
  try { a = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase(); } catch (e) {}
  try { f = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase(); } catch (e2) {}
  var basis = (a && f && a === f) ? 'the account the script runs as (the owner in the script editor)'
    : TRIGGER_CONTEXT_V20_8_ ? 'trigger ' + TRIGGER_CONTEXT_V20_8_
    : uiContextV20_8_() ? 'spreadsheet menu or dialog' : '';
  var who = fnName + ' | active ' + (a || '(none)') +
    ' | effective ' + (f ? (a && a !== f ? 'differs from active' : 'set') : '(none)');
  if (basis) return { allowed: true, active: a, why: who + ' | allowed: ' + basis, msg: '' };
  return {
    allowed: false, active: a, why: who + ' | no spreadsheet UI, no trigger',
    msg: 'REFUSED : ' + fnName + '\n\n' +
      'This is an editor-only action. Run it from the script editor as the\n' +
      'owner, or from the SCEMS menu inside the spreadsheet. It cannot be run\n' +
      'from the web app or by an unnamed caller. Nothing was changed.'
  };
}

/** v20.8 (TRK-SEC). True only when `e` is an event the platform delivered to
 *  `handler`: its triggerUid is the unique id of one of this project's
 *  installable triggers, and that trigger's handler is `handler`. A
 *  google.script.run caller can send a plain object carrying any triggerUid
 *  it likes, but it cannot make that id belong to a trigger here. */
function triggerEventIsGenuineV20_8_(handler, e) {
  return triggerEventVerdictV20_8_(handler, e).genuine;
}

/** v20.8 (round 4 TR25). triggerEventIsGenuineV20_8_'s decision and, when it
 *  is not genuine, why (clockCallRefusalReasonV20_8_'s words), both from ONE
 *  read of the project triggers, so the reason cannot contradict the
 *  decision (two reads could differ: the first failing, the second finding
 *  the handler's own trigger). { genuine, why }: why is '' when genuine,
 *  else 'no triggerUid', 'its triggerUid could not be checked (the project
 *  triggers could not be read)', 'its triggerUid is the trigger of <other>,
 *  not of <handler>' or CLOCK_CALL_NO_TRIGGER_V20_8. Never throws. */
function triggerEventVerdictV20_8_(handler, e) {
  // v20.8.1 (Phase 3c T5): reading the event and turning its triggerUid into
  // text are inside a try. An object uid such as {"toString":"x"} cannot be
  // converted, and String(uid) threw here, so all ten trigger entry points
  // threw before their refusal was logged to 93 ACCESS LOG and 18 SYSTEM LOG.
  // Such a call is now refused like any other bad uid.
  var uid, uidText;
  try {
    uid = e && typeof e === 'object' ? e.triggerUid : undefined;
    uidText = uid === undefined || uid === null ? '' : String(uid);
  } catch (eU) {
    return { genuine: false, why: 'its triggerUid could not be read as text' };
  }
  if (uidText === '') return { genuine: false, why: 'no triggerUid' };
  var ts = [];
  try { ts = ScriptApp.getProjectTriggers() || []; }
  catch (err) { return { genuine: false, why: 'its triggerUid could not be checked (the project triggers could not be read)' }; }
  var other = '';
  for (var i = 0; i < ts.length; i++) {
    try {
      if (String(ts[i].getUniqueId()) !== uidText) continue;
      var h = ts[i].getHandlerFunction();
      if (h === handler) return { genuine: true, why: '' };
      if (!other) other = String(h);
    } catch (e2) {}
  }
  return { genuine: false, why: other ? 'its triggerUid is the trigger of ' + other + ', not of ' + handler : CLOCK_CALL_NO_TRIGGER_V20_8 };
}

/** v20.8 (TRK-SEC). First statement of every time-driven job (dailyChecks,
 *  weeklyRollup, traineeStatusCards, supervisorDigest, systemHeartbeat,
 *  monthlySnapshot). Returns '' when the job was fired by its own clock
 *  trigger (verified triggerUid), or when editorOnlyV20_8_ allows the caller
 *  (the owner running it from the script editor). Anything else, including
 *  google.script.run with no event or a forged one, gets the refusal.
 *  It does not set TRIGGER_CONTEXT_V20_8_: everything a job calls is private
 *  (a test proves no guarded function is reachable from a clock or form
 *  trigger), so identity inside a job resolves exactly as it did before.
 *
 *  v20.8 (Phase 3b TR1). A refusal is a WARN "CLOCK JOB CALL REFUSED" with
 *  its reason (no triggerUid, or a triggerUid that is no trigger of this
 *  project for the job), never an ERROR and never a BLOCKER: any visitor to
 *  the web app can send such a call, and it says nothing about whether the
 *  real trigger ran. 93 ACCESS LOG keeps one row per call (R2); 18 SYSTEM LOG
 *  keeps at most one row per job every 10 minutes, with a count
 *  (logClockCallRefusedV20_8_). Whether a job really runs is the liveness
 *  check (scheduledJobLivenessV20_8_). The triggerUid check is not relaxed.
 *
 *  v20.8 (Phase 3b TR13). Every call, whether it then runs or is refused,
 *  first arms liveness for this build (armLivenessStartV20_8_): a refused
 *  scheduled run is the first sign that the new Code.gs is live, so the
 *  liveness clock starts there, not at the first HOME refresh. A refusal
 *  that writes its 18 SYSTEM LOG row also refreshes the HOME status line, so
 *  at most once per job every 10 minutes.
 *
 *  v20.8 (round 6 TR38). Except when the triggers run another build
 *  (triggersRunAnotherBuildV20_8_): a refused call to a web-app deployment
 *  still pinned to this build then leaves the HOME status line alone. */
function clockTriggerOnlyV20_8_(handler, e) {
  armLivenessStartV20_8_('a call to ' + handler);
  // Round 4 TR25: one read of the triggers decides and gives the reason.
  var verdict = triggerEventVerdictV20_8_(handler, e);
  if (verdict.genuine) return '';
  var g = editorOnlyGateV20_8_(handler);
  if (g.allowed) {
    editorOnlyGrantV20_8_(handler, g);
    return '';
  }
  var why = g.why + ' | ' + CLOCK_CALL_REFUSED_TAG_V20_8 + verdict.why;
  var wrote = logClockCallRefusedV20_8_(handler, why);
  accessLogRowV20_8_('EDITOR-ONLY ACTION', g.active, false, why);
  // TR13 (d): the line is computed from 18 SYSTEM LOG alone (liveness, the
  // stored delivery flag, the last form time it already shows), so a forged
  // call cannot put words on it; the 10-minute de-dup bounds the writes.
  // Round 6 TR38: not when the triggers now run another build's Code.gs (this
  // is a web-app deployment still pinned to this one); that build writes it.
  if (wrote && !triggersRunAnotherBuildV20_8_(livenessBuildStampV20_8_())) { try { homeStatusLineV20_8_(); } catch (eH) {} }
  Logger.log(g.msg);
  return g.msg;
}

/** v20.8 (round 6c TR47). Longer than any run of an earlier build that was
 *  still going when this build was pasted can last after this build's start
 *  row (Apps Script stops an execution long before). */
var STRADDLE_MAX_MS_V20_8_ = 30 * 60000;

/** v20.8 (round 6 TR38). READ-ONLY. True when the newest "SCHEDULED JOB
 *  COMPLETED <job> | by its trigger | <build>" row on 18 SYSTEM LOG is of
 *  another build and build `stamp` has a start row older than that row: this
 *  build was live before that build's code ran its triggers, and the triggers
 *  run the latest saved Code.gs, so this execution is a web-app deployment
 *  still pinned to this build (RELEASE step 4 not done). clockTriggerOnlyV20_8_
 *  then leaves the HOME status line to the build the triggers run. False when
 *  this build's own trigger row is the newest, when every start row of this
 *  build is newer than the other build's row (a fresh paste whose runs are
 *  refused still refreshes HOME), when there is no such row, or when 18
 *  cannot be read. Reads from the bottom up, 500 rows at a time.
 *
 *  v20.8 (round 6b TR42): another build's "SCHEDULED JOB COMPLETED <job> |
 *  run by hand, not by its trigger ... | <build>" row counts as that build's
 *  completion too, as it does in livenessScanV20_8_ (TR37): only the owner's
 *  session runs a job without its trigger, and it runs the saved Code.gs. A
 *  pinned build that took such a row as a rollback and started a fresh count
 *  of its own must not write HOME from it. This build's own run-by-hand rows
 *  are passed over (the owner's own run through the pinned web app).
 *
 *  v20.8 (round 6b TR43): "a start row of this build older than that row" is
 *  not enough. A run of an earlier build that was still going when this build
 *  was pasted finishes with that build's code, so its completion row lands
 *  after this build's start row (the straddle livenessScanV20_8_ drops, TR29).
 *  True only when that other build has a start row older than its completion
 *  row and newer than a start row of this build: it started after this build
 *  had started, then completed a job. A fresh paste over a build whose last
 *  run straddled the paste is then false, and its refused runs refresh HOME.
 *
 *  v20.8 (round 6c TR47): also true when that other build has a completion
 *  "by its trigger" (its newest, when the row above is a run by hand) written
 *  more than 30 minutes after a start row of this build
 *  (STRADDLE_MAX_MS_V20_8_). A straddling run started before this
 *  build's start row and Apps Script stops an execution long before 30
 *  minutes, so such a row is the triggers running that build after this build
 *  started. This is the RELEASE step 6 rollback from a later build whose runs
 *  were all refused: the build rolled back to writes no new start row (TR28
 *  passes over the refused build's), and the web app left on the refused build
 *  must leave HOME to it once its trigger completes a job. A run-by-hand row
 *  does not count this way: the owner can also run a job through a web app
 *  pinned to another build. */
function triggersRunAnotherBuildV20_8_(stamp) {
  try {
    var sh = getSheetOrNullV20_1_(TAB.LOG);
    var end = sh ? sh.getLastRow() : 0, other = '', otherStarted = false, otherAt = null;
    while (sh && end >= 5) {
      var start = Math.max(5, end - 499);
      var rows = sh.getRange(start, 1, end - start + 1, 4).getValues();
      for (var i = rows.length - 1; i >= 0; i--) {
        var ev = String(rows[i][2] || '').trim(), parts = String(rows[i][3] || '').split(' | ');
        if (!other && ev === SCHEDULED_JOB_DONE_V20_8 && String(parts[1] || '').trim() === SCHEDULED_JOB_BY_TRIGGER_V20_8) {
          if (String(parts[2] || '').trim() === stamp) return false;
          other = String(parts[2] || '').trim();
          otherAt = parseDateSafeV20_1_(rows[i][0]);   // round 6c TR47: only a trigger row has a time that counts
        } else if (!other && ev === SCHEDULED_JOB_DONE_V20_8 && String(parts[1] || '').trim().indexOf(SCHEDULED_JOB_BY_HAND_V20_8) === 0 &&
                   String(parts[2] || '').trim() !== stamp) {
          other = String(parts[2] || '').trim();   // round 6b TR42: another build's run by hand
        } else if (other && !otherAt && ev === SCHEDULED_JOB_DONE_V20_8 && String(parts[1] || '').trim() === SCHEDULED_JOB_BY_TRIGGER_V20_8 &&
                   String(parts[2] || '').trim() === other) {
          otherAt = parseDateSafeV20_1_(rows[i][0]);   // round 6c TR47: that build's newest trigger row, below its run by hand
        } else if (other && ev === SCHEDULED_JOB_LIVENESS_STARTED_V20_8 && String(parts[0] || '').trim() === other) {
          otherStarted = true;   // round 6b TR43: that build started before that row
        } else if (other && ev === SCHEDULED_JOB_LIVENESS_STARTED_V20_8 && String(parts[0] || '').trim() === stamp) {
          if (otherStarted) return true;
          var startedAt = parseDateSafeV20_1_(rows[i][0]);   // round 6c TR47: no straddle ends this long after it
          if (otherAt && startedAt && otherAt.getTime() - startedAt.getTime() > STRADDLE_MAX_MS_V20_8_) return true;
        }
      }
      end = start - 1;
    }
  } catch (e) {}
  return false;
}

/** The 18 SYSTEM LOG event (WARN) of a refused call to a scheduled job (TR1). */
var CLOCK_CALL_REFUSED_V20_8 = 'CLOCK JOB CALL REFUSED';
/** What the 93 ACCESS LOG DETAIL of such a refusal carries before its reason. */
var CLOCK_CALL_REFUSED_TAG_V20_8 = 'clock call refused: ';
/** The reason a genuine clock trigger would get if the triggerUid check
 *  failed it after a paste (TR13: evidence, never a BLOCKER on its own). */
var CLOCK_CALL_NO_TRIGGER_V20_8 = 'its triggerUid matches no trigger of this project';
/** 18 SYSTEM LOG takes at most one refusal row per job in this window. */
var CLOCK_CALL_REFUSED_WINDOW_MS_V20_8 = 10 * 60000;

/** v20.8 (Phase 3b TR1). Why a call to scheduled job `handler` was not its
 *  trigger: no triggerUid, a triggerUid of another job's trigger, or one that
 *  matches no trigger of this project.
 *  v20.8 (round 4 TR25). The words of triggerEventVerdictV20_8_ ('' for a
 *  genuine event). A caller that also needs the decision takes both from the
 *  verdict, one read, as clockTriggerOnlyV20_8_ and the submit gate do. */
function clockCallRefusalReasonV20_8_(handler, e) {
  return triggerEventVerdictV20_8_(handler, e).why;
}

/** v20.8 (Phase 3b TR1). Writes a refused clock call to 18 SYSTEM LOG at most
 *  once per job every 10 minutes, as doGet does for its error page
 *  (logPortalPageProblemV20_8_): the script cache holds when the job's last
 *  row was written and how many refusals came after it. Those are counted,
 *  not written, and the next row gives the count. 93 ACCESS LOG still has one
 *  row per call. With no cache available it writes every time. Returns true
 *  when it wrote a row. Never throws.
 *  v20.8 (round 6 TR39). A row counts as written only when systemLog_ says
 *  so (it returns false when the row went to Logger: no 18 SYSTEM LOG, or the
 *  write failed). Only then is the 10-minute key set and true returned, as
 *  logPortalPageProblemV20_8_ does since TR33; otherwise the next refused
 *  call tries to write its row again, and clockTriggerOnlyV20_8_ does not
 *  refresh HOME. */
function logClockCallRefusedV20_8_(job, detail) {
  var cache = null, st = null, key = 'SCEMS_CLOCK_CALL_REFUSED_' + job, now = new Date().getTime();
  try {
    cache = CacheService.getScriptCache();
    var raw = cache ? cache.get(key) : null;
    st = raw ? JSON.parse(raw) : null;
  } catch (e) { cache = null; st = null; }
  if (cache && st && now - Number(st.since) < CLOCK_CALL_REFUSED_WINDOW_MS_V20_8) {
    st.n = (Number(st.n) || 0) + 1;
    try { cache.put(key, JSON.stringify(st), 21600); } catch (e2) {}
    return false;
  }
  var held = st ? Number(st.n) || 0 : 0;
  var wrote = false;
  try {
    wrote = systemLog_('WARN', CLOCK_CALL_REFUSED_V20_8, detail + ' | ' +
      (held ? held + ' more refused call(s) to ' + job + ' came within 10 minutes of the previous row and were counted here, not written'
            : 'further refused calls to ' + job + ' in the next 10 minutes are counted on the next row, not written') +
      '; 93 ACCESS LOG has one row per call. The job did not run for this call. Whether its scheduled runs ' +
      'complete is shown by the liveness check (HOME status line, health check).') === true;
  } catch (e3) { wrote = false; }
  try { if (cache && wrote) cache.put(key, JSON.stringify({ since: now, n: 0 }), 21600); } catch (e4) {}   // round 6 TR39
  return wrote;
}

/* ---------------------------------------------------------------- *
 *  v20.8 (Phase 3b TR1). Scheduled-job liveness
 * ---------------------------------------------------------------- */

/** How often each scheduled job must complete from its own trigger
 *  (installTriggers): daily at 07:00, Mondays (05:00 to 09:00), and the 1st of
 *  the month. A job is overdue when it has not completed within its interval
 *  plus the margin. */
var SCHEDULED_JOBS_V20_8 = [
  { job: 'dailyChecks', everyHours: 24, marginHours: 6 },
  { job: 'systemHeartbeat', everyHours: 168, marginHours: 12 },
  { job: 'weeklyRollup', everyHours: 168, marginHours: 12 },
  { job: 'traineeStatusCards', everyHours: 168, marginHours: 12 },
  { job: 'supervisorDigest', everyHours: 168, marginHours: 12 },
  { job: 'monthlySnapshot', everyHours: 744, marginHours: 48 }
];
/** The 18 SYSTEM LOG event (INFO) each scheduled job writes when it completes. */
var SCHEDULED_JOB_DONE_V20_8 = 'SCHEDULED JOB COMPLETED';
/** Its DETAIL's second part when the job's own trigger fired it. Only those
 *  rows count for liveness; a run by hand says so and does not count. */
var SCHEDULED_JOB_BY_TRIGGER_V20_8 = 'by its trigger';
/** v20.8 (round 6 TR37). How that second part starts when the job was run
 *  without its trigger (scheduledJobDoneV20_8_): only a session of the owner
 *  gets a job past clockTriggerOnlyV20_8_ that way (editorOnlyGateV20_8_; a
 *  web visitor is refused before the job runs). Such a row never counts for
 *  liveness. */
var SCHEDULED_JOB_BY_HAND_V20_8 = 'run by hand, not by its trigger';
/** Written once per build (TR13): one start row (rarely two; the earliest
 *  counts), at the first execution of a new Code.gs
 *  (armLivenessStartV20_8_), with the DETAIL 'build <SCEMS_BUILD> | ...':
 *  liveness is counted from here, so a new Code.gs is not reported overdue
 *  before its jobs have had their first chance, and a start row of an
 *  earlier build never counts.
 *  v20.8 (round 4 TR21). Each return of a build gets its own window. When a
 *  start row of another build is newer than this build's newest start row,
 *  another Code.gs ran in between (a later build rolled back to this one):
 *  the next execution of this build writes a new start row, and only this
 *  build's rows after it count. v20.8 (round 5 TR28): only when that other
 *  build also completed a scheduled job by its own trigger after its start
 *  row; a start row alone can come from a web-app deployment pinned to
 *  another build (livenessScanV20_8_). The deployed v20.7.1 writes no row that
 *  identifies it, so a re-paste of this same build after a rollback to it is
 *  marked by hand: restartLivenessAfterRollbackV20_8 writes a start row
 *  whose second part is LIVENESS_RESTART_V20_8, and only rows after it count. */
var SCHEDULED_JOB_LIVENESS_STARTED_V20_8 = 'SCHEDULED JOB LIVENESS STARTED';
/** v20.8 (round 4 TR21). The second part of the start row that
 *  restartLivenessAfterRollbackV20_8 writes. The window starts there. */
var LIVENESS_RESTART_V20_8 = 're-paste after rollback';
/** The script property holding the build stamp whose start row is already on
 *  18 SYSTEM LOG, so an execution need not read the log to know (TR13). */
var LIVENESS_STARTED_PROP_V20_8 = 'SCEMS_LIVENESS_STARTED_BUILD';
/** v20.8 (round 4 TR26). What the health check and the skill matrix rebuild
 *  preview say they may write: the first execution of a build, which can be
 *  either of them, writes its liveness start row and sets the property. */
var LIVENESS_WRITE_EXCEPTION_V20_8 = 'except one liveness start row and one script property (' +
  LIVENESS_STARTED_PROP_V20_8 + ') per build';
/** What the HOME status line and the health check tell the operator.
 *  v20.8 (Phase 3b TR15): look, do not change; changing the triggers is not
 *  the operator's call. The same advice closes the health check's
 *  missing-trigger and unbound-form lines. No final full stop: the HOME line
 *  ends with it, the health check adds one. */
var SCHEDULED_JOB_LIVENESS_ADVICE_V20_8 = 'Look at Triggers (do not change them) and tell the Training Division; ' +
  'during a release, roll back as RELEASE.md says (repairAllTriggersNow is an owner decision)';

/** v20.8 (Phase 3b TR1). The last statement of every scheduled job: one INFO
 *  "SCHEDULED JOB COMPLETED" row on 18 SYSTEM LOG, "<job> | by its trigger"
 *  when its own clock trigger fired it (triggerEventIsGenuineV20_8_), else
 *  "<job> | run by hand, not by its trigger". A job that throws or stops
 *  early writes none. Never throws.
 *  v20.8 (Phase 3b TR14). The third part is the build stamp
 *  ('build <SCEMS_BUILD>'): "<job> | by its trigger | build <stamp>[ | note]".
 *  Liveness counts only rows of the current build: rows of another build, or
 *  of builds before TR14 (which have no stamp), never count.
 *  v20.8 (round 4 TR21). Nor do this build's own rows from before its current
 *  window: an unchanged Code.gs has the same stamp, so after a rollback the
 *  window restarts at a later build's start row (a later build rolled back to
 *  this one) or at the row restartLivenessAfterRollbackV20_8 writes (this
 *  Code.gs pasted again after a rollback to v20.7.1). */
function scheduledJobDoneV20_8_(job, e, note) {
  var how = SCHEDULED_JOB_BY_TRIGGER_V20_8;
  try { if (!triggerEventIsGenuineV20_8_(job, e)) how = 'run by hand, not by its trigger (not counted for liveness)'; }
  catch (err) { how = 'run by hand, not by its trigger (not counted for liveness)'; }
  try {
    systemLog_('INFO', SCHEDULED_JOB_DONE_V20_8, job + ' | ' + how + ' | ' + livenessBuildStampV20_8_() + (note ? ' | ' + note : ''));
  } catch (e2) {}
}

/** v20.8 (Phase 3b TR13). 'build <SCEMS_BUILD>', or 'build (none)' when
 *  Code.gs was not built by tools/build-tracker.js. The liveness start row
 *  carries it, and only the current build's start row counts. */
function livenessBuildStampV20_8_() {
  return 'build ' + ((typeof SCEMS_BUILD === 'string' && SCEMS_BUILD) ? SCEMS_BUILD : '(none)');
}

/** Date and time for the liveness lines, in the programme's time zone. */
function livenessWhenV20_8_(d) {
  try { return Utilities.formatDate(d, Session.getScriptTimeZone() || 'America/New_York', 'yyyy-MM-dd HH:mm'); }
  catch (e) { return String(d); }
}

/** v20.8 (Phase 3b TR13). Arms liveness for this build. Every execution of a
 *  new Code.gs calls it: each scheduled job on entry (clockTriggerOnlyV20_8_,
 *  whether the call then runs or is refused), onOpen, the health check, the
 *  skill matrix rebuild preview and the HOME status line. The first of them
 *  writes the build's INFO "SCHEDULED JOB LIVENESS STARTED" row
 *  ('build <stamp> | ...'): one start row (rarely two; the earliest counts:
 *  two first executions that overlap, with no lock so that a job's own lock
 *  is never touched, can both write one). After that the script property
 *  says it is there and nothing is read or written. `recheck` reads the log
 *  even when the property says so (the HOME line and the health check, when
 *  they find no start row). Returns true when it wrote the row. Never throws.
 *  v20.8 (round 4 TR21). After a later build was rolled back to this one,
 *  the property names the later build, so the next execution reads the log,
 *  finds the later build's start row newer than this build's (and, round 5
 *  TR28, a completion by its own trigger of that build after it), and writes
 *  a new start row ('first run of this Code.gs since another build started
 *  <when> ...'): this build's earlier rows no longer count.
 *  v20.8 (round 6 TR38). onOpen calls it only on a real open, with the
 *  spreadsheet UI; a google.script.run call to onOpen arms nothing. (TR37: a
 *  run of the later build's job by hand counts like one by its trigger.) */
function armLivenessStartV20_8_(source, recheck) {
  try {
    var stamp = livenessBuildStampV20_8_(), props = null;
    try { props = PropertiesService.getScriptProperties(); } catch (e0) { props = null; }
    if (!recheck && props) {
      try { if (props.getProperty(LIVENESS_STARTED_PROP_V20_8) === stamp) return false; } catch (e1) {}
    }
    var sh = getSheetOrNullV20_1_(TAB.LOG);
    if (!sh) return false;
    // TR21: this build is armed when its current window has a start row (or,
    // as scheduledJobLivenessV20_8_ reads it, a completion row). A start row of
    // another build newer than all of this build's closes the old window.
    // TR29: after such an interruption only a start row of this build counts;
    // the scan drops this build's completions below it, so earliestDone is null.
    var sc = livenessScanV20_8_(sh, stamp);
    var have = !!(sc.startedAt || sc.earliestDone);
    if (!have) {
      systemLog_('INFO', SCHEDULED_JOB_LIVENESS_STARTED_V20_8, stamp + ' | ' +
        (sc.interruptedAt
          ? 'first run of this Code.gs since another build started ' + livenessWhenV20_8_(sc.interruptedAt) + ' (' +
            String(source || 'an execution') + '). Rows of this build from before that do not count. '
          : 'first run of this Code.gs seen (' + String(source || 'an execution') + '). ') +
        livenessWindowsTextV20_8_());
    }
    if (props) { try { props.setProperty(LIVENESS_STARTED_PROP_V20_8, stamp); } catch (e2) {} }
    return !have;
  } catch (err) { return false; }
}

/** v20.8 (round 4 TR21). EDITOR-ONLY. Run once, from the script editor (Run)
 *  or the spreadsheet, right after pasting this same Code.gs again following
 *  a rollback to v20.7.1. That release writes nothing to 18 SYSTEM LOG that
 *  identifies it, so without this row the liveness check would count this
 *  build's start and completion rows from before the rollback and report
 *  every job whose last such row is older than its window as NOT COMPLETING.
 *  It writes one INFO "SCHEDULED JOB LIVENESS STARTED" row,
 *  'build <SCEMS_BUILD> | re-paste after rollback (...)', and sets the script
 *  property SCEMS_LIVENESS_STARTED_BUILD to this build. Liveness then counts
 *  from that row only: a job that does not complete from its own trigger
 *  within its interval plus a margin from now is still reported. It changes
 *  no trigger, form, mail setting or other row. v20.8 (round 5 TR30): it then
 *  rewrites the HOME status line (homeStatusLineV20_8_: H3:J3 only, from the
 *  log as it now is), so a BLOCKER that line showed before the restart goes. A rollback from a later v20.8
 *  build to this one needs no such step: once the later build has completed a
 *  scheduled job by its own trigger (TR28) or by hand (round 6 TR37), its
 *  start row marks it; before that, this build's window goes on, and a job
 *  that has not completed in it is still reported.
 *  v20.8 (round 6 TR39): when the start row cannot be written (systemLog_
 *  returns false: the write to 18 SYSTEM LOG failed), it says so ('LIVENESS
 *  NOT RESTARTED : the row could not be written to 18 SYSTEM LOG. Nothing was
 *  changed.'), and neither sets the property nor rewrites HOME. */
function restartLivenessAfterRollbackV20_8() {
  var deny8 = editorOnlyV20_8_('restartLivenessAfterRollbackV20_8'); if (deny8) return deny8;
  var stamp = livenessBuildStampV20_8_(), msg;
  var sh = getSheetOrNullV20_1_(TAB.LOG);
  if (!sh) {
    msg = 'LIVENESS NOT RESTARTED : ' + TAB.LOG + ' was not found. Nothing was written.';
  } else if (systemLog_('INFO', SCHEDULED_JOB_LIVENESS_STARTED_V20_8, stamp + ' | ' + LIVENESS_RESTART_V20_8 +
      ' (restartLivenessAfterRollbackV20_8). Rows of this build from before this row do not count. ' +
      livenessWindowsTextV20_8_()) !== true) {
    // v20.8 (round 6 TR39): the row went to Logger (the write to 18 failed): no property, no HOME rewrite.
    msg = 'LIVENESS NOT RESTARTED : the row could not be written to ' + TAB.LOG + '. Nothing was changed.';
  } else {
    try { PropertiesService.getScriptProperties().setProperty(LIVENESS_STARTED_PROP_V20_8, stamp); } catch (eP) {}
    // v20.8 (round 5 TR30): an onOpen or a form submission of the re-pasted
    // code may already have put a BLOCKER on the HOME status line (H3:J3).
    // Rewrite that line, and nothing else on HOME, from the log as it now is.
    var home = '';
    try { home = homeStatusLineV20_8_(); } catch (eH) { home = ''; }
    msg = 'LIVENESS RESTARTED : ' + stamp + '\n\n' +
      'One INFO "' + SCHEDULED_JOB_LIVENESS_STARTED_V20_8 + '" row (' + LIVENESS_RESTART_V20_8 + ') was written to ' +
      TAB.LOG + '. Liveness counts from now: each scheduled job must complete from its own trigger within its ' +
      'interval plus a margin, or the HOME status line and the health check report it. ' +
      (home ? 'The HOME status line was rewritten from it (that line only). ' : '') + 'No trigger was changed.';
  }
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (eU) {}
  return msg;
}

/** The rest of every liveness start row: what liveness counts from it. */
function livenessWindowsTextV20_8_() {
  return 'Liveness counts from here: each scheduled job must complete from its own trigger within its interval plus a ' +
    'margin (' + SCHEDULED_JOBS_V20_8.map(function (j) { return j.job + ' ' + j.everyHours + '+' + j.marginHours + ' h'; }).join(', ') +
    '), or the HOME status line and the health check report it.';
}

/** v20.8 (Phase 3b TR13). READ-ONLY. Reads 18 SYSTEM LOG from the bottom up,
 *  500 rows at a time, and stops after the chunk that holds the start row of
 *  build `stamp` (everything above it is older), or once every job has a
 *  completion. Collects the earliest start row of that build, the latest
 *  "SCHEDULED JOB COMPLETED <job> | by its trigger | <stamp>" row per job
 *  (TR14: a row of another build, or with no stamp, never counts), the
 *  earliest such row, and per job the latest refused call whose triggerUid
 *  matches no trigger of this project.
 *  v20.8 (round 4 TR21). Only the build's current window counts. Going up
 *  from the bottom, the window ends at this build's newest start row (and an
 *  earlier one of the same build in that chunk, before any boundary: the
 *  earliest counts). A boundary stops the scan: a start row of another build
 *  (or an unstamped one), and this build's own restart row
 *  (LIVENESS_RESTART_V20_8), which is itself the window's start. Rows above
 *  this build's newest start row are not collected. When a start row of
 *  another build comes before any start row of this build, `interruptedAt`
 *  is its time and this build has no window yet (startedAt null): rows of
 *  this build from before it never count.
 *  v20.8 (round 5 TR28). Before this build's window start is found, a start
 *  row of another build interrupts only when that build also wrote a
 *  "SCHEDULED JOB COMPLETED <job> | by its trigger | <that build>" row after
 *  it. Only a genuine trigger writes that row, and the triggers run the
 *  latest saved Code.gs, so it proves that build replaced this one. A start
 *  row alone proves only that some other code ran: a web-app deployment
 *  pinned to another build writes one whenever anyone calls its onOpen or a
 *  scheduled job's name through google.script.run. Such a row is passed over,
 *  and this build's window, and every completion in it, still counts. Once
 *  this build's window start is found, any other build's start row ends the
 *  scan, as before.
 *  v20.8 (round 6 TR37). A "SCHEDULED JOB COMPLETED <job> | run by hand, not
 *  by its trigger ... | <that build>" row after it makes it an interruption
 *  too: a job runs without its trigger only in a session of the owner
 *  (clockTriggerOnlyV20_8_ refuses a web visitor before the job runs), and
 *  from the script editor or the spreadsheet that runs the saved Code.gs.
 *  (The owner calling a job's name through a web-app deployment pinned to
 *  another version would run that version; this build's window then restarts
 *  early, which can only delay a BLOCKER, never raise one.) This covers
 *  RELEASE step 6's rollback of a later build whose jobs wrote only such rows. A
 *  later build whose runs were all refused wrote no completion row: its start
 *  row still does not interrupt, and this build's count goes on (those jobs
 *  really did not run).
 *  v20.8 (round 5 TR29). The window starts only at a start row of this build
 *  written after the latest interruption. When the scan ends at an
 *  interruption with no such row (startedAt null), the completions of this
 *  build collected below it are dropped (lastByJob, earliestDone): such a
 *  row comes from a run of this build that was still going when the other
 *  build took over (Apps Script finishes a run with the code it started
 *  with). It neither starts nor fills a window, so this build's next
 *  execution writes the new start row (armLivenessStartV20_8_). */
function livenessScanV20_8_(sh, stamp) {
  var out = { startedAt: null, lastByJob: Object.create(null), earliestDone: null, refusedByJob: Object.create(null),
              interruptedAt: null, restartedAt: null };
  var jobs = SCHEDULED_JOBS_V20_8.map(function (j) { return j.job; });
  var found = 0, end = sh ? sh.getLastRow() : 0, stop = false, otherRan = Object.create(null);
  while (sh && end >= 5 && found < jobs.length && !stop) {
    var start = Math.max(5, end - 499);
    var rows = sh.getRange(start, 1, end - start + 1, 4).getValues();
    for (var i = rows.length - 1; i >= 0 && !stop; i--) {
      var ev = String(rows[i][2] || '').trim();
      if (ev !== SCHEDULED_JOB_DONE_V20_8 && ev !== SCHEDULED_JOB_LIVENESS_STARTED_V20_8 && ev !== CLOCK_CALL_REFUSED_V20_8) continue;
      var when = parseDateSafeV20_1_(rows[i][0]);
      if (!when) continue;
      var parts = String(rows[i][3] || '').split(' | ');
      var head = String(parts[0] || '').trim();
      if (ev === SCHEDULED_JOB_LIVENESS_STARTED_V20_8) {
        if (head !== stamp) {                                                   // TR21: another build ran
          if (!out.startedAt && !otherRan[head]) continue;                      // TR28: it never ran a job by its trigger
          if (!out.startedAt) out.interruptedAt = when;
          stop = true;
          continue;
        }
        if (!out.startedAt || when < out.startedAt) out.startedAt = when;
        if (String(parts[1] || '').trim().indexOf(LIVENESS_RESTART_V20_8) === 0) {   // TR21: re-paste marked by hand
          out.restartedAt = when;
          stop = true;
        }
        continue;
      }
      if (out.startedAt) continue;                                              // TR21: before the window
      if (jobs.indexOf(head) < 0) continue;
      if (ev === CLOCK_CALL_REFUSED_V20_8) {
        if (!out.refusedByJob[head] && String(rows[i][3] || '').indexOf(CLOCK_CALL_REFUSED_TAG_V20_8 + CLOCK_CALL_NO_TRIGGER_V20_8) >= 0) {
          out.refusedByJob[head] = when;
        }
        continue;
      }
      if (String(parts[1] || '').trim().indexOf(SCHEDULED_JOB_BY_HAND_V20_8) === 0 &&
          String(parts[2] || '').trim() !== stamp) {                               // round 6 TR37
        otherRan[String(parts[2] || '').trim()] = true;
        continue;
      }
      if (String(parts[1] || '').trim() !== SCHEDULED_JOB_BY_TRIGGER_V20_8) continue;
      if (String(parts[2] || '').trim() !== stamp) {                               // TR14
        otherRan[String(parts[2] || '').trim()] = true;                            // TR28
        continue;
      }
      if (!out.earliestDone || when < out.earliestDone) out.earliestDone = when;
      if (!out.lastByJob[head]) { out.lastByJob[head] = when; found++; }
    }
    if (out.startedAt) break;
    end = start - 1;
  }
  if (out.interruptedAt && !out.startedAt) {                                     // TR29
    out.lastByJob = Object.create(null);
    out.earliestDone = null;
  }
  return out;
}

/** v20.8 (Phase 3b TR1, TR13, TR14). READ-ONLY unless `arm`. A job is
 *  overdue when its last completion by its own trigger in this build, or
 *  this build's liveness start if it has none, is older than its interval
 *  plus margin. Only the current
 *  build's start row counts (TR13). With no such row and `arm`, it arms
 *  liveness now (armLivenessStartV20_8_, naming `source`). A refused call
 *  whose triggerUid matches no trigger of this project, after the job's
 *  last completion (or this build's start), is reported as `refusedAt`:
 *  evidence for a WARN, never a BLOCKER on its own, since anyone can send
 *  one; the BLOCKER still comes only from the interval plus margin.
 *  Returns { started, startedAt, justStarted, jobs: [{ job, everyHours,
 *  marginHours, last, overdue, dueBy, refusedAt }], overdue: [the overdue
 *  entries] }. */
function scheduledJobLivenessV20_8_(arm, source) {
  var now = new Date().getTime();
  var sh = getSheetOrNullV20_1_(TAB.LOG);
  var sc = livenessScanV20_8_(sh, livenessBuildStampV20_8_());
  var startedAt = sc.startedAt || sc.earliestDone, justStarted = false;
  if (!startedAt && arm && sh) {
    if (armLivenessStartV20_8_(source || 'the HOME status line', true)) { startedAt = new Date(now); justStarted = true; }
  }
  var out = SCHEDULED_JOBS_V20_8.map(function (j) {
    var last = sc.lastByJob[j.job] || null;
    var from = last || startedAt;
    var span = (j.everyHours + j.marginHours) * 3600000;
    var overdue = !!from && now - from.getTime() > span;
    var ref = sc.refusedByJob[j.job] || null;
    if (ref && from && ref.getTime() < from.getTime()) ref = null;
    return { job: j.job, everyHours: j.everyHours, marginHours: j.marginHours, last: last, overdue: overdue,
             dueBy: from ? new Date(from.getTime() + span) : null, refusedAt: ref };
  });
  return { started: !!startedAt, startedAt: startedAt, justStarted: justStarted, jobs: out,
           overdue: out.filter(function (j) { return j.overdue; }) };
}

/** v20.8 (Phase 3b TR1). READ-ONLY. Refused calls to scheduled jobs in the
 *  last `hours` (default 48), from 93 ACCESS LOG (one row per call):
 *  { total, byJob: [{ job, count }] }. For the health check's information
 *  section; a refusal never raises a BLOCKER. */
function recentClockCallRefusalsV20_8_(hours) {
  var out = { total: 0, byJob: [] }, seen = Object.create(null);
  var t = readTableV20_1_(TAB.ACCESS, 4);
  if (!t.ok) return out;
  var cT = t.col['TIMESTAMP'], cK = t.col['KIND'], cA = t.col['AUTHORIZED'], cD = t.col['DETAIL'];
  if (cT === undefined || cD === undefined) return out;
  var cutoff = new Date().getTime() - (hours || 48) * 3600000;
  t.rows.forEach(function (r) {
    var d = String(r[cD] || '');
    if (d.indexOf(' | ' + CLOCK_CALL_REFUSED_TAG_V20_8) < 0) return;
    if (cK !== undefined && String(r[cK] || '').trim() !== 'EDITOR-ONLY ACTION') return;
    if (cA !== undefined && String(r[cA] || '').trim().toUpperCase() !== 'NO') return;
    var when = parseDateSafeV20_1_(r[cT]);
    if (!when || when.getTime() < cutoff) return;
    var job = d.split(' | ')[0].trim() || '(job not named)';
    if (!seen[job]) { seen[job] = { job: job, count: 0 }; out.byJob.push(seen[job]); }
    seen[job].count++; out.total++;
  });
  return out;
}

/** v20.8 (TRK-SEC). First statement of the form-submit and edit handlers
 *  (onHubFormSubmit, onSkillsGridSubmitV20, onHandoverSubmitV19,
 *  onSheetEdit). Passes an event that carries a platform object (a Range, a
 *  FormResponse): google.script.run can only send plain data, never an
 *  object with methods, so such an event came from the platform or from this
 *  project's own replay tools (which are themselves editor-only). Otherwise
 *  the same rule as the clock jobs: a verified triggerUid, or editorOnlyV20_8_. */
function eventTriggerOnlyV20_8_(handler, e) {
  if (e && typeof e === 'object') {
    if (e.range && typeof e.range.getSheet === 'function') return '';
    if (e.response && typeof e.response.getItemResponses === 'function') return '';
  }
  if (triggerEventIsGenuineV20_8_(handler, e)) return '';
  return editorOnlyV20_8_(handler);
}

/** Resolves who is acting. Returns { email, tier, verified, note }.
 *  email is '' only when nothing could identify the session at all.
 *  v20.8: the attested tiers are not consulted outside a spreadsheet UI or
 *  a genuine trigger, so a web request can never resolve to the owner. */
function identityV20_2_() {
  var e1 = '';
  try { e1 = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase(); } catch (e) {}
  if (e1) {
    return { email: e1, tier: 'ACTIVE', verified: true, note: '' };
  }

  if (!attestedTiersAllowedV20_8_()) {
    return { email: '', tier: '', verified: false,
      note: 'the platform named nobody, and this is not a spreadsheet menu or a trigger ' +
            '(for example a web-app request), so the script owner is not used as the actor' };
  }

  var e2 = '';
  try { e2 = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase(); } catch (e) {}
  if (e2) {
    return { email: e2, tier: 'EFFECTIVE', verified: false,
      note: 'the account this script runs as, not confirmed as the person at the keyboard' };
  }

  var e3 = '';
  try {
    e3 = String(PropertiesService.getScriptProperties()
      .getProperty(OPERATOR_PROP_V20_2) || '').trim().toLowerCase();
  } catch (e) {}
  if (e3 && isValidEmailV20_1_(e3)) {
    return { email: e3, tier: 'OPERATOR', verified: false,
      note: 'the configured operator account; the platform named nobody' };
  }

  return { email: '', tier: '', verified: false,
    note: 'the platform named nobody and no operator account is configured' };
}

/** The label stamped beside a decider on a permanent record. Empty when the
 *  identity was actually verified, so clean records stay clean. */
function identityStampV20_2_(id) {
  if (!id || !id.email) return ' [IDENTITY UNKNOWN]';
  if (id.verified) return '';
  return ' [IDENTITY ' + id.tier + ', ATTESTED]';
}

/** Declares the account that may operate this system when Google will not
 *  name the session. Run once, from the script editor, by the person who
 *  owns the script.
 *
 *  This is the consumer-account accommodation, and it is narrower than it
 *  looks: it names ONE address, it is stored in script properties where no
 *  sheet or form can reach it, every use of it is logged, and every record
 *  written under it carries [IDENTITY OPERATOR, ATTESTED] permanently. It
 *  does not restore the v20.1 hole, which let anyone who typed "Medical
 *  Director" into a cell sign off a clinical competency. */
function setOperatorAccountV20_2(email) {
  var deny8 = editorOnlyV20_8_('setOperatorAccountV20_2'); if (deny8) return deny8;
  var e = String(email || '').trim().toLowerCase();
  if (!e) {
    var cur = PropertiesService.getScriptProperties().getProperty(OPERATOR_PROP_V20_2) || '(none)';
    var m0 = 'Operator account is currently: ' + cur +
      '\n\nTo set it:  setOperatorAccountV20_2("you@example.com")' +
      '\nTo clear it: setOperatorAccountV20_2("CLEAR")';
    Logger.log(m0); return m0;
  }
  if (e === 'clear') {
    PropertiesService.getScriptProperties().deleteProperty(OPERATOR_PROP_V20_2);
    systemLog_('WARN', 'OPERATOR ACCOUNT CLEARED', 'fallback identity removed');
    var m1 = 'Operator account cleared. If Google does not name the session, every ' +
             'gated action will now refuse.';
    Logger.log(m1); return m1;
  }
  if (!isValidEmailV20_1_(e)) {
    var m2 = 'Refused: "' + email + '" is not a valid email address. Nothing was set.';
    Logger.log(m2); return m2;
  }
  PropertiesService.getScriptProperties().setProperty(OPERATOR_PROP_V20_2, e);
  systemLog_('WARN', 'OPERATOR ACCOUNT SET', e);
  var msg = 'Operator account set to ' + e + '.\n\n' +
    'This is used ONLY when Google will not name the session. Every record ' +
    'written that way is stamped [IDENTITY OPERATOR, ATTESTED] permanently, ' +
    'and every use is logged to 93 ACCESS LOG.\n\n' +
    'It is an accommodation for consumer Google accounts, not a substitute ' +
    'for Workspace accounts. The health check will keep saying so.';
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e2) {}
  return msg;
}

/** Which roles may perform which action. Anything not listed is director-only
 *  by default, so a new action fails closed rather than open. */
var ACTION_ROLES_V20_2 = Object.freeze({
  'ADVANCE TRAINEE':        ['PROGRAM_DIRECTOR', 'TRAINING_DIVISION'],
  'CLOSE TRAINEE':          ['PROGRAM_DIRECTOR', 'TRAINING_DIVISION'],
  'WORK QUEUE':             ['PROGRAM_DIRECTOR', 'TRAINING_DIVISION', 'MEDICAL_DIRECTOR'],
  'RECORD WITNESSED SKILL': ['PROGRAM_DIRECTOR', 'TRAINING_DIVISION', 'MEDICAL_DIRECTOR'],
  'ACCEPT AUDIT FLAG':      ['PROGRAM_DIRECTOR', 'TRAINING_DIVISION', 'MEDICAL_DIRECTOR'],
  'CHANGE DELIVERY MODE':   ['PROGRAM_DIRECTOR', 'TRAINING_DIVISION'],
  'READ PROGRAM REPORT':    ['PROGRAM_DIRECTOR', 'TRAINING_DIVISION', 'COMMAND', 'MEDICAL_DIRECTOR'],
  'RUN BACKUP':             ['PROGRAM_DIRECTOR', 'TRAINING_DIVISION'],
  'PROTECT RECORD TABS':    ['PROGRAM_DIRECTOR', 'TRAINING_DIVISION'],
  'DELETE TEST ROWS':       ['PROGRAM_DIRECTOR']
});

/** One line saying where alerts are going right now. Read-only. */
function deliveryModeBannerV20_8_() {
  var stored = '(unreadable)';
  try { stored = PropertiesService.getScriptProperties().getProperty(LIVE_FLAG_KEY) || '(never set)'; } catch (e) {}
  if (isTestMode_()) {
    return '*** DELIVERY MODE : TEST *** Every alert, digest and status card goes ONLY to ' +
      CONFIG.TEST_INBOX + '. Nobody else receives anything (stored flag: ' + stored + '). ' +
      'Whether to go live is a leadership decision; this check does not change it.';
  }
  return 'DELIVERY MODE : LIVE. Alerts go to the real recipients (stored flag: ' + stored + ').';
}

/** v20.8 (A-R10). The HOME status line (H3:J3) leads with the delivery mode
 *  and keeps the "LAST FORM RECEIVED" text it already showed (or the one
 *  passed in). The mode is READ here, never changed. Returns the line, or ''
 *  when there is no HOME tab. */
function homeStatusLineV20_8_(lastForm) {
  var home = getSheetOrNullV20_1_('HOME');
  if (!home) return '';
  var cell = home.getRange('H3:J3');
  var was = lastForm;
  if (was === undefined) { try { was = String(cell.getValue() || ''); } catch (e) { was = ''; } }
  var m = String(was || '').match(/LAST FORM RECEIVED : .*$/);
  // v20.8 (Phase 3b TR1): a scheduled job that has not completed from its own
  // trigger within its interval plus a margin leads the line (liveness). A
  // refused call to a job never does: anyone can send one. TR13: like every
  // execution of a new build, it arms liveness if nothing has yet.
  var late = [];
  try { late = scheduledJobLivenessV20_8_(true, 'the HOME status line').overdue.map(function (r) { return r.job; }); } catch (e) {}
  var line = (late.length
      ? 'BLOCKER : SCHEDULED JOB NOT COMPLETING (' + late.join(', ') + ') : ' + SCHEDULED_JOB_LIVENESS_ADVICE_V20_8 + '   |   '
      : '') +
    (isTestMode_() ? 'DELIVERY : TEST MODE (test inbox only)' : 'DELIVERY : LIVE') +
    '   |   ' + (m ? m[0] : 'LAST FORM RECEIVED : none yet');
  cell.setValue(line);
  return line;
}

/** Writes one row to the access log, and always to the system log. The access
 *  log may not exist before migration; that must never lose the entry. */
function logAccessV20_2_(action, email, authorized, detail) {
  systemLog_(authorized ? 'INFO' : 'WARN',
    'ACCESS ' + (authorized ? 'GRANTED' : 'REFUSED'),
    action + ' | ' + (email || '(unidentified)') + ' | ' + String(detail || '').slice(0, 300));
  accessLogRowV20_8_(action, email, authorized, detail);
}

/** v20.8 (D13). One row on 93 ACCESS LOG, the shape every grant and denial
 *  there has. Never throws: callers have already written the same event to
 *  18 SYSTEM LOG, which holds it when the access log is not there yet. */
function accessLogRowV20_8_(action, email, authorized, detail) {
  try {
    appendRowsHeaderMappedV20_1_(TAB.ACCESS, 4, [{
      'ACCESS ID': newIdV20_1_('AC'), 'TIMESTAMP': new Date(), 'KIND': action,
      'REQUESTED BY': email || '(unidentified)', 'VERIFIED EMAIL': email || '(none)',
      'AUTHORIZED': authorized ? 'YES' : 'NO', 'SUBJECT': '', 'DELIVERED TO': '',
      'REASON': '', 'DETAIL': String(detail || '').slice(0, 400)
    }], ['ACCESS ID']);
  } catch (e) { /* the system log already holds it */ }
}

/** THE GATE. Returns { ok, actor, email, message }.
 *
 *  Refuses outright when the platform cannot identify the session. There is
 *  deliberately no fallback to a typed name: a record that cannot say who
 *  made it is worse than an operator who is briefly locked out. When this
 *  refuses on a consumer Google account, that is the Workspace move becoming
 *  urgent rather than optional — the message says so. */
function requireActorV20_2_(action, allowedRoles) {
  var act = String(action || '').toUpperCase();
  var roles = allowedRoles || ACTION_ROLES_V20_2[act] || ['PROGRAM_DIRECTOR'];
  var id = identityV20_2_();
  var email = id.email;
  var out = { ok: false, actor: null, email: email, identity: id, message: '' };

  if (!email) {
    out.message =
      'REFUSED : ' + act + '\n\n' +
      'Nothing identifies who is running this, so the action could not be\n' +
      'attributed to anyone. Nothing was written.\n\n' +
      'Google names the session on Workspace accounts. On a consumer account\n' +
      'it often will not, and this script has no operator account configured\n' +
      'either.\n\n' +
      'FIX: open the script editor and run\n' +
      '     setOperatorAccountV20_2("' + (CONFIG.TCO_EMAIL || 'you@example.com') + '")\n' +
      'once. Records written that way are permanently stamped\n' +
      '[IDENTITY OPERATOR, ATTESTED].\n\n' +
      'Earlier versions instead read whatever name was typed into the\n' +
      'DECIDED BY cell. That is what produced sign-offs credited to people\n' +
      'who never made them, and it is not coming back.';
    logAccessV20_2_(act, '', false, 'no identity at any tier');
    return out;
  }

  var actor = resolveAuthorizedActorV20_1_(email);
  var granted = actor.ok && roles.some(function (r) { return actor.roles.indexOf(r) >= 0; });
  out.actor = actor;
  if (!granted) {
    out.message =
      'REFUSED : ' + act + '\n\n' +
      'Signed in as ' + email + '  [' + id.tier + (id.verified ? '' : ', attested') + ']\n' +
      'Roles held  : ' + (actor.roles.length ? actor.roles.join(', ') : 'none') + '\n' +
      'Roles needed: ' + roles.join(', ') + '\n\n' +
      'Nothing was written. If this is wrong, the fix is on 22 FTO ROSTER or\n' +
      '90 PERSON REGISTRY, not here.';
    logAccessV20_2_(act, email, false, 'held [' + actor.roles.join(',') + '] needed [' + roles.join(',') + ']');
    return out;
  }

  out.ok = true;
  logAccessV20_2_(act, email, true,
    'roles [' + actor.roles.join(',') + '] | identity ' + id.tier +
    (id.verified ? ' (verified)' : ' (attested: ' + id.note + ')'));
  return out;
}

/** Returns '' when the action is allowed, or the refusal message (already
 *  logged and shown) when it is not. Lets a string-returning function refuse
 *  with `var deny = denyV20_2_('X'); if (deny) return deny;`. */
function denyV20_2_(action, allowedRoles) {
  var g = requireActorV20_2_(action, allowedRoles);
  if (g.ok) return '';
  Logger.log(g.message);
  try { SpreadsheetApp.getUi().alert(g.message); } catch (e) {}
  return g.message;
}

/** Gate helper for the menu flows: refuses, tells the operator why, returns
 *  false. Callers do `if (!gateV20_2_('WORK QUEUE')) return;`. */
function gateV20_2_(action, allowedRoles) {
  var g = requireActorV20_2_(action, allowedRoles);
  if (!g.ok) {
    Logger.log(g.message);
    try { SpreadsheetApp.getUi().alert(g.message); } catch (e) {}
    return false;
  }
  return true;
}

/** The identity to stamp on a record, or '' when unknown. Never invents one. */
function deciderIdentityV20_2_() {
  return sessionEmailV20_1_();
}

/* ---------------------------------------------------------------- *
 *  Evidence gate
 * ---------------------------------------------------------------- */

/** Current READINESS for one trainee/skill straight off the matrix, or ''
 *  when the pair is not on it. Read-only. */
function skillReadinessNowV20_2_(trainee, skillId) {
  var t = readTableV20_1_(TAB.SKILLS, 4);
  if (!t.ok) return '';
  var cT = t.col['TRAINEE'], cS = t.col['SKILL ID'], cR = t.col['READINESS'];
  if (cT === undefined || cS === undefined || cR === undefined) return '';
  var tn = normalizeNameV20_1_(trainee);
  // v20.8 round 8b (G5): a name that cleans to '' is no name; it matched a matrix row whose TRAINEE is blank.
  if (!tn) return '';
  var sid = String(skillId || '').trim();
  for (var i = 0; i < t.rows.length; i++) {
    if (normalizeNameV20_1_(t.rows[i][cT]) !== tn) continue;
    if (String(t.rows[i][cS] || '').trim() !== sid) continue;
    return String(t.rows[i][cR] || '').trim();
  }
  return '';
}

/** SPEC-v20.2.md #3 — an approval needs a reason a human actually chose.
 *
 *  The old code filled in "Evidence thresholds met, FTO recommendation
 *  accepted" on a keystroke. That is a factual claim about evidence, written
 *  under a named decider, that nothing had checked. This asks instead, and
 *  when the matrix disagrees with the approval it says so BEFORE the reason is
 *  typed, so the override is a decision rather than a surprise error.
 *
 *  Returns '' when the operator backs out — callers treat that as a skip.
 */
function approvalRationalePromptV20_2_(ui, title, trainee, skillId) {
  var readiness = skillReadinessNowV20_2_(trainee, skillId);
  var ready = (readiness === 'READY FOR VALIDATION');

  if (!ready) {
    var warn = ui.alert('Evidence gate : ' + title,
      'The matrix reads "' + (readiness || 'not on the matrix') + '" for this skill, ' +
      'not READY FOR VALIDATION.\n\n' +
      'You may still approve — your judgement is the point of this role — but the ' +
      'record will be permanently stamped ' + OVERRIDE_MARKER_V20_2 + ' so the ' +
      'exception is visible to anyone who reads it later.\n\n' +
      'Approve anyway?', ui.ButtonSet.YES_NO);
    if (warn !== ui.Button.YES) return '';
  }

  var r = ui.prompt('Approve : ' + title,
    'Why is this competency signed off? This becomes the official reason on a ' +
    'permanent record, in your name.\n\n' +
    (ready ? 'Examples: "Evidence thresholds met, FTO recommendation accepted", ' +
             '"Directly observed and verified".'
           : 'Say what you relied on instead of the thresholds.') +
    '\n\n(Blank cancels this one and moves on.)',
    ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return '';
  var text = String(r.getResponseText() || '').trim();
  if (!text) return '';
  // v20.8.1 (Phase 3c T4): the reason standard, before anything is drafted or
  // written; a reason that fails it is skipped, as a blank one is.
  // Fix round 9b-2 (RV9B-2): the tracker's own tags are not counted here
  // either, as at the single writer, so this check refuses what it refuses.
  var problem8 = trackerReasonProblemV20_8_(text);
  if (problem8) {
    ui.alert('Not recorded : ' + title, 'Not recorded: ' + problem8 + '.\n\nNothing was written. ' +
      'This one is skipped; it stays on the queue.', ui.ButtonSet.OK);
    return '';
  }
  if (!ready && text.indexOf(OVERRIDE_MARKER_V20_2) < 0) {
    text = OVERRIDE_MARKER_V20_2 + ' ' + text;
  }
  return text;
}

/** Evidence gate for an Approve sign-off. Returns a problem string, or ''.
 *  An approval below threshold is not forbidden — it is required to be
 *  DISTINGUISHABLE, by carrying the override marker into the permanent
 *  record. Returns and revokes are never gated. */
function evidenceGateProblemV20_2_(decision, trainee, skillId, rationale) {
  if (decision !== 'Approve sign-off') return '';
  var readiness = skillReadinessNowV20_2_(trainee, skillId);
  if (readiness === 'READY FOR VALIDATION') return '';
  if (String(rationale || '').indexOf(OVERRIDE_MARKER_V20_2) >= 0) return '';
  // v20.8.1 (Phase 3c T4): the refusal asks for the decider's own words; the
  // marker alone is refused by the reason standard (signoffReasonProblemV20_8_).
  return 'evidence gate: this skill reads "' + (readiness || 'not on the matrix') +
    '", not READY FOR VALIDATION. Approving anyway is allowed but must be ' +
    'deliberate: put ' + OVERRIDE_MARKER_V20_2 + ' in front of the reason and say why, in your own ' +
    'words, what you relied on instead of the thresholds (the guided queue adds the marker for you)';
}

/* ---------------------------------------------------------------- *
 *  v20.8.1 (Phase 3c T4). The reason standard on 21 SKILL SIGN-OFF LOG
 *
 *  Ported from the portal (portal/91_Record.gs: signoffReasonProblemV1_ and
 *  its helpers), with the same rule, so the log has one reason standard
 *  whichever project writes it. The tracker accepted a reason that was only
 *  the [THRESHOLD OVERRIDE] marker, or one letter; the portal refuses both.
 *  The reason is counted on the decider's own words only: every bracketed
 *  override marker is taken out (matched on the NFKC form, lower-cased, with
 *  the invisible characters below read as nothing: any case, any spacing,
 *  full-width brackets and letters), the rest is put in NFC, the invisible
 *  characters (U+200B-U+200D, U+2060, U+FEFF, U+00C2, U+00AD) and all
 *  whitespace are removed, and then only letters (\p{L}) and decimal digits
 *  (\p{Nd}), any script, are counted. At least 8. The refusals are worded
 *  for the tracker's single writer ('Row N NOT recorded: ...').
 * ---------------------------------------------------------------- */
var SIGNOFF_REASON_MIN_V20_8 = 8;
var SIGNOFF_REASON_INVISIBLE_V20_8 = /[\u200B-\u200D\u2060\uFEFF\u00C2\u00AD]/g;
var SIGNOFF_REASON_INVISIBLE_ONE_V20_8 = /^[\u200B-\u200D\u2060\uFEFF\u00C2\u00AD]$/;
var SIGNOFF_OVERRIDE_FOLDED_V20_8 = '\\[\\s*threshold\\s*override\\s*\\]';
/** The tracker's own tag on a witnessed (direct entry) sign-off reason
 *  (recordSkillDirectV20_1): written by the tracker, so never counted. */
var DIRECT_ENTRY_TAG_V20_8 = '[direct entry]';
/** v20.8.1 (fix round 9b, XV-1). The tracker's own tag on the reason of a
 *  decision the stranded migration records (applyStrandedDecisionsV20_1):
 *  written by the tracker, so never counted either. Its letters and digits
 *  ('migratedv201', 12) used to meet the minimum on their own. */
var MIGRATION_TAG_V20_8 = '[migrated v20.1]';

/** v20.8.1 (fix round 9b, XV-1). The reason as the reason standard reads it:
 *  every occurrence of the tracker's own tags (DIRECT_ENTRY_TAG_V20_8 and
 *  MIGRATION_TAG_V20_8) taken out, so only the decider's own words are
 *  counted. Used only to decide; what is written keeps its tags. */
function reasonWithoutTrackerTagsV20_8_(why) {
  return String(why == null ? '' : why).split(DIRECT_ENTRY_TAG_V20_8).join(' ')
    .split(MIGRATION_TAG_V20_8).join(' ');
}

/** Fix round 9b-2 (RV9B-2, RV9B-6). The reason standard as every tracker path
 *  applies it: signoffReasonProblemV20_8_ on reasonWithoutTrackerTagsV20_8_,
 *  so a pre-check that promises "nothing was written" refuses exactly what the
 *  single writer refuses. '' when the reason passes. When the reason held one
 *  of the tracker's own tags, the refusal also says that tag was not counted
 *  (a reason that is only a tag otherwise reads "RATIONALE is empty" next to a
 *  cell that visibly holds the tag). */
function trackerReasonProblemV20_8_(why) {
  var raw = String(why == null ? '' : why);
  var problem = signoffReasonProblemV20_8_(reasonWithoutTrackerTagsV20_8_(raw));
  if (!problem) return '';
  var tags = [DIRECT_ENTRY_TAG_V20_8, MIGRATION_TAG_V20_8].filter(function (g) { return raw.indexOf(g) >= 0; });
  if (!tags.length) return problem;
  return problem + '; the tracker\'s own tag ' + tags.join(' and ') + ' is not the decider\'s words and is not counted';
}

/** s.normalize(form), or s where the runtime has no normalize. */
function reasonNormalizeV20_8_(s, form) {
  if (typeof s.normalize !== 'function') return s;
  try { return s.normalize(form); } catch (e) { return s; }
}

/** Letters and decimal digits, any script (built at call time: a parser with
 *  no Unicode property escapes gets explicit ranges, not a syntax error). */
function reasonLettersReV20_8_() {
  try { return new RegExp('[\\p{L}\\p{Nd}]', 'gu'); } catch (e) {
    return new RegExp('[0-9A-Za-z\\u00AA\\u00B5\\u00BA\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u024F' +
      '\\u0370-\\u03FF\\u0400-\\u04FF\\u3040-\\u30FF\\u4E00-\\u9FFF\\uAC00-\\uD7AF]', 'g');
  }
}

/** [start, end) of each override marker typed in s, in s's own positions
 *  (the portal's overrideMarkerSpansV1_). */
function overrideMarkerSpansV20_8_(s) {
  s = String(s == null ? '' : s);
  var folded = '', from = [], to = [];
  for (var i = 0; i < s.length;) {
    var c = s.charCodeAt(i);
    var n = c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length &&
      s.charCodeAt(i + 1) >= 0xDC00 && s.charCodeAt(i + 1) <= 0xDFFF ? 2 : 1;
    var ch = s.substr(i, n);
    var f = SIGNOFF_REASON_INVISIBLE_ONE_V20_8.test(ch) ? '' : reasonNormalizeV20_8_(ch, 'NFKC').toLowerCase();
    for (var k = 0; k < f.length; k++) { folded += f.charAt(k); from.push(i); to.push(i + n); }
    i += n;
  }
  var re = new RegExp(SIGNOFF_OVERRIDE_FOLDED_V20_8, 'g'), m, spans = [];
  while ((m = re.exec(folded))) spans.push([from[m.index], to[m.index + m[0].length - 1]]);
  return spans;
}

/** The reason with every override marker taken out, with the spaces or tabs
 *  that directly follow each one (the portal's overrideStrippedV1_). */
function overrideStrippedV20_8_(why) {
  var s = String(why == null ? '' : why);
  for (;;) {
    var spans = overrideMarkerSpansV20_8_(s);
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

/** The reason as it is counted: markers out, NFC, invisible characters and
 *  all whitespace removed (the portal's reasonOwnWordsV1_). */
function reasonOwnWordsV20_8_(why) {
  return reasonNormalizeV20_8_(overrideStrippedV20_8_(why), 'NFC')
    .replace(SIGNOFF_REASON_INVISIBLE_V20_8, '').replace(/\s+/g, '');
}

/** '' when the reason is the decider's own words, at least the minimum long;
 *  otherwise the refusal, worded to ask for the reason in the decider's own
 *  words. The same decisions, in the same order, as the portal's
 *  signoffReasonProblemV1_. */
function signoffReasonProblemV20_8_(why) {
  var raw = String(why == null ? '' : why);
  var visible = raw.replace(SIGNOFF_REASON_INVISIBLE_V20_8, '');
  var own = reasonOwnWordsV20_8_(raw);
  var letters = (own.match(reasonLettersReV20_8_()) || []).length;
  var record = ' (it goes on the permanent record in the decider\'s name)';
  var ask = 'type why, in your own words' + record;
  if (!own && overrideMarkerSpansV20_8_(raw).length) {
    return 'the reason is only the ' + OVERRIDE_MARKER_V20_2 + ' marker: type why, in your own words, ' +
      'next to the marker' + record;
  }
  if (!own) {
    if (visible === raw) return 'RATIONALE is empty: ' + ask;           // blank, or spaces only
    return 'the reason has no words in it, only spaces or invisible characters: ' + ask;
  }
  if (!letters) {
    return 'the reason has no words in it, only punctuation, symbols or invisible characters: ' + ask;
  }
  if (letters < SIGNOFF_REASON_MIN_V20_8) {
    return 'the reason needs at least ' + SIGNOFF_REASON_MIN_V20_8 + ' letters or digits of the decider\'s own ' +
      'words (the ' + OVERRIDE_MARKER_V20_2 + ' marker, punctuation, symbols, spaces and invisible characters do ' +
      'not count): ' + ask;
  }
  return '';
}

/* ---------------------------------------------------------------- *
 *  Audit flags : an honest acceptance path
 * ---------------------------------------------------------------- */

var FLAG_ACCEPT_STATUS_V20_2 = 'Accepted';

var FLAG_ACCEPT_DAYS_V20_2 = 90;

/** Locates the FLAG REVIEW LOG on tab 13. Returns { headerRow, firstEntry,
 *  lastEntry } or null. Same scan the existing tools use. */
function flagReviewLogV20_2_(sh) {
  var scanN = Math.max(sh.getLastRow(), 60);
  var scan = sh.getRange(1, 1, scanN, 2).getValues();
  for (var i = 44; i < scan.length; i++) {
    if (String(scan[i][0]).indexOf('FLAG REVIEW LOG') >= 0 ||
        String(scan[i][1]).indexOf('FLAG REVIEW LOG') >= 0) {
      return { headerRow: i + 2, firstEntry: i + 3, lastEntry: i + 22 };
    }
  }
  return null;
}

/** v20.8 (C5). How many rows, from row 5 down, hold the per-trainee block of
 *  a view tab, for READERS. 09 TRAINEE VIEW: to its last row. 13 AUDIT: to its
 *  last row, but never into the FLAG REVIEW LOG under the matrix, so a log
 *  entry is never read as a trainee. Readers used to stop at a fixed 40 rows
 *  (5..44). The formula block writers (redoAuditTabV20_1, ackFlagStyleV20_1_,
 *  unwrapAuditFormulasV20_1) keep their own 40-row block. */
function viewRowCountV20_8_(sh) {
  if (!sh) return 0;
  var last = sh.getLastRow();
  if (sh.getName() === TAB.AUDIT) {
    var log = flagReviewLogV20_2_(sh);
    if (log) last = Math.min(last, log.headerRow - 2);     // the row above the FLAG REVIEW LOG title
  }
  return Math.max(last - 4, 0);
}

/** v20.8 (C5). Rows 5..n of a view tab, `width` columns wide ([] when empty). */
function viewRowsV20_8_(sh, width) {
  var n = viewRowCountV20_8_(sh);
  return n ? sh.getRange(5, 1, n, width).getValues() : [];
}

/** Every currently burning flag on tab 13, read-only. */
function burningFlagsV20_2_() {
  var sh = getSheetOrNullV20_1_(TAB.AUDIT);
  var out = [];
  if (!sh) return out;
  var heads = sh.getRange(4, 2, 1, 6).getDisplayValues()[0];
  var n = viewRowCountV20_8_(sh);                 // v20.8 (C5): every matrix row, not 40
  if (!n) return out;
  var names = sh.getRange(5, 1, n, 1).getDisplayValues();
  var vals = sh.getRange(5, 2, n, 6).getDisplayValues();
  for (var i = 0; i < n; i++) {
    var who = String(names[i][0] || '').trim();
    if (!who) continue;
    for (var c = 0; c < 6; c++) {
      if (String(vals[i][c]).trim() !== 'FLAG') continue;
      out.push({ trainee: who, flagType: heads[c] || ('column ' + (c + 2)), row: 5 + i });
    }
  }
  return out;
}

/** True when the FLAG REVIEW LOG already has an Accepted (or in-progress)
 *  row for this trainee + flag type. Used so health check can say
 *  "owned" vs "nobody has touched this yet" without hiding the FLAG itself. */
function flagHasOwnershipV20_2_(sh, trainee, flagType) {
  var log = flagReviewLogV20_2_(sh);
  if (!log) return false;
  var rows = sh.getRange(log.firstEntry, 1, log.lastEntry - log.firstEntry + 1, 6).getDisplayValues();
  var tn = normalizeNameV20_1_(trainee);
  // v20.8 round 8b (G5): a name that cleans to '' owns nothing; it matched a log row whose TRAINEE is blank.
  if (!tn) return false;
  var ft = String(flagType || '').trim().toUpperCase();
  for (var i = 0; i < rows.length; i++) {
    if (normalizeNameV20_1_(rows[i][1]) !== tn) continue;
    if (String(rows[i][2] || '').trim().toUpperCase() !== ft) continue;
    var st = String(rows[i][5] || '').trim();
    if (st === FLAG_ACCEPT_STATUS_V20_2 || st === 'Under review' ||
        st === 'Action taken — awaiting data') return true;
  }
  return false;
}

/**
 * THE guided path for tab 13. Explains what flags mean, what clears them,
 * and offers Accept for the ones you are living with. Never deletes a FLAG
 * cell and never rewrites a detection formula.
 */
function WORK_AUDIT_FLAGS() {
  if (!gateV20_2_('ACCEPT AUDIT FLAG')) return;
  var ui = SpreadsheetApp.getUi();
  var sh = getSheetOrNullV20_1_(TAB.AUDIT);
  if (!sh) { ui.alert('Audit tab not found.'); return; }

  // Layout first if the review log is missing — otherwise Accept cannot write.
  if (!flagReviewLogV20_2_(sh)) {
    try { redoAuditTabV20_1(); } catch (e) {}
  }

  var burning = burningFlagsV20_2_();
  var open = [], owned = [];
  burning.forEach(function (f) {
    if (flagHasOwnershipV20_2_(sh, f.trainee, f.flagType)) owned.push(f);
    else open.push(f);
  });

  var HOW =
    'HOW FLAGS WORK\n\n' +
    'A FLAG is a formula watching live data. You cannot delete it.\n' +
    'It goes away only when the condition is fixed:\n\n' +
    '  NO NARRATIVE   → FTO adds narrative on their eval (tab 02)\n' +
    '  SILENT RECORD  → an eval or reflection starts flowing again\n' +
    '  PHASE MISMATCH → Current Phase on tab 01 matches the latest eval\n' +
    '  ADV / REFLECT  → scores and requests converge, or request withdrawn\n' +
    '  FTO SCOPE      → roster/eval level corrected\n\n' +
    'If you understand the condition and are living with it for now:\n' +
    '  Accept it with a typed reason. It STAYS visible and still counts,\n' +
    '  but it is on the record in your name with a review-by date.\n\n';

  if (!burning.length) {
    var clear = HOW + 'Right now: no flags are burning. Tab 13 is clean.';
    Logger.log(clear);
    ui.alert(clear.slice(0, 1400));
    return clear;
  }

  var L = [HOW,
    'Burning now : ' + burning.length +
    '  (unowned: ' + open.length + ', already logged: ' + owned.length + ')', ''];
  if (open.length) {
    L.push('NEED YOU (no acceptance / review log yet):');
    open.slice(0, 15).forEach(function (f, i) {
      L.push('  ' + (i + 1) + '. ' + f.trainee + ' — ' + f.flagType);
    });
    if (open.length > 15) L.push('  …and ' + (open.length - 15) + ' more');
    L.push('');
  }
  if (owned.length) {
    L.push('ALREADY OWNED (still visible until data catches up):');
    owned.slice(0, 10).forEach(function (f) {
      L.push('  · ' + f.trainee + ' — ' + f.flagType);
    });
    L.push('');
  }
  L.push('Next: click OK to Accept one unowned flag, or Cancel to go fix the data.');

  var preview = L.join('\n');
  Logger.log(preview);
  if (!open.length) {
    ui.alert(preview.slice(0, 1400));
    return preview;
  }
  var go = ui.alert('Work audit flags', preview.slice(0, 1200), ui.ButtonSet.OK_CANCEL);
  if (go !== ui.Button.OK) return preview + '\n\nCancelled — go fix the underlying data.';
  return acceptFlagV20_2();
}

/** ACCEPT ONE FLAG. One flag, one named human, one typed reason, one date.
 *
 *  The flag STAYS VISIBLE and keeps reading FLAG — acceptance is recorded
 *  beside it, never instead of it, and no detection formula is touched. The
 *  acceptance expires, so it is a decision with a shelf life rather than a
 *  permanent silence. This is the supported replacement for the bulk
 *  silencing that v20.1 shipped and v20.2 retires. */
function acceptFlagV20_2() {
  if (!gateV20_2_('ACCEPT AUDIT FLAG')) return;
  var ui = SpreadsheetApp.getUi();
  var sh = getSheetOrNullV20_1_(TAB.AUDIT);
  if (!sh) { ui.alert('Tab 13 not found.'); return; }

  var burning = burningFlagsV20_2_();
  if (!burning.length) { ui.alert('No flags are burning. Nothing to accept.'); return; }

  var log = flagReviewLogV20_2_(sh);
  if (!log) {
    try { redoAuditTabV20_1(); } catch (e) {}
    log = flagReviewLogV20_2_(sh);
  }
  if (!log) { ui.alert('FLAG REVIEW LOG not found on tab 13. Run redoAuditTabV20_1 once first.'); return; }

  // Prefer unowned flags in the picker so people don't re-accept the same one.
  var preferred = burning.filter(function (f) {
    return !flagHasOwnershipV20_2_(sh, f.trainee, f.flagType);
  });
  var list = preferred.length ? preferred : burning;

  var listing = list.slice(0, 20).map(function (f, i) {
    return (i + 1) + '  ' + f.trainee + ' — ' + f.flagType; }).join('\n');
  var r1 = ui.prompt('Accept one flag  (1 of 2)',
    list.length + ' flag(s) to choose from. Type the number of the ONE you are accepting:\n\n' +
    listing + (list.length > 20 ? '\n   …and ' + (list.length - 20) + ' more' : '') +
    '\n\nRemember: Accept does NOT clear the red FLAG. It records that you own it.',
    ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  var pick = parseInt(String(r1.getResponseText() || '').trim(), 10);
  if (!(pick >= 1 && pick <= Math.min(list.length, 20))) { ui.alert('Not a listed number. Nothing recorded.'); return; }
  var flag = list[pick - 1];

  var r2 = ui.prompt('Accept one flag  (2 of 2)',
    flag.trainee + ' — ' + flag.flagType + '\n\n' +
    'Why is this acceptable for now? This goes on the record in your name.\n' +
    'There is no default: a blank answer cancels.',
    ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  var reason = String(r2.getResponseText() || '').trim();
  if (!reason) { ui.alert('No reason given. Nothing recorded.'); return; }

  var reviewBy = new Date();
  reviewBy.setDate(reviewBy.getDate() + FLAG_ACCEPT_DAYS_V20_2);
  var who = deciderIdentityV20_2_();

  var existing = sh.getRange(log.firstEntry, 1, log.lastEntry - log.firstEntry + 1, 6).getValues();
  var free = -1;
  for (var i = 0; i < existing.length; i++) {
    if (!String(existing[i][1] || '').trim()) { free = log.firstEntry + i; break; }
  }
  if (free < 0) { ui.alert('The FLAG REVIEW LOG is full. Add rows beneath it, then try again.'); return; }

  sh.getRange(free, 1, 1, 6).setValues([[
    new Date(), flag.trainee, flag.flagType, who,
    sanitizeCellV20_1_('Accepted until ' + dateKeyV20_1_(reviewBy) + ' — ' + reason),
    FLAG_ACCEPT_STATUS_V20_2
  ]]);

  // Keep the STATUS dropdown honest about the value we just wrote.
  try {
    sh.getRange(log.firstEntry, 6, log.lastEntry - log.firstEntry + 1, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(
        ['Under review', 'Action taken — awaiting data', 'Resolved', FLAG_ACCEPT_STATUS_V20_2], true)
        .setAllowInvalid(true).build());
  } catch (e) {}

  try { ackFlagStyleV20_1_(); } catch (eStyle) {}

  var msg = 'Accepted — not cleared.\n\n' + flag.trainee + ' — ' + flag.flagType +
    '\nAccepted by : ' + who +
    '\nReview by   : ' + dateKeyV20_1_(reviewBy) +
    '\nReason      : ' + reason +
    '\n\nThe red/amber FLAG stays on the matrix until the underlying data ' +
    'changes. Acceptance is in the FLAG REVIEW LOG, in your name, and expires ' +
    'on the review date. No detection formula was changed.';
  systemLog_('WARN', 'AUDIT FLAG ACCEPTED',
    flag.trainee + ' | ' + flag.flagType + ' | by ' + who + ' | review by ' + dateKeyV20_1_(reviewBy));
  ui.alert(msg);
  return msg;
}

/* ---------------------------------------------------------------- *
 *  Record-tab protections : immutability as a control
 * ---------------------------------------------------------------- */

/** Applies sheet protection to the tabs that hold permanent records, so
 *  "append-only" stops being a convention that seven code paths ignore.
 *  Reports rather than forces, and is safe to re-run. */
function protectRecordTabsV20_2() {
  if (!gateV20_2_('PROTECT RECORD TABS')) return;
  var DESC = 'SCEMS v20.2 record tab — script writes, people do not';
  // 17 TRAINEE ARCHIVE was missing from this list. It holds the record of
  // everybody who has been released, and nothing about an archive wants
  // hand-editing. 13 AUDIT - EXCEPTION LOG is still deliberately absent:
  // columns J and K on that tab exist to be ticked by a person, and full
  // sheet protection would take that away.
  var tabs = [TAB.DECISIONS, TAB.ARCHIVE, TAB.SKILL_EVIDENCE, TAB.SKILL_SIGNOFF,
              TAB.REGISTRY, TAB.LEDGER, TAB.ASSIGNMENTS, TAB.ACCESS, TAB.LOG];
  var out = [];
  tabs.forEach(function (name) {
    var sh = getSheetOrNullV20_1_(name);
    if (!sh) { out.push('  ' + name + ' : absent, skipped'); return; }
    try {
      var existing = sh.getProtections(SpreadsheetApp.ProtectionType.SHEET)
        .filter(function (p) { return String(p.getDescription() || '') === DESC; });
      var p = existing.length ? existing[0] : sh.protect().setDescription(DESC);
      var editors = p.getEditors();
      if (editors.length) p.removeEditors(editors.map(function (u) { return u.getEmail(); }));
      if (p.canDomainEdit && p.canDomainEdit()) p.setDomainEdit(false);
      p.setWarningOnly(false);
      out.push('  ' + name + ' : protected (' + (existing.length ? 'refreshed' : 'new') + ')');
    } catch (e) {
      out.push('  ' + name + ' : NOT protected — ' + e);
    }
  });
  var msg = 'RECORD TAB PROTECTION\n\n' + out.join('\n') +
    '\n\nOnly this account and the script may now write to these tabs.\n' +
    'Everything the system does still works: the script writes as you.\n' +
    'Re-run this after adding an editor to the spreadsheet.';
  systemLog_('INFO', 'RECORD TABS PROTECTED', out.join(' | ').slice(0, 400));
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) {}
  return msg;
}

/* ---------------------------------------------------------------- *
 *  Health check : the one diagnostic that names the next action
 * ---------------------------------------------------------------- */

var HEALTH_RANK_V20_2 = { BLOCKER: 0, WARN: 1, INFO: 2, CLEAR: 3 };

/** Runs the cheap read-only detectors and returns what needs attention,
 *  worst first, each naming the exact function to run. This exists because
 *  every gap-detector in this system is otherwise editor-only and invisible:
 *  the checks were already written, nobody could find them. Writes nothing,
 *  except (TR13) the liveness start row of a new build (one start row, rarely
 *  two; the earliest counts) and its script property when no execution of
 *  that build has written them yet (armLivenessStartV20_8_), once the
 *  editor-only gate has passed. The header says so (TR26). */
function healthCheckV20_2() {
  var deny8 = editorOnlyV20_8_('healthCheckV20_2'); if (deny8) return deny8;
  armLivenessStartV20_8_('the health check');
  var items = [];
  function add(sev, headline, run) { items.push({ sev: sev, headline: headline, run: run || '' }); }
  function guard(fn) { try { fn(); } catch (e) { add('WARN', 'A check could not run: ' + e, ''); } }

  // v20.8.1 (Phase 3c T8): first. With 01 TRAINEE MASTER unreadable every
  // count of trainees reads 0 (the HOME counter is no longer written from it).
  guard(function () {
    var mp = masterReadProblemV20_8_();
    if (mp) {
      add('BLOCKER', mp + '. Every count of active trainees would read 0, so HOME\'s ACTIVE TRAINEES is not ' +
        'updated and the status views, reminders and digests cannot be trusted until it is fixed: give the tab back ' +
        'its name "' + TAB.MASTER + '" with the Trainee column in its row-4 header.', '');
    }
  });

  guard(function () {
    if (isTestMode_()) {
      add('BLOCKER', 'Delivery is in TEST MODE. Every alert — including unsafe scores and ' +
        '72-hour breaches — reroutes to ' + CONFIG.TEST_INBOX + ' and reaches nobody else.', 'goLive');
    }
  });

  guard(function () {
    var n = masterTraineeRowsV20_1_().length;
    if (n > 40) {
      // v20.8 (C5): the readers now read every row; the limit that remains is
      // the 40-row formula blocks of the engine and the view tabs.
      add('BLOCKER', n + ' trainees on the master, but the status engine and the view tabs (06, 07, 08, 09, 13) ' +
        'carry formulas for the first 40 rows only. ' +
        'Trainee 41 onward gets no reminder, no status card, no digest line and no skill matrix.', '');
    }
  });

  // v20.8 (Phase 3b TR1): liveness. A scheduled job that has not completed
  // from its own trigger within its interval plus a margin is a BLOCKER: while
  // it lasts the job is not doing its work. TR13: counted from this build's
  // start row (the first execution of the new Code.gs writes it).
  guard(function () {
    var lv = scheduledJobLivenessV20_8_(true, 'the health check');
    if (!lv.started) {
      add('INFO', 'Scheduled-job liveness has not started for this Code.gs (' + livenessBuildStampV20_8_() +
        '): its start row could not be written to ' + TAB.LOG + '. Until it is, a scheduled job that does not ' +
        'complete is not reported.', '');
    }
    lv.overdue.forEach(function (r) {
      add('BLOCKER', 'Scheduled job ' + r.job + ' has not completed from its own trigger within its interval ' +
        '(every ' + r.everyHours + ' h, plus ' + r.marginHours + ' h margin): ' +
        (r.last ? 'last completed ' + dateKeyV20_1_(r.last) : 'no completion since liveness started ' +
          dateKeyV20_1_(lv.startedAt)) + '. ' + SCHEDULED_JOB_LIVENESS_ADVICE_V20_8 + '.', '');
    });
    // TR13 (b): a refused call whose triggerUid matches no trigger of this
    // project is how a genuine run refused after a paste looks. It is
    // evidence, a WARN: anyone can send such a call, so the BLOCKER still
    // comes only from liveness, at the time named here.
    lv.jobs.forEach(function (r) {
      if (r.overdue || !r.refusedAt) return;
      add('WARN', 'Scheduled job ' + r.job + ': a call whose triggerUid matches no trigger of this project was refused ' +
        livenessWhenV20_8_(r.refusedAt) + ', and the job has not completed from its own trigger since. If that call ' +
        'was its scheduled run, the job is not running. A refused call alone does not prove it (anyone can send ' +
        'one), so the BLOCKER comes from liveness: from ' + livenessWhenV20_8_(r.dueBy) + ' if ' + r.job +
        ' has still not completed from its own trigger. ' + SCHEDULED_JOB_LIVENESS_ADVICE_V20_8 + '.', '');
    });
  });

  // v20.8 (Phase 3b TR1): refused calls are information, never a BLOCKER. A
  // web visitor can send one. TR13 (c): a refused call did not run its job;
  // whether the scheduled runs complete is what the liveness check shows.
  guard(function () {
    var rf = recentClockCallRefusalsV20_8_(48);
    if (rf.total) {
      add('INFO', rf.total + ' call(s) to scheduled jobs were refused in the last 48 hours because they did ' +
        'not come from their trigger (' + rf.byJob.map(function (r) { return r.job + ' ' + r.count; }).join(', ') +
        '). A refused call did not run its job. Whether the scheduled runs complete is shown by the liveness ' +
        'check (a BLOCKER when a job has not completed from its own trigger within its interval plus margin). ' +
        TAB.ACCESS + ' has one row per call.', '');
    }
  });

  guard(function () {
    var have = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
    var missing = MANAGED_TRIGGER_HANDLERS.filter(function (h) { return have.indexOf(h) < 0; });
    // TR15: the advice, not a function to run (repairAllTriggersNow is an owner decision).
    if (missing.length) add('BLOCKER', 'Trigger(s) not installed: ' + missing.join(', ') + '. ' +
      SCHEDULED_JOB_LIVENESS_ADVICE_V20_8 + '.', '');
  });

  // A form-bound trigger cannot be checked by handler name alone: one handler
  // serves four forms, so "onSkillsGridSubmitV20 exists" says nothing about
  // WHICH forms reach it. This is exactly how the combined skills form went
  // unbound while every trigger check in the system reported healthy.
  guard(function () {
    var bound = {};
    ScriptApp.getProjectTriggers().forEach(function (t) {
      var src = '';
      try { src = String(t.getTriggerSourceId() || ''); } catch (e) {}
      if (src) bound[src] = true;
    });
    var unbound = [];
    formBoundTriggerPlanV20_2_().forEach(function (p) {
      var f = getStoredFormV19_(p.title);
      if (!f) return;                       // absent form is a different problem
      if (!bound[f.getId()]) unbound.push(p.title);
    });
    if (unbound.length) {
      add('BLOCKER', unbound.length + ' live form(s) have NO trigger bound: ' + unbound.join(', ') +
        '. Submissions to them are dropped — onHubFormSubmit refuses them as form-trigger-owned, ' +
        'and the ledger records the loss as SKIPPED_OWNED. Nothing reaches the evidence log. ' +
        SCHEDULED_JOB_LIVENESS_ADVICE_V20_8 + '.', '');
    }
  });

  guard(function () {
    var dq = getSheetOrNullV20_1_(TAB.QUEUE);
    if (!dq) return;
    var used = dq.getRange(5, 1, 296, 1).getValues().filter(function (r) { return r[0]; }).length;
    if (used >= 296) {
      add('BLOCKER', 'Decision queue is FULL (296/296). queueAdd now throws, which blocks ' +
        'shift-evaluation ingestion entirely.', '');
    } else if (used > 250) {
      add('WARN', 'Decision queue is ' + used + '/296 full. At 296 it throws and blocks ingestion.', '');
    }
  });

  guard(function () {
    var led = readTableV20_1_(TAB.LEDGER, 4);
    if (!led.ok) return;
    var terminal = ['PROCESSED', 'SKIPPED_OWNED', 'SKIPPED_DUPLICATE', 'RECONCILED'];
    var bad = 0, byState = {};
    led.rows.forEach(function (r) {
      var st = String(r[led.col['STATE']] || '');
      if (st && terminal.indexOf(st) < 0) { bad++; byState[st] = (byState[st] || 0) + 1; }
    });
    // v20.8.1 (Phase 3c T1): with the states, so a FAILED (for example LOCK BUSY) row shows here.
    if (bad) add('WARN', bad + ' form submission(s) never reached a terminal state (' +
      Object.keys(byState).map(function (k) { return k + ' ' + byState[k]; }).join(', ') + ').', 'ingestionExceptionReportV20_1');
  });

  // v20.8.1 (Phase 3c T1): a skills response with no ledger row was never
  // processed (a submission that found the script lock busy left nothing
  // before v20.8.1). Named here by response ID. Read-only: nothing is replayed.
  guard(function () {
    var lost = skillsResponsesNotInLedgerV20_8_();
    // Fix round 9b (LD-1): what could not be checked is said, never read as nothing missing.
    var notChecked9b = skillsLedgerNotCheckedV20_8_(lost);
    if (notChecked9b) {
      // Fix round 9b-2 (RV9B-4): with no stored form, reconcileIngestionV20_1 lists none.
      var noForms9b = lost.formsStored === 0;
      add('WARN', 'Skills form responses NOT CHECKED: ' + notChecked9b + '. So this check cannot say that no skills ' +
        'response is missing; ' + (noForms9b ? 'formEstateReport shows which of the expected forms FORM_IDS lists.'
          : 'reconcileIngestionV20_1 lists every stored form.'), noForms9b ? 'formEstateReport' : 'reconcileIngestionV20_1');
    }
    if (!lost.total) return;
    add('WARN', lost.total + ' skills form response(s) have no row on ' + TAB.LEDGER + ': they were never ' +
      'processed, so their evidence is not on ' + TAB.SKILL_EVIDENCE + ': ' +
      lost.items.slice(0, 5).map(function (it) { return it.title + ' response ' + it.rid; }).join('; ') +
      (lost.total > 5 ? '; …and ' + (lost.total - 5) + ' more' : '') +
      '. Each can be replayed with replayResponseV20_1 (the report lists the calls).', 'ingestionExceptionReportV20_1');
  });

  guard(function () {
    var q = readTableV20_1_(TAB.SKILL_VALIDATION, 4);
    if (!q.ok) return;
    var open = 0, stranded = 0;
    q.rows.forEach(function (r) {
      if (!String(r[q.col['TRAINEE']] || '').trim()) return;
      if (String(r[q.col['RECORD STATUS']] || '').trim() !== 'OPEN') return;
      open++;
      if (String(r[q.col['DECISION']] || '').trim()) stranded++;
    });
    if (stranded) add('WARN', stranded + ' queue row(s) hold a decision that was never recorded.',
      'previewStrandedDecisionsV20_1');
    if (open) add('INFO', open + ' skill request(s) waiting on you.', 'workMyQueueV20_1');
  });

  // v20.8 round 8b (F4): skills-matrix drift is reported here, not mailed daily.
  guard(function () { skillMatrixHealthItemsV20_8_().forEach(function (it) { items.push(it); }); });

  guard(function () {
    var sh = getSheetOrNullV20_1_(TAB.AUDIT);
    var f = burningFlagsV20_2_();
    if (!f.length) return;
    var open = 0, owned = 0;
    f.forEach(function (x) {
      if (flagHasOwnershipV20_2_(sh, x.trainee, x.flagType)) owned++;
      else open++;
    });
    if (open) {
      add('WARN', open + ' audit flag(s) with nobody owning them yet. Fix the ' +
        'underlying data, or Accept one with a reason (it stays visible).',
        'WORK_AUDIT_FLAGS');
    }
    if (owned) {
      add('INFO', owned + ' audit flag(s) already logged/accepted — still visible ' +
        'until the data catches up or the review date arrives.', 'WORK_AUDIT_FLAGS');
    }
  });

  guard(function () {
    var unprotected = [];
    [TAB.DECISIONS, TAB.SKILL_EVIDENCE, TAB.SKILL_SIGNOFF].forEach(function (n) {
      var sh = getSheetOrNullV20_1_(n);
      if (sh && !sh.getProtections(SpreadsheetApp.ProtectionType.SHEET).length) unprotected.push(n);
    });
    if (unprotected.length) {
      add('WARN', 'Any editor can still overwrite these record tabs: ' + unprotected.join(', '),
        'protectRecordTabsV20_2');
    }
  });

  guard(function () {
    var left = MailApp.getRemainingDailyQuota();
    if (left <= MAIL_ALERT_RESERVE_V20_2) {
      add('BLOCKER', 'Mail quota is down to ' + left + ' recipient(s). Bulk digests are now ' +
        'held back, but if this reaches zero an unsafe-outcome or 72-hour breach alert will ' +
        'not send either. Consumer accounts allow 100/day; Workspace allows 1,500.', '');
    } else if (left < MAIL_ALERT_RESERVE_V20_2 * 2) {
      add('WARN', 'Mail quota is at ' + left + ' recipient(s) for the rest of today.', '');
    }
  });

  guard(function () {
    var last = PropertiesService.getScriptProperties().getProperty('LAST_FULL_BACKUP') || '';
    if (!last) { add('WARN', 'No full backup package has ever been created.', 'fullBackupV20_1'); return; }
    var d = parseDateSafeV20_1_(last.slice(0, 10));
    if (d && (new Date() - d) / 86400000 > 40) {
      add('WARN', 'Newest full backup is ' + Math.round((new Date() - d) / 86400000) +
        ' days old (' + last + ').', 'fullBackupV20_1');
    }
  });

  guard(function () {
    var id = identityV20_2_();
    if (!id.email) {
      add('BLOCKER', 'Nothing identifies who is running this script, so every gated action ' +
        'will refuse and no decision can be attributed. Run setOperatorAccountV20_2() once ' +
        'from the script editor, or move the program to Workspace accounts.',
        'setOperatorAccountV20_2');
    } else if (id.tier === 'OPERATOR') {
      add('WARN', 'Running as the configured operator account (' + id.email + '). Google is ' +
        'naming nobody, so every record written is stamped [IDENTITY OPERATOR, ATTESTED]. ' +
        'That is honest, but it is not the same as a verified signature — Workspace accounts ' +
        'are what make attribution real.', '');
    } else if (!id.verified) {
      add('WARN', 'Identity is ' + id.tier + ' rather than verified (' + id.email + '): ' +
        id.note + '. Records are stamped accordingly.', '');
    }
  });

  // Drive / tab estate: orphan Form Responses, backup form clones, the twin
  // spreadsheet, the phase-engine #REF!, and the blank decision-queue header.
  // These used to live only in editor-only tools and LIVE-FINDINGS.md.
  guard(function () {
    estateHealthItemsV20_6_().forEach(function (it) { items.push(it); });
  });

  items.sort(function (a, b) { return HEALTH_RANK_V20_2[a.sev] - HEALTH_RANK_V20_2[b.sev]; });

  var L = ['SCEMS HEALTH CHECK — ' + buildLabelV20_8_() + ' — read only, ' + LIVENESS_WRITE_EXCEPTION_V20_8];
  // v20.8 (A-R10): the delivery mode is the first thing on the page, every
  // time, whatever else is listed. Reporting only: this check never changes it.
  L.push(deliveryModeBannerV20_8_());
  L.push('');
  if (!items.length) {
    L.push('CLEAR. Nothing needs you.');
  } else {
    items.forEach(function (it) {
      L.push(it.sev + '  ' + it.headline);
      if (it.run) L.push('        run: ' + it.run + '()');
      L.push('');
    });
    var blockers = items.filter(function (i) { return i.sev === 'BLOCKER'; }).length;
    L.push(blockers ? blockers + ' blocker(s) first — the rest can wait.'
                    : 'No blockers. Work the list top down.');
  }
  var msg = L.join('\n');
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg.slice(0, 1400)); } catch (e) {}
  return msg;
}

/* ---------------------------------------------------------------- *
 *  Menu : a desk, not a toolbox catalogue
 *
 *  Day to day you need four things. Everything else is under More.
 *  Jargon names (ELITE_ESTATE, MAKE_IT_PROFESSIONAL) stay as function
 *  ids so old instructions still run; the labels a human reads are plain.
 * ---------------------------------------------------------------- */

/** v20.8 (Phase 3b TR13). The HOME status line, refreshed when the
 *  spreadsheet is opened: at most once every 10 minutes (script cache; with
 *  no cache, every open). A cell only changes when something runs, and
 *  opening the spreadsheet is what everyone who reads HOME does. */
function homeRefreshOnOpenV20_8_() {
  var cache = null, key = 'SCEMS_HOME_REFRESHED_ON_OPEN';
  try { cache = CacheService.getScriptCache(); } catch (e) { cache = null; }
  try { if (cache && cache.get(key)) return false; } catch (e1) {}
  homeStatusLineV20_8_();
  try { if (cache) cache.put(key, '1', 600); } catch (e2) {}
  return true;
}

/** THE ONLY onOpen IN THIS PROJECT. The two earlier definitions were deleted
 *  in v20.2 — the first had been dead since the second was appended, which is
 *  exactly the failure mode of editing by pasting at the bottom. */
function onOpen(e) {
  // v20.8 (Phase 3b TR13): opening the spreadsheet is an execution of the new
  // build, so it arms liveness, and it refreshes the HOME status line (at
  // most once every 10 minutes) so whoever looks at HOME sees it current.
  // v20.8 (round 6 TR38): only when the spreadsheet UI is there, as on a real
  // open. onOpen is public, so google.script.run can call it too, from a
  // web-app deployment still pinned to another version (RELEASE step 4 not
  // done); with no UI that call arms nothing and leaves HOME alone.
  var opened8 = uiContextV20_8_();
  if (opened8) { try { armLivenessStartV20_8_('the spreadsheet was opened'); } catch (eA) {} }
  if (opened8) { try { homeRefreshOnOpenV20_8_(); } catch (eH) {} }
  try {
    var ui = SpreadsheetApp.getUi();
    ui.createMenu('SCEMS')
      .addItem('Trainees — start here', 'openTraineeConsoleV20_3')
      .addItem('Work my queue', 'workMyQueueV20_1')
      .addItem('Record a skill I witnessed', 'recordSkillDirectV20_1')
      .addSeparator()
      .addItem('What needs attention?', 'healthCheckV20_2')
      .addItem('Work audit flags', 'WORK_AUDIT_FLAGS')
      .addItem('Backup now', 'fullBackupV20_1')
      .addSeparator()
      .addItem('Make this spreadsheet simple', 'MAKE_IT_SIMPLE')
      .addSubMenu(ui.createMenu('More')
        .addItem('Refresh the trainee list', 'buildTraineeConsoleV20_3')
        .addItem('Advance a trainee', 'advanceTraineeNow')
        .addItem('Close / release a trainee', 'closeTraineeV20_1')
        .addSeparator()
        .addItem('Hide the clutter (Form Responses, machinery)', 'organizeTabsV20_2')
        .addItem('Show every tab', 'showAllTabsV20_2')
        .addItem('Rebuild the skill matrix', 'rebuildSkillMatrix')
        .addItem('Recover lost form submissions', 'recoverLostSubmissionsV20_2')
        .addItem('Repair forms & sheets (part 1)', 'ELITE_ESTATE')
        .addItem('Recover skills & rebuild matrix (part 2)', 'ELITE_ESTATE_FINISH')
        .addSeparator()
        .addItem('Which mode am I in?', 'whichMode')
        .addItem('Go LIVE', 'goLive')
        .addItem('Back to TEST mode', 'backToTestMode')
        .addSeparator()
        .addSubMenu(ui.createMenu('Advanced')
          .addItem('Explain every burning flag (read-only)', 'explainFlagsV20_1')
          .addItem('Accept one audit flag (with a reason)', 'acceptFlagV20_2')
          .addItem('Refresh audit tab layout', 'redoAuditTabV20_1')
          .addItem('Unwrap old ACK formulas (if flags vanish)', 'unwrapAuditFormulasV20_1')
          .addItem('Acknowledge phase mismatches / log ownership', 'fixAllFlagsNowV20_1')
          .addItem('Deployment status (read-only)', 'deploymentStatusV20_2')
          .addItem('Form estate report (read-only)', 'formEstateReport')
          .addItem('Archive backup form copies', 'archiveFormCopiesPrompt')
          .addItem('Fresh-start report (orphan tabs)', 'freshStartReport')
          .addItem('Engine health (read-only)', 'engineHealthCheck')
          .addItem('Apply engine key repair', 'applyEngineRepairPrompt')
          .addItem('Ingestion reconciliation (read-only)', 'reconcileIngestionV20_1')
          .addItem('Re-open wrongly cancelled requests', 'repairCancelledQueueRowsV20_2')
          .addItem('Protect the record tabs', 'protectRecordTabsV20_2')
          .addItem('Sync form choices (level-safe)', 'refreshDropdowns')
          .addItem('FTO scoreboard (email it to me)', 'ftoScoreboardV20_1')
          .addItem('Version report', 'versionReportV20_1')
          .addItem('Full polish pass', 'MAKE_IT_PROFESSIONAL')
          .addItem('Fix and polish sheet headers', 'POLISH_SHEETS')
          .addItem('My sheets look wrong — fix them', 'FIX_MY_SHEETS')
          .addItem('System review — core (read-only)', 'reviewCoreV20_1')
          .addItem('System review — deep (read-only)', 'reviewDeepV20_1')
          .addItem('Migration preview (read-only)', 'previewMigrationV20_1')))
      .addToUi();
  } catch (err) {
    Logger.log('onOpen menu skipped: ' + err);
  }
}
