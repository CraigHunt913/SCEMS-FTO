/*
 * SCEMS staging harness — runs the REAL portal server code against the
 * emulator, one Apps Script "execution" at a time.
 *
 * ENVIRONMENT-AGNOSTIC (Node and browser). The host supplies the .gs source
 * text, the Index.html text, and a state object; this file never touches a
 * filesystem or a network.
 *
 * Execution model, chosen to match Apps Script:
 *   - every doGet / google.script.run call / editor run re-evaluates the whole
 *     script from the top, so script-level globals (PEOPLE_CACHE_V1,
 *     TAB_CACHE_V1, ...) start fresh each time, exactly as they do on Google;
 *   - only top-level functions whose names do not end in "_" can be called
 *     from the browser;
 *   - return values pass through the google.script.run marshalling rules
 *     (a Date anywhere in the value makes the browser receive null).
 *
 * Identity: Session.getActiveUser() is whatever the HOST says the signed-in
 * test identity is. The portal code is never edited to change who you are.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./gas-emulator'));
  else root.PortalRuntime = factory(root.GasEmulator);
}(typeof globalThis !== 'undefined' ? globalThis : this, function (GE) {
  'use strict';

  var BOOK_STATES = ['available', 'trashed', 'unavailable', 'unconfigured', 'unconfirmed', 'no-master', 'not-tracker'];
  /** Phase 3b PR1: what 'no-master' renames 01 TRAINEE MASTER to, and the
   *  invented spreadsheet 'not-tracker' points the portal at. */
  var NO_MASTER_TAB_NAME = '01 TRAINEE MASTER (renamed)';
  var NOT_TRACKER_BOOK_ID = 'STG-NOT-A-TRACKER';
  var NOT_TRACKER_BOOK_NAME = 'STG Some other spreadsheet (invented)';
  var OTHER_BOOK_STATES = ['available', 'trashed', 'unavailable', 'unconfirmed'];
  /** Phase 3c P1/P2/P5: tracker tabs the harness may rename (and put back) in
   *  the sandbox, to show each screen saying the tab was not read. None of
   *  them is a core tab, so the book is still the tracker. */
  var RENAMEABLE_TABS = ['02 FTO SHIFT EVAL RAW', '03 SELF-REFLECTION RAW', '20 SKILL VALIDATION QUEUE', 'PORTAL COACHING'];
  var RENAMED_SUFFIX = ' (renamed)';

  /** The order test/portal.test.js evals the split sources in. */
  var PORTAL_FILE_ORDER = ['00_Config', '01_Start', '10_Identity', '20_Data', '30_WebApp', '40_Forms',
    '50_Production', '60_History', '70_Backfill', '80_Import', '85_Merge', '87_Settle', '88_Report',
    '90_Staging', '91_Record', '92_Lifecycle', '93_Acknowledge', '94_Assign', '95_Unprocessed',
    '96_Roster', '97_Rename', '98_Retire', '99_AddFto', '99_AddTrainee'];

  var SERVICE_NAMES = ['SpreadsheetApp', 'Session', 'PropertiesService', 'CacheService', 'LockService',
    'Utilities', 'Logger', 'HtmlService', 'FormApp', 'DriveApp', 'ScriptApp', 'MailApp', 'GmailApp',
    'UrlFetchApp', 'ContentService', 'console', 'Date'];

  /* Host globals that do not exist in Apps Script. Shadowed to undefined so
     server code that leans on one fails here the way it would on Google. */
  var SHADOWED = ['window', 'document', 'self', 'navigator', 'location', 'alert', 'require', 'module',
    'exports', 'process', 'fetch', 'XMLHttpRequest', 'localStorage', 'sessionStorage', 'setTimeout',
    'setInterval', 'clearTimeout', 'clearInterval', 'setImmediate', 'queueMicrotask', 'GasEmulator',
    'PortalRuntime', 'StagingShell', 'google', 'Buffer', '__dirname', '__filename'];

  /* -------------------- synthetic people (staging only) -------------------- */
  var DOMAIN = 'staging.invalid';
  var OWNER = 'portal.owner@' + DOMAIN;
  var IDENTITIES = [
    { key: 'trainee',    role: 'TRAINEE',           label: 'Trainee — Jamie Rivers',   email: 'jamie.rivers@' + DOMAIN, primary: true },
    { key: 'fto',        role: 'FTO',               label: 'FTO — Dana Whitlock',      email: 'dana.whitlock@' + DOMAIN, primary: true },
    { key: 'division',   role: 'TRAINING_DIVISION', label: 'Training Division',        email: 'division.lead@' + DOMAIN, primary: true },
    { key: 'supervisor', role: 'SUPERVISOR',        label: 'Supervisor (A shift)',     email: 'supervisor.a@' + DOMAIN, primary: true },
    { key: 'medical',    role: 'MEDICAL_DIRECTOR',  label: 'Medical Director',         email: 'medical.director@' + DOMAIN, primary: true },
    { key: 'trainee2',   role: 'TRAINEE',           label: 'Trainee — Alex Bramble',   email: 'alex.bramble@' + DOMAIN },
    { key: 'trainee3',   role: 'TRAINEE',           label: 'Trainee — Sam Ledger (no FTO)', email: 'sam.ledger@' + DOMAIN },
    { key: 'fto2',       role: 'FTO',               label: 'FTO — Marcus Vane',        email: 'marcus.vane@' + DOMAIN },
    { key: 'supervisorb',role: 'SUPERVISOR',        label: 'Supervisor (B shift)',     email: 'supervisor.b@' + DOMAIN },
    { key: 'traineek1',  role: 'TRAINEE',           label: 'Trainee — Kai Fern #1 (dup-names fixture)', email: 'kai.fern.one@' + DOMAIN },
    { key: 'traineek2',  role: 'TRAINEE',           label: 'Trainee — Kai Fern #2 (dup-names fixture)', email: 'kai.fern.two@' + DOMAIN },
    { key: 'stranger',   role: 'NONE',              label: 'Unrecognised account',     email: 'stranger@' + DOMAIN },
    { key: 'unnamed',    role: 'NONE',              label: 'Google does not name the visitor', email: '' }
  ];
  function identityByKey(k) {
    for (var i = 0; i < IDENTITIES.length; i++) if (IDENTITIES[i].key === k) return IDENTITIES[i];
    return null;
  }

  function topLevelFunctionNames(code) {
    var re = /^function\s+([A-Za-z_$][\w$]*)\s*\(/gm, m, seen = {}, out = [];
    while ((m = re.exec(code)) !== null) {
      if (!seen[m[1]]) { seen[m[1]] = true; out.push(m[1]); }
    }
    return out;
  }

  /**
   * opts:
   *   sources   [{ name, code }] in load order
   *   files     { Index: '<html…>' }
   *   state     a GasEmulator state (mutated in place); omitted = empty
   *   serviceUrl what ScriptApp.getService().getUrl() returns
   *   onCommit  function (state, execRecord) — host persists here
   *   echo      optional function (level, msg) for Logger/console
   */
  function createRuntime(opts) {
    var state = opts.state || GE.emptyState();
    state.harness = state.harness || {};
    var code = opts.sources.map(function (s) { return s.code; }).join('\n');
    var names = topLevelFunctionNames(code);
    var publicNames = names.filter(function (n) { return !/_$/.test(n); });
    var body = code + '\n;return {' + names.map(function (n) {
      return JSON.stringify(n) + ': (typeof ' + n + ' === "function" ? ' + n + ' : undefined)';
    }).join(',\n') + '};';
    var factory;
    try {
      // eslint-disable-next-line no-new-func
      factory = new Function(SERVICE_NAMES.concat(SHADOWED).join(','), body);
    } catch (e) {
      throw new Error('The portal sources did not compile: ' + e.message);
    }
    var failNext = 0;

    /** Phase 3b PR1: an invented spreadsheet that opens but is not the
     *  tracker (a budget sheet, say). Made once; 'not-tracker' points at it. */
    function notTrackerBook() {
      var id = NOT_TRACKER_BOOK_ID;
      if (state.books[id]) return state.books[id];
      var other = { id: id, name: NOT_TRACKER_BOOK_NAME, tz: GE.DEFAULT_TZ, trashed: false,
                    created: new GE.RealDate(), sheets: [] };
      other.sheets.push({ sheetId: 7101, name: 'Sheet1',
        grid: [['STAGING (invented): a spreadsheet that is not the tracker.'], ['ITEM', 'QTY'], ['Gloves', 4]],
        maxRows: 1000, maxCols: 26, frozenRows: 0, frozenCols: 0, hidden: false,
        validations: {}, formulas: {}, notes: {} });
      state.books[id] = other;
      state.drive.files[id] = { id: id, name: other.name, mimeType: 'application/vnd.google-apps.spreadsheet',
                                parents: ['root'], trashed: false };
      return other;
    }

    function clockFn() {
      var c = state.harness.clock;
      if (!c || !c.anchor) return null;
      var anchor = new GE.RealDate(c.anchor).getTime(), setAt = Number(c.setAtRealMs) || GE.RealDate.now();
      return function () { return anchor + (GE.RealDate.now() - setAt); };
    }

    function execution(kind, activeUser, effectiveUser, fnName, args) {
      var started = GE.RealDate.now();
      var built = GE.createServices({
        state: state, activeUser: activeUser, effectiveUser: effectiveUser,
        files: opts.files, serviceUrl: opts.serviceUrl || '', nowMs: clockFn(),
        label: kind + ' ' + fnName, echo: opts.echo, userAgent: opts.userAgent || ''
      });
      var svc = built.services;
      var argv = SERVICE_NAMES.map(function (n) { return svc[n]; })
        .concat(SHADOWED.map(function () { return undefined; }));
      var result, error = null;
      try {
        var api = factory.apply(null, argv);
        var fn = api[fnName];
        if (typeof fn !== 'function') throw GE.gasError('Script function not found: ' + fnName);
        result = fn.apply(null, args || []);
      } catch (e) {
        error = e;
      }
      var rec = {
        at: new GE.RealDate().toISOString(), kind: kind, fn: fnName, user: activeUser || '(unnamed)',
        ms: GE.RealDate.now() - started, ok: !error,
        error: error ? String((error && error.message) || error).slice(0, 600) : '',
        wrote: built.ctx.dirty, stats: built.ctx.stats
      };
      state.executions.push(rec);
      if (state.executions.length > 400) state.executions.splice(0, state.executions.length - 400);
      if (opts.onCommit) opts.onCommit(state, rec);
      return { result: result, error: error, rec: rec };
    }

    var rt = {
      state: function () { return state; },
      replaceState: function (s) {
        Object.keys(state).forEach(function (k) { delete state[k]; });
        Object.keys(s).forEach(function (k) { state[k] = s[k]; });
        state.harness = state.harness || {};
      },
      publicFunctions: function () { return publicNames.slice(); },
      allFunctions: function () { return names.slice(); },

      /** The web app's doGet, as the given signed-in identity. */
      doGet: function (identity, params) {
        var p = params || {}, parameters = {};
        Object.keys(p).forEach(function (k) { parameters[k] = [String(p[k])]; });
        var e = { parameter: p, parameters: parameters, queryString: '', contextPath: '', contentLength: -1,
                  pathInfo: '' };
        var ex = execution('doGet', identity || '', OWNER, 'doGet', [e]);
        if (ex.error) {
          return { ok: false, error: { name: ex.error.name || 'Error', message: String(ex.error.message || ex.error) },
                   exec: ex.rec };
        }
        var out = ex.result && ex.result.__out;
        if (!out) {
          return { ok: false, error: { name: 'Error', message: 'The script completed but did not return anything.' },
                   exec: ex.rec };
        }
        return { ok: true, html: out.content, title: out.title, meta: out.meta, xfo: out.xfo,
                 sandbox: out.sandbox, funcs: publicNames.slice(), exec: ex.rec };
      },

      /** One google.script.run call, as the given signed-in identity. */
      rpc: function (identity, fnName, args) {
        var name = String(fnName || '');
        if (!/^[A-Za-z_$][\w$]*$/.test(name) || /_$/.test(name) || publicNames.indexOf(name) < 0) {
          return { ok: false, error: { name: 'TypeError', message: 'Script function not found: ' + name } };
        }
        var bad = GE.checkArgs(args);
        if (bad) return { ok: false, error: { name: 'Error', message: 'Failed due to illegal value in property: ' + bad } };
        var argv = JSON.parse(JSON.stringify(args || []));
        if (failNext > 0) {
          failNext--;
          return { ok: false, error: { name: 'Exception',
            message: 'STAGING fault injection: the server call failed before it ran (nothing was written).' } };
        }
        var ex = execution('rpc', identity || '', OWNER, name, argv);
        if (ex.error) {
          return { ok: false, error: { name: ex.error.name || 'Error', message: String(ex.error.message || ex.error) },
                   exec: ex.rec };
        }
        var m = GE.marshalReturn(ex.result);
        if (m.problems.length) {
          state.notes.push({ at: new GE.RealDate().toISOString(), kind: 'MARSHAL', exec: 'rpc ' + name,
            msg: (m.nulled ? 'Browser receives NULL: ' : 'Dropped from return value: ') +
                 m.problems.map(function (p) { return p.kind + ' at ' + p.path; }).slice(0, 8).join('; ') });
          if (opts.onCommit) opts.onCommit(state, ex.rec);
        }
        return { ok: true, value: m.value, nulled: m.nulled, problems: m.problems, exec: ex.rec };
      },

      /** Run a function the way the Apps Script editor's Run button does:
       *  the person running it is both the active and the effective user. */
      editorRun: function (identity, fnName, args) {
        var ex = execution('editor', identity || '', identity || OWNER, String(fnName), args || []);
        return { result: ex.result, error: ex.error, exec: ex.rec };
      },

      failNextCall: function (n) { failNext = Math.max(0, Number(n) || 0); return failNext; },
      setClock: function (iso) {
        if (!iso) { delete state.harness.clock; }
        else {
          var t = new GE.RealDate(iso);
          if (isNaN(t.getTime())) throw new Error('Not a date: ' + iso);
          state.harness.clock = { anchor: t.toISOString(), setAtRealMs: GE.RealDate.now() };
        }
        if (opts.onCommit) opts.onCommit(state, { kind: 'harness', fn: 'setClock' });
        return state.harness.clock || null;
      },
      now: function () { var f = clockFn(); return new GE.RealDate(f ? f() : GE.RealDate.now()); },

      /** Make the portal's target book unreadable the ways production's can be:
       *    'trashed'      in the Drive trash (it still opens, as Google allows
       *                   until the purge; DriveApp says isTrashed() = true);
       *    'unavailable'  openById and DriveApp refuse it (deleted / unshared);
       *    'unconfigured' PORTAL_TARGET_SPREADSHEET_ID removed (kept here, so
       *                   'available' can put it back);
       *    'unconfirmed'  the book opens, but DriveApp does not answer about
       *                   the file (a service error), so the portal cannot
       *                   confirm it is not in the trash - the non-blocking
       *                   warning every role's screen should carry;
       *    'no-master'    the book opens, but its 01 TRAINEE MASTER tab has
       *                   been renamed (to NO_MASTER_TAB_NAME), so it is not
       *                   the tracker as far as the portal can tell (PR1);
       *    'not-tracker'  PORTAL_TARGET_SPREADSHEET_ID points at another
       *                   invented spreadsheet that opens but has none of the
       *                   tracker's tabs (PR1; the sandbox is kept, so
       *                   'available' can point back at it);
       *    'available'    all of the above undone.
       *  Synthetic book only: the target is always the sandbox seedStaging built. */
      setBookState: function (want) {
        var s = String(want || 'available');
        if (BOOK_STATES.indexOf(s) < 0) throw new Error('Unknown book state: ' + s);
        var props = state.scriptProperties;
        var prev = state.harness.book || null;
        var target = (prev && prev.state === 'not-tracker' && prev.target) ||
          props.PORTAL_TARGET_SPREADSHEET_ID || (prev && prev.target) || '';
        if (!target || !state.books[target]) throw new Error('There is no sandbox target book to change.');
        var book = state.books[target], file = state.drive.files[target] || null;
        book.trashed = false; delete book.unavailable;
        if (file) { file.trashed = false; delete file.unavailable; delete file.driveSilent; }
        props.PORTAL_TARGET_SPREADSHEET_ID = target;
        var renamed = sheetByName(book, NO_MASTER_TAB_NAME);
        if (renamed && !sheetByName(book, '01 TRAINEE MASTER')) renamed.name = '01 TRAINEE MASTER';
        if (s === 'no-master') {
          var master = sheetByName(book, '01 TRAINEE MASTER');
          if (!master) throw new Error('The sandbox has no 01 TRAINEE MASTER tab to rename.');
          master.name = NO_MASTER_TAB_NAME;
        } else if (s === 'not-tracker') {
          props.PORTAL_TARGET_SPREADSHEET_ID = notTrackerBook().id;
        }
        if (s === 'trashed') { book.trashed = true; if (file) file.trashed = true; }
        else if (s === 'unavailable') { book.unavailable = true; if (file) file.unavailable = true; }
        else if (s === 'unconfigured') { delete props.PORTAL_TARGET_SPREADSHEET_ID; }
        else if (s === 'unconfirmed') {
          if (!file) throw new Error('The sandbox target book has no Drive file to silence.');
          file.driveSilent = true;
        }
        state.harness.book = s === 'available' ? null : { state: s, target: target };
        if (opts.onCommit) opts.onCommit(state, { kind: 'harness', fn: 'setBookState ' + s });
        return { state: s, target: target };
      },
      bookState: function () { return (state.harness.book && state.harness.book.state) || 'available'; },

      /** Phase 3c: rename one of RENAMEABLE_TABS in the sandbox target book
       *  (state 'renamed': its name + RENAMED_SUFFIX) or give it back its name
       *  ('present'), as somebody editing the tracker might. Synthetic sandbox
       *  book only. */
      setTabState: function (tab, want) {
        var name = String(tab || ''), s = String(want || 'present');
        if (RENAMEABLE_TABS.indexOf(name) < 0) throw new Error('Not a tab the harness renames: ' + name);
        if (s !== 'renamed' && s !== 'present') throw new Error('state must be renamed or present');
        var target = state.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID;
        var book = target && state.books[target];
        if (!book) throw new Error('There is no sandbox target book to change.');
        var here = sheetByName(book, name), away = sheetByName(book, name + RENAMED_SUFFIX);
        if (s === 'renamed' && here) here.name = name + RENAMED_SUFFIX;
        if (s === 'present' && away && !here) away.name = name;
        if (opts.onCommit) opts.onCommit(state, { kind: 'harness', fn: 'setTabState ' + name + ' ' + s });
        return { tab: name, state: sheetByName(book, name) ? 'present' : (sheetByName(book, name + RENAMED_SUFFIX) ? 'renamed' : 'absent') };
      },

      /** The second (synthetic) spreadsheet the 'other-book' fixture lists in
       *  PORTAL_OTHER_SPREADSHEET_IDS, made unreadable the same ways as the
       *  target (D11): 'trashed', 'unavailable', 'unconfirmed' or 'available'.
       *  The portal's target is not touched. */
      setOtherBookState: function (want) {
        var s = String(want || 'available');
        if (OTHER_BOOK_STATES.indexOf(s) < 0) throw new Error('Unknown other-book state: ' + s);
        var id = state.harness.otherBook && state.harness.otherBook.id;
        if (!id || !state.books[id]) throw new Error('There is no second sandbox book; seed with the other-book fixture.');
        var book = state.books[id], file = state.drive.files[id] || null;
        book.trashed = false; delete book.unavailable;
        if (file) { file.trashed = false; delete file.unavailable; delete file.driveSilent; }
        if (s === 'trashed') { book.trashed = true; if (file) file.trashed = true; }
        else if (s === 'unavailable') { book.unavailable = true; if (file) file.unavailable = true; }
        else if (s === 'unconfirmed') { if (file) file.driveSilent = true; }
        state.harness.otherBook.state = s;
        if (opts.onCommit) opts.onCommit(state, { kind: 'harness', fn: 'setOtherBookState ' + s });
        return { state: s, id: id };
      },
      otherBookState: function () {
        var o = state.harness.otherBook;
        return o && o.id ? (o.state || 'available') : '';
      },

      /** Change 20 SKILL VALIDATION QUEUE under an open page, as somebody
       *  editing the tracker would (cleanup P5): a decided, RETURNED invented
       *  row is inserted above the first data row, so every request moves
       *  down one row. A decision the page then sends for the row number it
       *  read finds another request there, and rule V refuses it ("This
       *  request has changed since you opened it. Nothing was written.").
       *  The desk is unchanged otherwise: the new row is not OPEN.
       *  Synthetic sandbox book only. */
      shiftQueue: function () {
        var target = state.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID;
        var book = target && state.books[target];
        if (!book) throw new Error('There is no sandbox target book to change.');
        var sd = sheetByName(book, '20 SKILL VALIDATION QUEUE');
        if (!sd) throw new Error('The sandbox has no 20 SKILL VALIDATION QUEUE tab.');
        var n = (Number(state.harness.queueShifts) || 0) + 1;
        sd.grid.splice(4, 0, rowByHeader(sd, {
          'READY DATE': nyDate(2026, 8, 1, 9, 0), 'TRAINEE': 'Sam Ledger', 'SKILL ID': 'SK-6', 'DOMAIN': 'Trauma',
          'SKILL': 'Tourniquet', 'EVIDENCE SUMMARY': 'STAGING (invented): a decided row put at the top of the queue.',
          'DECISION': 'Return for more evidence', 'DECIDED BY': 'Staging Division Chief',
          'DECISION DATE': nyDate(2026, 8, 2, 9, 0),
          'RATIONALE': 'STAGING (invented): rows moved under an open page.', 'RECORD STATUS': 'RETURNED',
          'LAST EVIDENCE DATE': nyDate(2026, 8, 1, 9, 0), 'REQUEST ID': 'STG-QR-MOVED-' + n
        }));
        state.harness.queueShifts = n;
        if (opts.onCommit) opts.onCommit(state, { kind: 'harness', fn: 'shiftQueue' });
        return { inserted: 5, moved: n };
      },

      /** STAGING pointed at a book that is not the remembered sandbox - the
       *  case the server treats as read only (mayWriteV1_() false). The target
       *  stays the synthetic sandbox; only the portal's memory of which book
       *  is the sandbox (PORTAL_STAGING_SPREADSHEET_ID) is taken away, and
       *  put back with remembered = true. */
      setSandboxRemembered: function (remembered) {
        var props = state.scriptProperties;
        var held = state.harness.sandboxForgotten || null;
        if (remembered) {
          if (held && held.id) props.PORTAL_STAGING_SPREADSHEET_ID = held.id;
          delete state.harness.sandboxForgotten;
        } else if (!held) {
          state.harness.sandboxForgotten = { id: props.PORTAL_STAGING_SPREADSHEET_ID || '' };
          delete props.PORTAL_STAGING_SPREADSHEET_ID;
        }
        if (opts.onCommit) opts.onCommit(state, { kind: 'harness', fn: 'setSandboxRemembered ' + !!remembered });
        return { remembered: !state.harness.sandboxForgotten };
      },

      /** Harness-level script property (mode switch etc.). Synthetic book only. */
      setScriptProperty: function (k, v) {
        if (v === null || v === undefined) delete state.scriptProperties[k];
        else state.scriptProperties[k] = String(v);
        if (opts.onCommit) opts.onCommit(state, { kind: 'harness', fn: 'setScriptProperty ' + k });
      },

      summary: function () {
        var target = state.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID || '';
        var book = state.books[target];
        return {
          mode: state.scriptProperties.PORTAL_MODE || '(unset)',
          target: target, targetName: book ? book.name : '',
          tabs: book ? book.sheets.map(function (s) {
            var last = 0;
            for (var r = s.grid.length - 1; r >= 0; r--) {
              if ((s.grid[r] || []).some(function (v) { return v !== '' && v !== null && v !== undefined; })) { last = r + 1; break; }
            }
            return { name: s.name, lastRow: last };
          }) : [],
          clock: state.harness.clock || null,
          book: rt.bookState(),
          otherBook: rt.otherBookState(),
          now: rt.now().toISOString(),
          outbox: state.outbox.length,
          tripwires: state.tripwires.slice(-50),
          notes: state.notes.slice(-50),
          executions: state.executions.slice(-40),
          leadership: {
            division: state.scriptProperties.PORTAL_DIVISION_EMAILS || '',
            medical: state.scriptProperties.PORTAL_MEDICAL_EMAILS || '',
            supervisors: state.scriptProperties.PORTAL_SUPERVISORS || ''
          }
        };
      }
    };
    return rt;
  }

  /* ---------------------------------------------------------------------- *
   *  Seeding: the portal's OWN setUpStaging(), run inside the emulator
   * ---------------------------------------------------------------------- */
  /**
   * 1. setUpStaging() runs as if from the script editor by the Training
   *    Division test identity. It creates the sandbox book with the portal's
   *    own invented people and points the portal at it (STAGING mode).
   * 2. Harness post-processing, on the synthetic book only:
   *      every "@example.org" address the portal's seed writes becomes
   *      "@staging.invalid" (the harness rule: invented people, test domain);
   * 3. Harness configuration (script properties, as an operator would set
   *    them): who is Medical Director and who supervises which shift.
   * Nothing here reads or references production.
   */
  function seedStaging(rt, options) {
    var o = options || {};
    var division = identityByKey('division').email;
    rt.replaceState(GE.emptyState());
    if (o.clock) rt.setClock(o.clock);
    var r = rt.editorRun(division, 'setUpStaging', []);
    if (r.error) throw new Error('setUpStaging() failed inside the emulator: ' + (r.error.message || r.error));

    var state = rt.state();
    var target = state.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID;
    var book = state.books[target];
    if (!book) throw new Error('setUpStaging() did not leave PORTAL_TARGET_SPREADSHEET_ID pointing at a book.');
    var rewrites = 0;
    book.sheets.forEach(function (sd) {
      sd.grid.forEach(function (row) {
        if (!row) return;
        for (var c = 0; c < row.length; c++) {
          if (typeof row[c] === 'string' && /@example\.org\b/i.test(row[c])) {
            row[c] = row[c].replace(/@example\.org\b/gi, '@' + DOMAIN);
            rewrites++;
          }
        }
      });
    });
    state.scriptProperties.PORTAL_DIVISION_EMAILS = division;
    state.scriptProperties.PORTAL_MEDICAL_EMAILS = identityByKey('medical').email;
    var sup = {};
    sup[identityByKey('supervisor').email] = 'A';
    sup[identityByKey('supervisorb').email] = 'B';
    state.scriptProperties.PORTAL_SUPERVISORS = JSON.stringify(sup);
    var applied = [];
    (o.fixtures || []).forEach(function (f) {
      if (!FIXTURES[f]) throw new Error('Unknown fixture: ' + f);
      FIXTURES[f](book, state);
      applied.push(f);
    });
    state.harness.seed = {
      how: 'setUpStaging() run in the emulator as ' + division + ', then example.org -> ' + DOMAIN +
           ' (' + rewrites + ' cells), then leadership script properties' +
           (applied.length ? ', then fixture(s): ' + applied.join(', ') : ''),
      fixtures: applied,
      at: new GE.RealDate().toISOString(), setUpStagingSaid: String(r.result || '').split('\n')[0]
    };
    return state.harness.seed;
  }

  /* ---------------------------------------------------------------------- *
   *  Optional fixtures — synthetic rows in PRODUCTION-SHAPED tabs
   * ---------------------------------------------------------------------- */
  /* setUpStaging() builds 04 URGENT CONCERNS RAW with an invented header that
     ends in production's RESOLUTION (TCO), DATE CLOSED, STATUS and OWNER. The
     live tab's header row (verified from the 2026-12-02 snapshot by header
     name only) has fourteen, including CATEGORY, which the Medical Director's
     screen also shows. This fixture replaces that one tab with the production
     header row and
     invented rows that exercise each branch of rule U (D9: only a non-blank
     RESOLUTION (TCO) closes a concern): open, resolved (Jamie Rivers),
     marked Resolved by STATUS with no resolution - still open, with a note
     (Sam Ledger), and a row with no trainee named. */
  var PROD_URGENT_HEADERS = ['Timestamp', 'TRAINING OFFICER CONTACTED', 'Reporter', 'Role', 'Trainee', 'Date',
    'Shift', 'Category', 'What Happened', 'Action Taken', 'RESOLUTION (TCO)', 'DATE CLOSED', 'STATUS', 'OWNER'];
  function nyDate(y, m, d, H, M) { return new GE.RealDate(GE.zonedToUtc(y, m, d, H || 0, M || 0, 0, GE.DEFAULT_TZ)); }

  /* Header rows of the production tabs, by name only (A's 2026-12-02 schema
     of the snapshot; no data rows). A blank cell in a header is ''. */
  var PROD_DQ_HEADERS = ['Raised', 'TRAINEE', 'What it is', 'OWNER', '', 'Due', 'DECISION', 'DECIDED BY',
    'Decided on', 'STATUS'];
  var PROD_DECISIONS_HEADERS = ['TIMESTAMP', 'FILED BY', 'ROLE', 'TRAINEE', 'ITEM TYPE', 'DECISION', 'RATIONALE',
    'EFFECTIVE DATE', 'PHASE AT DECISION'];
  var PROD_EVAL_HEADERS = ['Timestamp', 'FTO', 'Trainee', 'Level', 'Entry Profile', 'Phase', 'Shift Date', 'Shift',
    'Unit / Station', 'Calls Run', 'Trainee Role', 'Focus Area', 'Assessment', 'Treatment', 'Communication',
    'Documentation', 'Scene Leadership', 'Professionalism', 'Scored 1 or 5', 'Documented Situation', 'Call Numbers',
    'Strength', 'Improve', 'Next Shift Focus', 'Skills Progressed', 'Red Flag', 'Red Flag Detail', 'CS Issue',
    'Documentation Issue', 'NRT', 'Prior Coaching', 'Still Not Improving', 'Advancement Review', 'TO Review',
    'Clinical Disagreement'];

  function sheetByName(book, name) {
    return book.sheets.filter(function (s) { return s.name === name; })[0] || null;
  }
  /** The tab, created the way the emulator creates one if the seed has none. */
  function ensureSheet(book, name) {
    var sd = sheetByName(book, name);
    if (sd) return sd;
    var id = 0;
    for (var i = 0; i < name.length; i++) id = (id * 31 + name.charCodeAt(i)) % 2000000000;
    sd = { sheetId: id, name: name, grid: [['STAGING — invented data. Not a personnel record.']], maxRows: 1000,
           maxCols: 26, frozenRows: 4, frozenCols: 0, hidden: false, validations: {}, formulas: {}, notes: {} };
    book.sheets.push(sd);
    return sd;
  }
  /** Replace a tab's header (row 4) and data (row 5 on), keeping its banner. */
  function setTab(sd, headers, rows) {
    var banner = (sd.grid[0] || []).slice();
    sd.grid = [banner.length ? banner : ['STAGING — invented data. Not a personnel record.'], [], [], headers.slice()]
      .concat(rows.map(function (r) { return r.slice(); }));
    sd.formulas = {};
    sd.maxCols = Math.max(sd.maxCols || 26, headers.length);
  }
  function rowsOf(sd) {
    var headers = (sd.grid[3] || []).map(function (h) { return String(h == null ? '' : h).trim().toUpperCase(); });
    var rows = sd.grid.slice(4).filter(function (r) {
      return r && r.some(function (v) { return v !== '' && v !== null && v !== undefined; });
    });
    return { headers: headers, rows: rows };
  }
  var DAY_MS = 24 * 3600 * 1000;

  /* Header of 17 TRAINEE ARCHIVE as the tracker writes it (Code.gs,
     archiveTrainee: appendRowsHeaderMappedV20_1_ on TAB.ARCHIVE). */
  var PROD_ARCHIVE_HEADERS = ['DATE ARCHIVED', 'TRAINEE', 'LEVEL', 'ENTRY PROFILE', 'FTO', 'PHASE AT EXIT',
    'FINAL STATUS', 'EVALS LOGGED', 'NOTES'];
  var OTHER_BOOK_NAME = 'SCEMS STAGING — second tracker (invented)';
  var OTHER_BOOK_ID = 'STGOTHER' + '000000000000000000000000000000000002';

  /** Drop one column (by header, row 4) from a tab, data and all. */
  function dropColumn(sd, header) {
    var at = (sd.grid[3] || []).map(function (h) { return String(h == null ? '' : h).trim().toUpperCase(); })
      .indexOf(header.toUpperCase());
    if (at < 0) return false;
    sd.grid.forEach(function (r, i) { if (i >= 3 && r && r.length > at) r.splice(at, 1); });
    sd.formulas = {};
    return true;
  }
  /** A row for a tab, its cells placed by header name (row 4). */
  function rowByHeader(sd, values) {
    var hs = (sd.grid[3] || []).map(function (h) { return String(h == null ? '' : h).trim().toUpperCase(); });
    var r = hs.map(function () { return ''; });
    Object.keys(values).forEach(function (k) {
      var at = hs.indexOf(k.toUpperCase());
      if (at >= 0) r[at] = values[k];
    });
    return r;
  }

  /* One cell of a matrix row (05 SKILLS PROGRESS, header on row 4) for a
   * trainee and SKILL ID, for the review fixtures. */
  function setMatrixCell(book, fixture, trainee, skillId, header, value) {
    var m = sheetByName(book, '05 SKILLS PROGRESS');
    if (!m) throw new Error('fixture ' + fixture + ': no 05 SKILLS PROGRESS tab');
    var h = (m.grid[3] || []).map(String);
    var ti = h.indexOf('TRAINEE'), si = h.indexOf('SKILL ID'), ci = h.indexOf(header);
    if (ti < 0 || si < 0 || ci < 0) throw new Error('fixture ' + fixture + ': 05 SKILLS PROGRESS has no ' + header);
    var row = null;
    for (var i = 4; i < m.grid.length; i++) {
      if (m.grid[i] && m.grid[i][ti] === trainee && m.grid[i][si] === skillId) { row = m.grid[i]; break; }
    }
    if (!row) throw new Error('fixture ' + fixture + ': no matrix row for ' + skillId);
    row[ci] = value;
  }

  var FIXTURES = {
    /* Joint review PJ13: form links ON with the Training Decision Record not
     * cached, so the Division's "Decisions due" offers its link on request
     * (decisionRecordLinkV1). The registered forms are production forms that
     * the emulator never opens (FormApp.openById is refused and recorded as a
     * tripwire), so the link that comes back is the plain form address. */
    'form-links-on': function (book, state) {
      state.scriptProperties.PORTAL_FORM_LINKS = 'ON';
      delete state.scriptProperties.PORTAL_FORM_URL_DECISION_RECORD;
      delete state.scriptProperties.PORTAL_FORM_FIELDS_DECISION_RECORD;
    },

    /* Joint review PJ19: a second open Division item for Sam Ledger (after
     * md-decisions): an Advancement review raised by the same evaluation as
     * the NRT outcome, as the tracker's queueAdd_ writes one row per flag.
     * The Division's "Decisions due" then has two cards for one trainee. */
    'sam-two-items': function (book) {
      var dq = sheetByName(book, '12 DECISION QUEUE');
      if (!dq) throw new Error('fixture sam-two-items: no 12 DECISION QUEUE tab (apply md-decisions first)');
      var r = [nyDate(2026, 8, 18, 9, 0), 'Sam Ledger', 'Advancement review', 'Division Chief of Training', null, '', '', '', 'OPEN'];
      r[4] = new GE.RealDate(r[0].getTime() + 3 * DAY_MS);   // E = A + 3
      dq.grid.push(r);
    },

    'prod-urgent': function (book) {
      var sd = book.sheets.filter(function (s) { return s.name === '04 URGENT CONCERNS RAW'; })[0];
      if (!sd) throw new Error('fixture prod-urgent: no 04 URGENT CONCERNS RAW tab');
      var rows = [
        [nyDate(2026, 8, 17, 14, 10), 'Yes', 'Dana Whitlock', 'FTO', 'Alex Bramble', nyDate(2026, 8, 17), 'A', 'Medication',
         'STAGING (invented): correct medication drawn at the wrong concentration; caught on the second check before administration.',
         'Held from medication administration pending review.', '', '', '', ''],
        [nyDate(2026, 8, 18, 9, 30), 'Yes', 'Marcus Vane', 'FTO', 'Priya Okafor', nyDate(2026, 8, 18), 'B', 'Airway',
         'STAGING (invented): second intubation attempt made without calling for help.',
         'Debriefed on scene.', '', '', 'Open', 'Training Division'],
        [nyDate(2026, 8, 10, 22, 0), 'Yes', 'Dana Whitlock', 'FTO', 'Jamie Rivers', nyDate(2026, 8, 10), 'A', 'Scene safety',
         'STAGING (invented): stepped into the traffic lane before the scene was blocked.',
         'Coached on shift.', 'Resolved on shift.', nyDate(2026, 8, 11), 'Closed', 'Training Division'],
        [nyDate(2026, 8, 12, 7, 15), 'No', 'Supervisor A', 'Supervisor', 'Sam Ledger', nyDate(2026, 8, 12), 'A', 'Conduct',
         'STAGING (invented): late to shift briefing twice in one week.',
         'Spoke with the trainee.', '', '', 'Resolved', ''],
        [nyDate(2026, 8, 19, 6, 40), 'Yes', 'Dana Whitlock', 'FTO', '', nyDate(2026, 8, 19), 'A', 'Medication',
         'STAGING (invented): concern filed with the trainee field left blank.',
         '', '', '', '', '']
      ];
      var banner = (sd.grid[0] || []).slice();
      sd.grid = [banner, [], [], PROD_URGENT_HEADERS.slice()].concat(rows);
      sd.maxCols = Math.max(sd.maxCols, PROD_URGENT_HEADERS.length);
    },

    /* The Medical Director's decision flow, in production shape.
     *
     * 12 DECISION QUEUE with the LIVE header row, including its blank E and
     * the labels from E on sitting one column to the right of their data
     * (A-D04 / B-13): the data is what the tracker writes - A raised, B
     * trainee, C item, D owner, E due (=A+3), F decision, G decided by, H
     * decided on, I status. Rows (sandbox clock 2026-08-19 10:00 ET):
     *   Jamie Rivers  Clinical disagreement, raised 08-14 - OVERDUE
     *   Alex Bramble  Clinical disagreement, raised 08-18 - inside the window
     *   Theo Marsh    Advancement review (Paramedic, Phase 4: the two-key
     *                 release, owner decision D-2) raised by their 08-16
     *                 evaluation, the Division Chief's key filed 08-17,
     *                 AWAITING MEDICAL DIRECTOR - due inside 24 hours
     *   Sam Ledger    NRT outcome - a Division item, not routed to the MD
     *   Alex Bramble  an older clinical item, decided and CLOSED
     * 16 DECISIONS RAW (production header) holds the decision records those
     * rows imply, including the Division key for Priya Okafor (Advanced EMT,
     * Phase 4), who under D-2 is released on that key alone and has nothing
     * routed to the Medical Director. 02 FTO SHIFT EVAL RAW (production
     * header; the seed's own evaluations, Theo's 08-16 one among them, are
     * carried over column by column) gains the two evaluations that raised
     * the clinical items. This replaces the whole of 12 and 16, so the
     * seed's own rows there are written again here. Every person and word
     * is invented. */
    'md-decisions': function (book) {
      var dq = ensureSheet(book, '12 DECISION QUEUE');
      var q = [
        [nyDate(2026, 8, 14, 16, 20), 'Jamie Rivers', 'Clinical disagreement : Medical Director review',
         'Division Chief of Training', null, '', '', '', 'OPEN'],
        [nyDate(2026, 8, 18, 7, 30), 'Alex Bramble', 'Clinical disagreement : Medical Director review',
         'Division Chief of Training', null, '', '', '', 'OPEN'],
        [nyDate(2026, 8, 16, 12, 30), 'Theo Marsh', 'Advancement review',
         'Division Chief of Training', null, '', 'AWAITING MEDICAL DIRECTOR', '', 'OPEN'],
        [nyDate(2026, 8, 18, 9, 0), 'Sam Ledger', 'NRT outcome : extend / reassign / release',
         'Division Chief of Training', null, '', '', '', 'OPEN'],
        [nyDate(2026, 8, 3, 15, 0), 'Alex Bramble', 'Clinical disagreement : Medical Director review',
         'Division Chief of Training', null, 'Approved', 'Medical Director', nyDate(2026, 8, 5, 9, 0), 'CLOSED']
      ];
      q.forEach(function (r) { r[4] = new GE.RealDate(r[0].getTime() + 3 * DAY_MS); });   // E = A + 3
      setTab(dq, PROD_DQ_HEADERS, q);
      q.forEach(function (r, i) {
        var row = 5 + i;
        dq.formulas[row + ':5'] = '=IF(A' + row + '="","",A' + row + '+3)';
      });

      var dec = ensureSheet(book, '16 DECISIONS RAW');
      setTab(dec, PROD_DECISIONS_HEADERS, [
        [nyDate(2026, 8, 5, 9, 0), 'Staging Medical Director', 'Medical Director', 'Alex Bramble',
         'Clinical disagreement', 'Approved',
         'STAGING (invented): the FTO assessment stands; reassess airway management next phase.', '', 'Phase 3'],
        [nyDate(2026, 8, 17, 10, 40), 'Staging Division Chief', 'Division Chief of Training', 'Theo Marsh',
         'Advancement review', 'Released',
         'STAGING (invented): Phase 4 objectives met and every matrix skill signed off.', '', 'Phase 4'],
        [nyDate(2026, 8, 17, 10, 45), 'Staging Division Chief', 'Division Chief of Training', 'Priya Okafor',
         'Advancement review', 'Released',
         'STAGING (invented): Phase 4 objectives met; an Advanced EMT needs the Division key only.', '', 'Phase 4']
      ]);

      var ev = sheetByName(book, '02 FTO SHIFT EVAL RAW');
      var carried = [];
      if (ev) {
        var seed = rowsOf(ev);
        carried = seed.rows.map(function (r) {
          return PROD_EVAL_HEADERS.map(function (h) {
            var at = seed.headers.indexOf(h.toUpperCase());
            return at < 0 ? '' : (r[at] === undefined ? '' : r[at]);
          });
        });
      } else {
        ev = ensureSheet(book, '02 FTO SHIFT EVAL RAW');
      }
      function evalRow(at, fto, trainee, level, phase, scores, strength, improve, flags) {
        // at = [y, m, d, H, M] in the script's zone, so the demo (browser zone) agrees with the server
        var r = PROD_EVAL_HEADERS.map(function () { return ''; });
        function put(h, v) { r[PROD_EVAL_HEADERS.indexOf(h)] = v; }
        put('Timestamp', nyDate(at[0], at[1], at[2], at[3], at[4])); put('FTO', fto); put('Trainee', trainee);
        put('Level', level); put('Phase', phase); put('Shift Date', nyDate(at[0], at[1], at[2], 12, 0));
        ['Assessment', 'Treatment', 'Communication', 'Documentation', 'Scene Leadership', 'Professionalism']
          .forEach(function (h, i) { put(h, scores[i]); });
        put('Strength', strength); put('Improve', improve);
        ['Red Flag', 'NRT', 'Advancement Review', 'TO Review', 'Clinical Disagreement']
          .forEach(function (h) { put(h, flags[h] || 'No'); });
        return r;
      }
      carried.push(evalRow([2026, 8, 14, 16, 5], 'Dana Whitlock', 'Jamie Rivers', 'Paramedic', 'Phase 2',
        [3, 3, 4, 3, 3, 4],
        'STAGING (invented): calm, organised scene; good rapport with the family.',
        'STAGING (invented): FTO and trainee disagreed on the rhythm interpretation before the second shock.',
        { 'Clinical Disagreement': 'Yes' }));
      carried.push(evalRow([2026, 8, 18, 7, 10], 'Dana Whitlock', 'Alex Bramble', 'EMT', 'Phase 3',
        [4, 3, 4, 3, 3, 4],
        'STAGING (invented): thorough secondary survey.',
        'STAGING (invented): FTO judged the spinal motion restriction decision differently from the trainee.',
        { 'Clinical Disagreement': 'Yes' }));
      setTab(ev, PROD_EVAL_HEADERS, carried);
    },

    /* Both release authorisations on file for Theo Marsh (Paramedic, Phase 4
     * since 2026-07-20; owner decision D-2: the two-key release is for a
     * Paramedic only): the Division Chief of Training and the Medical
     * Director, filed by two different (invented) people after Theo's
     * Advancement review was raised, on a 16 DECISIONS RAW with the
     * production header, and that review closed on 12 the way the tracker
     * closes it. Used to walk a two-key release through to the end. Other
     * rows on 16 (Priya Okafor's Division key) stay. */
    'dual-keys': function (book) {
      var dec = ensureSheet(book, '16 DECISIONS RAW');
      var have = rowsOf(dec);
      var keep = have.headers.join('|') === PROD_DECISIONS_HEADERS.map(function (h) { return h.toUpperCase(); }).join('|')
        ? have.rows : [];
      keep = keep.filter(function (r) { return !(r[3] === 'Theo Marsh' && r[4] === 'Advancement review'); });
      setTab(dec, PROD_DECISIONS_HEADERS, keep.concat([
        [nyDate(2026, 8, 17, 10, 40), 'Staging Division Chief', 'Division Chief of Training', 'Theo Marsh',
         'Advancement review', 'Released',
         'STAGING (invented): Phase 4 objectives met and every matrix skill signed off.', '', 'Phase 4'],
        [nyDate(2026, 8, 18, 14, 5), 'Staging Medical Director', 'Medical Director', 'Theo Marsh',
         'Advancement review', 'Released',
         'STAGING (invented): concur; cleared for independent Paramedic practice.', '', 'Phase 4']
      ]));
      var dq = sheetByName(book, '12 DECISION QUEUE');
      if (dq) {
        dq.grid.forEach(function (r, i) {
          if (i < 4 || !r || r[1] !== 'Theo Marsh' || r[2] !== 'Advancement review' || r[5]) return;
          r[5] = 'Released'; r[6] = 'Training + Medical Director'; r[7] = nyDate(2026, 8, 18, 14, 6); r[8] = 'CLOSED';
        });
      }
    },

    /* Shift in production shape (rule S, D10): 01 TRAINEE MASTER has no
     * SHIFT column, and 22 FTO ROSTER carries each FTO's SHIFT. A trainee's
     * shift is then their assigned FTO's: Dana Whitlock A (Jamie Rivers,
     * Alex Bramble, Theo Marsh), Marcus Vane B (Priya Okafor). Sam Ledger
     * has no FTO, so their shift is not recorded anywhere: the supervisors see
     * a count, the Training Division sees the name. */
    'prod-shift': function (book) {
      var m = sheetByName(book, '01 TRAINEE MASTER');
      if (!m || !dropColumn(m, 'SHIFT')) throw new Error('fixture prod-shift: 01 TRAINEE MASTER has no SHIFT column to take away');
      var ro = sheetByName(book, '22 FTO ROSTER');
      if (!ro) throw new Error('fixture prod-shift: no 22 FTO ROSTER tab');
      var have = rowsOf(ro);
      var iFto = have.headers.indexOf('FTO');
      var shiftOf = { 'Dana Whitlock': 'A', 'Marcus Vane': 'B' };
      setTab(ro, (ro.grid[3] || []).concat(['SHIFT']), have.rows.map(function (r) {
        return r.concat([shiftOf[r[iFto]] || '']);
      }));
    },

    /* 17 TRAINEE ARCHIVE (check 3), production header, invented rows:
     * Morgan Tally archived twice (left in May, archived again in July after
     * a short return), Rosa Quill archived in March (and still on the master
     * as Cleared / Independent). Morgan Tally also has one evaluation on 02,
     * so the read-only record the Division opens from the archive has
     * something in it. */
    'archive': function (book) {
      var ar = ensureSheet(book, '17 TRAINEE ARCHIVE');
      setTab(ar, PROD_ARCHIVE_HEADERS, [
        [nyDate(2026, 5, 9, 12, 0), 'Morgan Tally', 'EMT', 'A', 'Marcus Vane', 'Phase 2', 'Resigned', 3,
         'STAGING (invented): archive note - left the programme in Phase 2.'],
        [nyDate(2026, 3, 5, 12, 0), 'Rosa Quill', 'Paramedic', 'C', 'Marcus Vane', 'Phase 4', 'Cleared / Independent', 14,
         'STAGING (invented): archive note - cleared for independent practice.'],
        [nyDate(2026, 7, 2, 12, 0), 'Morgan Tally', 'EMT', 'A', 'Dana Whitlock', 'Phase 1', 'Closed / Released', 1,
         'STAGING (invented): archive note - returned briefly and released again.']
      ]);
      var ev = sheetByName(book, '02 FTO SHIFT EVAL RAW');
      if (!ev) throw new Error('fixture archive: no 02 FTO SHIFT EVAL RAW tab');
      ev.grid.push(rowByHeader(ev, {
        'TIMESTAMP': nyDate(2026, 4, 20, 18, 0), 'FTO': 'Marcus Vane', 'TRAINEE': 'Morgan Tally', 'LEVEL': 'EMT',
        'PHASE': 'Phase 2', 'SHIFT DATE': nyDate(2026, 4, 20, 12, 0), 'ASSESSMENT': 3, 'TREATMENT': 3,
        'COMMUNICATION': 3, 'DOCUMENTATION': 2, 'SCENE LEADERSHIP': 3, 'PROFESSIONALISM': 4,
        'STRENGTH': 'STAGING (invented): archived-record probe - steady patient assessment.',
        'IMPROVE': 'STAGING (invented): documentation completed late.',
        'CLINICAL DISAGREEMENT': 'No', 'ADVANCEMENT REVIEW': 'No'
      }));
    },

    /* Rule G on the desk (cleanup P5): an OPEN request for Jamie Rivers'
     * 12-lead acquisition (SK-3), which the matrix reads IN PROGRESS although
     * its counts (3/1/2/1) meet the catalog bars (1/1/1/1). The tracker has
     * not marked it READY FOR VALIDATION, so the desk card, the decision
     * screen and the person screen offer approval only as an override. It
     * sits behind the seed's READY requests (Tourniquet, Intubation). */
    'gate-override': function (book) {
      var q = sheetByName(book, '20 SKILL VALIDATION QUEUE');
      if (!q) throw new Error('fixture gate-override: no 20 SKILL VALIDATION QUEUE tab');
      q.grid.push(rowByHeader(q, {
        'READY DATE': nyDate(2026, 8, 18, 9, 0), 'TRAINEE': 'Jamie Rivers', 'SKILL ID': 'SK-3', 'DOMAIN': 'Cardiac',
        'SKILL': '12-lead acquisition',
        'EVIDENCE SUMMARY': '3 of 1 successful   1 of 1 independent   2 of 1 separate days   1 of 1 different FTOs',
        'RECORD STATUS': 'OPEN', 'LAST EVIDENCE DATE': nyDate(2026, 8, 12, 9, 0), 'REQUEST ID': 'STG-QR-3'
      }));
    },

    /* Review F1 (cleanup review): the matrix stops calling Jamie Rivers'
     * Intubation (SK-2) READY FOR VALIDATION - READINESS IN PROGRESS - while
     * its OPEN request (STG-QR-1) stays on the queue. Applied by a reset
     * under an open page, it is the matrix changing after the page read the
     * desk: a plain approval prepared there is refused as changed. */
    'gate-not-ready-now': function (book) {
      setMatrixCell(book, 'gate-not-ready-now', 'Jamie Rivers', 'SK-2', 'READINESS', 'IN PROGRESS');
    },

    /* Review F3 (cleanup review): Jamie Rivers' Intubation (SK-2) reads
     * READINESS READY FOR VALIDATION with SIGN-OFF EXPIRED, the tracker
     * rebuild's revalidation state. It is not signed off: the desk offers the
     * plain approval. */
    'signoff-expired': function (book) {
      setMatrixCell(book, 'signoff-expired', 'Jamie Rivers', 'SK-2', 'SIGN-OFF', 'EXPIRED');
    },

    /* A second synthetic spreadsheet listed in PORTAL_OTHER_SPREADSHEET_IDS
     * (D11), holding one more evaluation for Jamie Rivers on its own
     * 02 FTO SHIFT EVAL RAW (same header as the sandbox). Its state is set
     * with setOtherBookState / POST /__staging/otherbook: in the Drive
     * trash, cannot be opened, or Drive not answering. Only ever this
     * invented book: registered in the emulator's books and Drive files, so
     * reaching for it is never a tripwire. */
    'other-book': function (book, state) {
      if (!state) throw new Error('fixture other-book: needs the emulator state');
      var ev = sheetByName(book, '02 FTO SHIFT EVAL RAW');
      if (!ev) throw new Error('fixture other-book: no 02 FTO SHIFT EVAL RAW tab');
      var id = OTHER_BOOK_ID;
      var other = { id: id, name: OTHER_BOOK_NAME, tz: book.tz, trashed: false, created: new GE.RealDate(), sheets: [] };
      var sd = { sheetId: 7001, name: '02 FTO SHIFT EVAL RAW',
                 grid: [['STAGING — invented data. Not a personnel record.'], [], [], (ev.grid[3] || []).slice()],
                 maxRows: 1000, maxCols: Math.max(26, (ev.grid[3] || []).length), frozenRows: 4, frozenCols: 0,
                 hidden: false, validations: {}, formulas: {}, notes: {} };
      sd.grid.push(rowByHeader(sd, {
        'TIMESTAMP': nyDate(2026, 8, 15, 19, 0), 'FTO': 'Marcus Vane', 'TRAINEE': 'Jamie Rivers', 'LEVEL': 'Paramedic',
        'PHASE': 'Phase 2', 'SHIFT DATE': nyDate(2026, 8, 15, 12, 0), 'ASSESSMENT': 4, 'TREATMENT': 4,
        'COMMUNICATION': 4, 'DOCUMENTATION': 3, 'SCENE LEADERSHIP': 3, 'PROFESSIONALISM': 4,
        'STRENGTH': 'STAGING (invented): other-book probe - evaluation kept in the second spreadsheet.',
        'IMPROVE': 'STAGING (invented): slow the radio report down.',
        'CLINICAL DISAGREEMENT': 'No', 'ADVANCEMENT REVIEW': 'No'
      }));
      other.sheets.push(sd);
      state.books[id] = other;
      state.drive.files[id] = { id: id, name: other.name, mimeType: 'application/vnd.google-apps.spreadsheet',
                                parents: ['root'], trashed: false };
      state.scriptProperties.PORTAL_OTHER_SPREADSHEET_IDS = id;
      state.harness.otherBook = { id: id, state: 'available' };
    },

    /* Names that pick more than one row of 01 TRAINEE MASTER (post-3b
     * addendum I1-I3 and I7). Every person and word is invented.
     *  - Alex Bramble re-enrolled: a Cleared / Independent row (STG-02-OLD,
     *    Marcus Vane, Phase 4, shift B) ABOVE the active one. Every reader
     *    and writer uses the one ACTIVE row (Dana Whitlock, Phase 3, shift
     *    A); Marcus Vane is not Alex's officer through the cleared row.
     *  - Kai Fern twice: two ACTIVE rows, two people (STG-09 EMT, Dana
     *    Whitlock, shift A, kai.fern.one; STG-10 Paramedic, Marcus Vane,
     *    shift B, kai.fern.two), with name-joined records on 02 (one per FTO,
     *    the same day), 03, 04 and PORTAL COACHING. The trainee, an FTO and a
     *    supervisor get a notice and nothing of the record; the Training
     *    Division and the Medical Director see the record under a caution;
     *    every write keyed by the name is refused and writes nothing.
     *  - 19 SKILL EVIDENCE LOG gains a PERSON ID column and 90 PERSON
     *    REGISTRY two TRAINEE rows (Jamie Rivers STG-T1, Theo Marsh STG-T3).
     *    One 19 row says TRAINEE Jamie Rivers but carries Theo Marsh's PERSON
     *    ID: it is counted, shown and reported as Theo's, as the tracker
     *    counts it (I3).
     *  - One combined skills-log response (STG-RESP-CMB: three skills for
     *    Alex Bramble, one batch, milliseconds apart), which is not a Settle
     *    item (I7), and one response written twice (STG-RESP-DBL: the same
     *    Tourniquet row again ten minutes later), which is. */
    'dup-names': function (book) {
      var m = sheetByName(book, '01 TRAINEE MASTER');
      if (!m) throw new Error('fixture dup-names: no 01 TRAINEE MASTER tab');
      var hm = (m.grid[3] || []).map(function (h) { return String(h == null ? '' : h).trim().toUpperCase(); });
      var ti = hm.indexOf('TRAINEE');
      var at = -1;
      for (var i = 4; i < m.grid.length; i++) if (m.grid[i] && m.grid[i][ti] === 'Alex Bramble') { at = i; break; }
      if (at < 0) throw new Error('fixture dup-names: no Alex Bramble row on 01 TRAINEE MASTER');
      m.grid.splice(at, 0, rowByHeader(m, {
        'TRAINEE': 'Alex Bramble', 'EMPLOYEE ID': 'STG-02-OLD', 'LEVEL': 'EMT', 'ENTRY PROFILE': 'A',
        'ASSIGNED FTO': 'Marcus Vane', 'START DATE': nyDate(2025, 1, 6, 12, 0), 'CURRENT PHASE': 'Phase 4',
        'SET STATUS': 'Cleared / Independent', 'TRAINEE EMAIL': 'alex.bramble@' + DOMAIN,
        'PHASE START DATE': nyDate(2025, 3, 3, 12, 0), 'SHIFT': 'B' }));
      m.grid.push(rowByHeader(m, {
        'TRAINEE': 'Kai Fern', 'EMPLOYEE ID': 'STG-09', 'LEVEL': 'EMT', 'ENTRY PROFILE': 'A', 'ASSIGNED FTO': 'Dana Whitlock',
        'START DATE': nyDate(2026, 7, 1, 12, 0), 'CURRENT PHASE': 'Phase 2', 'SET STATUS': 'Active',
        'TRAINEE EMAIL': 'kai.fern.one@' + DOMAIN, 'PHASE START DATE': nyDate(2026, 8, 3, 12, 0), 'SHIFT': 'A' }));
      m.grid.push(rowByHeader(m, {
        'TRAINEE': 'Kai Fern', 'EMPLOYEE ID': 'STG-10', 'LEVEL': 'Paramedic', 'ENTRY PROFILE': 'B', 'ASSIGNED FTO': 'Marcus Vane',
        'START DATE': nyDate(2026, 6, 1, 12, 0), 'CURRENT PHASE': 'Phase 3', 'SET STATUS': 'Active',
        'TRAINEE EMAIL': 'kai.fern.two@' + DOMAIN, 'PHASE START DATE': nyDate(2026, 7, 15, 12, 0), 'SHIFT': 'B' }));

      function add(tab, values) {
        var sd = sheetByName(book, tab);
        if (!sd) throw new Error('fixture dup-names: no ' + tab + ' tab');
        sd.grid.push(rowByHeader(sd, values));
        return sd;
      }
      add('02 FTO SHIFT EVAL RAW', { 'TIMESTAMP': nyDate(2026, 8, 17, 19, 0), 'FTO': 'Dana Whitlock', 'TRAINEE': 'Kai Fern',
        'LEVEL': 'EMT', 'PHASE': 'Phase 2', 'SHIFT DATE': nyDate(2026, 8, 17, 12, 0), 'ASSESSMENT': 3, 'TREATMENT': 3,
        'COMMUNICATION': 4, 'DOCUMENTATION': 3, 'SCENE LEADERSHIP': 3, 'PROFESSIONALISM': 4,
        'STRENGTH': 'STAGING (invented): Kai Fern probe - an evaluation filed by Dana Whitlock.',
        'IMPROVE': 'STAGING (invented): slow the primary survey down.',
        'CLINICAL DISAGREEMENT': 'No', 'ADVANCEMENT REVIEW': 'No' });
      add('02 FTO SHIFT EVAL RAW', { 'TIMESTAMP': nyDate(2026, 8, 17, 20, 0), 'FTO': 'Marcus Vane', 'TRAINEE': 'Kai Fern',
        'LEVEL': 'Paramedic', 'PHASE': 'Phase 3', 'SHIFT DATE': nyDate(2026, 8, 17, 12, 0), 'ASSESSMENT': 4, 'TREATMENT': 4,
        'COMMUNICATION': 3, 'DOCUMENTATION': 4, 'SCENE LEADERSHIP': 4, 'PROFESSIONALISM': 4,
        'STRENGTH': 'STAGING (invented): Kai Fern probe - an evaluation filed by Marcus Vane.',
        'IMPROVE': 'STAGING (invented): talk the plan out before acting.',
        'CLINICAL DISAGREEMENT': 'No', 'ADVANCEMENT REVIEW': 'No' });
      add('03 SELF-REFLECTION RAW', { 'TIMESTAMP': nyDate(2026, 8, 16, 21, 0), 'TRAINEE': 'Kai Fern',
        'WHAT WENT WELL': 'STAGING (invented): Kai Fern probe - a reflection.', 'WHAT WAS HARD': 'Radio traffic.',
        'WHAT I WANT TO WORK ON': 'Handover.' });
      add('04 URGENT CONCERNS RAW', { 'TIMESTAMP': nyDate(2026, 8, 18, 8, 15), 'CALLED?': 'Yes', 'YOUR NAME': 'Dana Whitlock',
        'TRAINEE INVOLVED': 'Kai Fern',
        'WHAT HAPPENED': 'STAGING (invented): Kai Fern probe - an urgent concern filed under the shared name.',
        'ACTION TAKEN': 'Held from medication administration pending review.', 'OWNER': 'Division Chief of Training' });
      add('PORTAL COACHING', { 'DATE': nyDate(2026, 8, 18, 12, 0), 'TRAINEE': 'Kai Fern', 'FROM': 'Dana Whitlock',
        'NOTE': 'STAGING (invented): Kai Fern probe - a coaching note.', 'ACKNOWLEDGED': '' });

      // PERSON ID on 19 (I3), and the registry TRAINEE rows it points at.
      var ev = sheetByName(book, '19 SKILL EVIDENCE LOG');
      if (!ev) throw new Error('fixture dup-names: no 19 SKILL EVIDENCE LOG tab');
      var he = (ev.grid[3] || []).map(function (h) { return String(h == null ? '' : h).trim().toUpperCase(); });
      if (he.indexOf('PERSON ID') < 0) ev.grid[3] = (ev.grid[3] || []).concat(['PERSON ID']);
      add('90 PERSON REGISTRY', { 'PERSON ID': 'STG-T1', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Jamie Rivers',
        'NORMALIZED NAME': 'jamie rivers', 'EMAIL': 'jamie.rivers@' + DOMAIN, 'ACTIVE': 'Y', 'SOURCE': 'STAGING (invented)' });
      add('90 PERSON REGISTRY', { 'PERSON ID': 'STG-T3', 'TYPE': 'TRAINEE', 'DISPLAY NAME': 'Theo Marsh',
        'NORMALIZED NAME': 'theo marsh', 'EMAIL': 'theo.marsh@' + DOMAIN, 'ACTIVE': 'Y', 'SOURCE': 'STAGING (invented)' });
      function evRow(values, ms) {
        var o = { 'SHIFT DATE': nyDate(2026, 8, 17, 12, 0), 'FTO': 'Dana Whitlock', 'STAGE': 'P', 'OUTCOME': 'Successful',
                  'VALIDATION RESULT': 'ACCEPTED' };
        Object.keys(values).forEach(function (k) { o[k] = values[k]; });
        if (ms !== undefined) o['TIMESTAMP'] = new GE.RealDate(o['TIMESTAMP'].getTime() + ms);
        add('19 SKILL EVIDENCE LOG', o);
      }
      evRow({ 'TIMESTAMP': nyDate(2026, 8, 15, 18, 0), 'SHIFT DATE': nyDate(2026, 8, 15, 12, 0), 'TRAINEE': 'Jamie Rivers',
        'FTO': 'Marcus Vane', 'SKILL': '12-lead acquisition', 'SKILL ID': 'SK-3', 'PERSON ID': 'STG-T3',
        'NOTE': 'STAGING (invented): PERSON ID probe - filed under Jamie Rivers\' name with Theo Marsh\'s PERSON ID.',
        'SOURCE RESPONSE ID': 'STG-RESP-PID' });
      // One combined response: three skills, one batch.
      [['IV access', 'SK-1', 0], ['Intubation', 'SK-2', 4], ['Tourniquet', 'SK-6', 9]].forEach(function (s) {
        evRow({ 'TIMESTAMP': nyDate(2026, 8, 17, 21, 0), 'TRAINEE': 'Alex Bramble', 'SKILL': s[0], 'SKILL ID': s[1],
          'NOTE': 'STAGING (invented): combined skills log - ' + s[0] + '.', 'SOURCE RESPONSE ID': 'STG-RESP-CMB' }, s[2]);
      });
      // One response written twice: the same row again ten minutes later.
      [0, 10].forEach(function (mins) {
        evRow({ 'TIMESTAMP': nyDate(2026, 8, 17, 21, 30 + mins), 'TRAINEE': 'Alex Bramble', 'SKILL': 'Tourniquet',
          'SKILL ID': 'SK-6', 'NOTE': 'STAGING (invented): response written twice - Tourniquet.',
          'SOURCE RESPONSE ID': 'STG-RESP-DBL' });
      });
    }
  };

  return {
    PORTAL_FILE_ORDER: PORTAL_FILE_ORDER,
    BOOK_STATES: BOOK_STATES,
    OTHER_BOOK_STATES: OTHER_BOOK_STATES,
    FIXTURE_NAMES: Object.keys(FIXTURES),
    OTHER_BOOK_ID: OTHER_BOOK_ID,
    IDENTITIES: IDENTITIES,
    OWNER: OWNER,
    DOMAIN: DOMAIN,
    identityByKey: identityByKey,
    createRuntime: createRuntime,
    seedStaging: seedStaging,
    RENAMEABLE_TABS: RENAMEABLE_TABS,
    topLevelFunctionNames: topLevelFunctionNames
  };
}));
