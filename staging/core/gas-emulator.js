/*
 * SCEMS staging harness — Apps Script service emulator.
 *
 * ENVIRONMENT-AGNOSTIC. No Node APIs, no DOM APIs. Runs unchanged under Node
 * (require) and in a browser (window.GasEmulator). Everything it knows about
 * the world is in one plain `state` object that the host (server.js or the
 * single-file demo) persists however it likes.
 *
 * What it emulates, and how faithfully, is listed in staging/README.md.
 * The short version: SpreadsheetApp (in-memory multi-tab workbooks with the
 * value coercion, bounds checks and error messages the real service has),
 * PropertiesService, CacheService, LockService, Session (identity chosen by
 * the harness, never by portal code), Utilities, HtmlService templates,
 * Logger, ScriptApp, read-only DriveApp/FormApp stubs, and MailApp/GmailApp
 * that CAPTURE to an outbox and never send.
 *
 * Anything that would reach outside the staging sandbox — a spreadsheet,
 * form or file id that is not one of ours, UrlFetchApp — is refused and
 * recorded as a TRIPWIRE so the harness can show that the code tried.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GasEmulator = factory();
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var RealDate = Date;
  var DEFAULT_TZ = 'America/New_York';
  var STAGING_DOMAIN = 'staging.invalid';

  /* ------------------------------------------------------------------ *
   *  errors that look like the platform's
   * ------------------------------------------------------------------ */
  function gasError(msg) {
    var e = new Error(msg);
    e.name = 'Exception';
    return e;
  }

  /* ------------------------------------------------------------------ *
   *  state
   * ------------------------------------------------------------------ */
  function emptyState() {
    return {
      schema: 1,
      seq: 1,
      books: {},           // id -> { id, name, tz, trashed, unavailable, sheets: [sheetData] }
      drive: { files: {}, folders: { root: { id: 'root', name: 'My Drive', parent: null } } },
      forms: {},           // staging-created forms only (none by default)
      scriptProperties: {},
      userProperties: {},  // email -> {}
      cache: { script: {}, user: {} },
      triggers: [],
      outbox: [],          // captured MailApp / GmailApp traffic — never sent
      tripwires: [],       // attempts to reach outside the sandbox
      logs: [],            // Logger.log / console.*
      executions: [],      // one line per execution (doGet, rpc, editor run)
      notes: []            // fidelity notes raised at runtime
    };
  }

  /** JSON with Dates preserved as {"$date": iso}. */
  function encodeState(state) {
    return JSON.stringify(state, function (k, v) {
      var raw = this[k];
      if (raw instanceof RealDate) return { $date: isNaN(raw.getTime()) ? null : raw.toISOString() };
      return v;
    });
  }
  function decodeState(text) {
    return JSON.parse(text, function (k, v) {
      if (v && typeof v === 'object' && !Array.isArray(v) && Object.prototype.hasOwnProperty.call(v, '$date') &&
          Object.keys(v).length === 1) {
        return v.$date === null ? new RealDate(NaN) : new RealDate(v.$date);
      }
      return v;
    });
  }
  function nextId(state, prefix) {
    state.seq = (state.seq || 1) + 1;
    var s = String(state.seq);
    var pad = 'STG' + prefix + '0000000000000000000000000000000000000000';
    return (pad.slice(0, 44 - s.length) + s);
  }

  /* ------------------------------------------------------------------ *
   *  time zones, without any host-specific API (Intl is in both)
   * ------------------------------------------------------------------ */
  var dtfCache = {};
  function tzParts(ms, tz) {
    var key = tz || DEFAULT_TZ;
    var f = dtfCache[key] || (dtfCache[key] = new Intl.DateTimeFormat('en-US', {
      timeZone: key, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'long'
    }));
    var p = {};
    f.formatToParts(new RealDate(ms)).forEach(function (x) { p[x.type] = x.value; });
    return { y: +p.year, M: +p.month, d: +p.day, H: (+p.hour) % 24, m: +p.minute, s: +p.second,
             weekday: p.weekday };
  }
  function tzOffsetMinutes(ms, tz) {
    var p = tzParts(ms, tz);
    var asUtc = RealDate.UTC(p.y, p.M - 1, p.d, p.H, p.m, p.s);
    return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
  }
  function zonedToUtc(y, M, d, H, m, s, tz) {
    var guess = RealDate.UTC(y, M - 1, d, H || 0, m || 0, s || 0);
    var off = tzOffsetMinutes(guess, tz);
    var t = guess - off * 60000;
    var off2 = tzOffsetMinutes(t, tz);
    if (off2 !== off) t = guess - off2 * 60000;
    return t;
  }
  function tzShortName(ms, tz) {
    try {
      var p = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' })
        .formatToParts(new RealDate(ms));
      for (var i = 0; i < p.length; i++) if (p[i].type === 'timeZoneName') return p[i].value;
    } catch (e) {}
    return tz;
  }

  var MONTHS = ['January','February','March','April','May','June','July','August','September',
                'October','November','December'];

  /** java.text.SimpleDateFormat, the subset Apps Script scripts use. */
  function formatDate(date, tz, pattern) {
    if (!(date instanceof RealDate)) {
      throw gasError('Cannot find method formatDate(' + typeof date + ',string,string).');
    }
    if (isNaN(date.getTime())) throw gasError('Invalid argument: date');
    var ms = date.getTime();
    var p = tzParts(ms, tz || DEFAULT_TZ);
    function pad(n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; }
    var out = '';
    var re = /'([^']*)'|(y+|M+|d+|H+|h+|k+|K+|m+|s+|S+|E+|a+|z+|Z+|X+|u+|D+)/g;
    var last = 0, mt;
    while ((mt = re.exec(pattern)) !== null) {
      out += pattern.slice(last, mt.index);
      last = re.lastIndex;
      if (mt[1] !== undefined) { out += mt[1] === '' ? "'" : mt[1]; continue; }
      var tok = mt[2], c = tok.charAt(0), n = tok.length;
      switch (c) {
        case 'y': out += n === 2 ? pad(p.y % 100, 2) : pad(p.y, n); break;
        case 'M': out += n >= 4 ? MONTHS[p.M - 1] : n === 3 ? MONTHS[p.M - 1].slice(0, 3) : pad(p.M, n); break;
        case 'd': out += pad(p.d, n); break;
        case 'H': out += pad(p.H, n); break;
        case 'k': out += pad(p.H === 0 ? 24 : p.H, n); break;
        case 'K': out += pad(p.H % 12, n); break;
        case 'h': out += pad(p.H % 12 === 0 ? 12 : p.H % 12, n); break;
        case 'm': out += pad(p.m, n); break;
        case 's': out += pad(p.s, n); break;
        case 'S': out += pad(ms % 1000, 3).slice(0, Math.max(n, 3)); break;
        case 'E': out += n >= 4 ? p.weekday : p.weekday.slice(0, 3); break;
        case 'u': out += String(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
                    .indexOf(p.weekday) + 1); break;
        case 'a': out += p.H < 12 ? 'AM' : 'PM'; break;
        case 'z': out += tzShortName(ms, tz || DEFAULT_TZ); break;
        case 'Z': case 'X': {
          var off = tzOffsetMinutes(ms, tz || DEFAULT_TZ), sign = off < 0 ? '-' : '+';
          off = Math.abs(off);
          out += sign + pad(Math.floor(off / 60), 2) + (c === 'X' && n >= 3 ? ':' : '') + pad(off % 60, 2);
          break;
        }
        case 'D': {
          var start = RealDate.UTC(p.y, 0, 1), cur = RealDate.UTC(p.y, p.M - 1, p.d);
          out += pad(Math.round((cur - start) / 86400000) + 1, n); break;
        }
        default: out += tok;
      }
    }
    return out + pattern.slice(last);
  }

  /* ------------------------------------------------------------------ *
   *  a clock the harness can set, and a Date the portal code will see
   * ------------------------------------------------------------------ */
  /** Returns RealDate when no clock is set. With a clock, `new Date()` and
   *  `Date.now()` read the clock; every other constructor form is untouched,
   *  and `instanceof Date` stays true for every Date in the state. */
  function makeDateClass(nowMs) {
    if (!nowMs) return RealDate;
    class StagingDate extends RealDate {
      constructor() {
        if (arguments.length === 0) super(nowMs());
        else if (arguments.length === 1) super(arguments[0]);
        else super(arguments[0], arguments[1], arguments.length > 2 ? arguments[2] : 1,
                   arguments[3] || 0, arguments[4] || 0, arguments[5] || 0, arguments[6] || 0);
      }
      static now() { return nowMs(); }
      static [Symbol.hasInstance](x) { return x instanceof RealDate; }
    }
    return StagingDate;
  }

  /* ------------------------------------------------------------------ *
   *  values: what a cell holds after a script writes to it
   * ------------------------------------------------------------------ */
  var RE_NUMBER = /^\s*[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?\s*$/;
  var RE_ISO_DATE = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?\s*$/;
  var RE_US_DATE = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?\s*$/;

  /** Google Sheets parses a string written by a script the way it parses a
   *  typed entry: numbers become numbers, TRUE/FALSE booleans, recognisable
   *  dates Dates, and a leading apostrophe forces text (and is not kept). */
  function coerceWrite(v, tz, ctx, where) {
    if (v === null || v === undefined) return '';
    if (v instanceof RealDate) return new RealDate(v.getTime());
    if (typeof v === 'number') return isFinite(v) ? v : (isNaN(v) ? 'NaN' : (v > 0 ? 'Infinity' : '-Infinity'));
    if (typeof v === 'boolean') return v;
    if (typeof v !== 'string') return String(v);
    if (v === '') return '';
    if (v.charAt(0) === "'") return v.slice(1);
    if (v.charAt(0) === '=') {
      if (ctx) ctx.note('FORMULA', 'A script wrote a formula to ' + where +
        '. The emulator stores the text; real Sheets would evaluate it.');
      return v;
    }
    if (RE_NUMBER.test(v)) return Number(v);
    var u = v.trim().toUpperCase();
    if (u === 'TRUE') return true;
    if (u === 'FALSE') return false;
    var m = v.match(RE_ISO_DATE);
    if (m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31) {
      return new RealDate(zonedToUtc(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0), tz));
    }
    m = v.match(RE_US_DATE);
    if (m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31) {
      return new RealDate(zonedToUtc(+m[3], +m[1], +m[2], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0), tz));
    }
    return v;
  }
  function readCell(v) {
    if (v === undefined || v === null) return '';
    if (v instanceof RealDate) return new RealDate(v.getTime());
    return v;
  }
  function isEmpty(v) { return v === undefined || v === null || v === ''; }

  function colLetter(c) {
    var s = '';
    while (c > 0) { var m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); }
    return s;
  }
  function a1(r, c) { return colLetter(c) + r; }
  function parseA1(ref, sd) {
    var s = String(ref).replace(/\$/g, '').trim();
    var bang = s.lastIndexOf('!');
    if (bang >= 0) s = s.slice(bang + 1);
    function one(x) {
      var mm = x.match(/^([A-Za-z]*)(\d*)$/);
      if (!mm) throw gasError('Range not found');
      var col = 0;
      for (var i = 0; i < mm[1].length; i++) col = col * 26 + (mm[1].toUpperCase().charCodeAt(i) - 64);
      return { c: col || null, r: mm[2] ? +mm[2] : null };
    }
    var parts = s.split(':');
    var p1 = one(parts[0]), p2 = parts[1] ? one(parts[1]) : p1;
    var r1 = p1.r || 1, c1 = p1.c || 1;
    var r2 = p2.r || (parts[1] ? sd.maxRows : r1), c2 = p2.c || (parts[1] ? sd.maxCols : c1);
    return { r: r1, c: c1, nr: r2 - r1 + 1, nc: c2 - c1 + 1 };
  }

  /* ------------------------------------------------------------------ *
   *  the service set for ONE execution
   * ------------------------------------------------------------------ */
  /**
   * ctxOpts:
   *   state            the shared state object (mutated in place)
   *   activeUser       Session.getActiveUser().getEmail()  ('' = Google will not say)
   *   effectiveUser    Session.getEffectiveUser().getEmail() (the deployer for a web app)
   *   files            { Index: '<html…>' } for HtmlService.createTemplateFromFile
   *   serviceUrl       what ScriptApp.getService().getUrl() returns
   *   nowMs            optional clock (function returning epoch ms)
   *   label            e.g. 'rpc refreshV1' — stamped on tripwires and logs
   *   scriptTimeZone   defaults to America/New_York (appsscript.json)
   */
  function createServices(ctxOpts) {
    var state = ctxOpts.state;
    var tz = ctxOpts.scriptTimeZone || DEFAULT_TZ;
    var nowMs = ctxOpts.nowMs || function () { return RealDate.now(); };
    var label = ctxOpts.label || '';
    var DateClass = makeDateClass(ctxOpts.nowMs || null);

    var ctx = {
      dirty: false,
      stats: { reads: 0, cellsRead: 0, writes: 0, cellsWritten: 0, opens: 0, sheetsInserted: 0 },
      touch: function () { this.dirty = true; },
      note: function (kind, msg) {
        state.notes.push({ at: new RealDate(nowMs()).toISOString(), kind: kind, msg: msg, exec: label });
        if (state.notes.length > 500) state.notes.splice(0, state.notes.length - 500);
        this.dirty = true;
      },
      tripwire: function (kind, detail) {
        state.tripwires.push({ at: new RealDate(nowMs()).toISOString(), kind: kind,
                               detail: detail, exec: label, user: ctxOpts.activeUser || '' });
        this.dirty = true;
      }
    };

    function now() { return new RealDate(nowMs()); }

    /* ---------------- SpreadsheetApp ---------------- */
    var DataValidationCriteria = {
      VALUE_IN_LIST: 'VALUE_IN_LIST', VALUE_IN_RANGE: 'VALUE_IN_RANGE', CHECKBOX: 'CHECKBOX',
      DATE_IS_VALID_DATE: 'DATE_IS_VALID_DATE', CUSTOM_FORMULA: 'CUSTOM_FORMULA',
      NUMBER_BETWEEN: 'NUMBER_BETWEEN', TEXT_IS_VALID_EMAIL: 'TEXT_IS_VALID_EMAIL'
    };
    function validationBuilder(init) {
      var rule = init ? JSON.parse(JSON.stringify(init)) :
        { type: null, values: [], allowInvalid: true, helpText: '' };
      var b = {
        requireValueInList: function (values, showDropdown) {
          rule.type = 'VALUE_IN_LIST';
          rule.values = [ (values || []).map(String), showDropdown === undefined ? true : !!showDropdown ];
          return b;
        },
        requireCheckbox: function () { rule.type = 'CHECKBOX'; rule.values = []; return b; },
        requireDate: function () { rule.type = 'DATE_IS_VALID_DATE'; rule.values = []; return b; },
        requireFormulaSatisfied: function (f) { rule.type = 'CUSTOM_FORMULA'; rule.values = [f]; return b; },
        requireValueInRange: function (rng) { rule.type = 'VALUE_IN_RANGE'; rule.values = [String(rng && rng.getA1Notation ? rng.getA1Notation() : rng)]; return b; },
        setAllowInvalid: function (x) { rule.allowInvalid = !!x; return b; },
        setHelpText: function (t) { rule.helpText = String(t || ''); return b; },
        build: function () { return validationObject(JSON.parse(JSON.stringify(rule))); }
      };
      return b;
    }
    function validationObject(rule) {
      return {
        __rule: rule,
        getCriteriaType: function () { return rule.type; },
        getCriteriaValues: function () { return JSON.parse(JSON.stringify(rule.values)); },
        getAllowInvalid: function () { return rule.allowInvalid; },
        getHelpText: function () { return rule.helpText; },
        copy: function () { return validationBuilder(rule); }
      };
    }

    function bookObj(book) {
      var api = {
        getId: function () { return book.id; },
        getName: function () { return book.name; },
        rename: function (n) { book.name = String(n); ctx.touch(); },
        getUrl: function () { return 'https://docs.' + STAGING_DOMAIN + '/spreadsheets/d/' + book.id + '/edit'; },
        getSpreadsheetTimeZone: function () { return book.tz || tz; },
        setSpreadsheetTimeZone: function (z) { book.tz = String(z); ctx.touch(); },
        getSpreadsheetLocale: function () { return 'en_US'; },
        getSheets: function () { return book.sheets.map(function (s) { return sheetObj(book, s); }); },
        getNumSheets: function () { return book.sheets.length; },
        getSheetByName: function (n) {
          for (var i = 0; i < book.sheets.length; i++) {
            if (book.sheets[i].name === String(n)) return sheetObj(book, book.sheets[i]);
          }
          return null;
        },
        getSheetById: function (id) {
          for (var i = 0; i < book.sheets.length; i++) {
            if (book.sheets[i].sheetId === Number(id)) return sheetObj(book, book.sheets[i]);
          }
          return null;
        },
        insertSheet: function (a, b) {
          var name = typeof a === 'string' ? a : null;
          var index = typeof a === 'number' ? a : (typeof b === 'number' ? b : book.sheets.length);
          if (!name) {
            var k = book.sheets.length + 1;
            while (book.sheets.some(function (s) { return s.name === 'Sheet' + k; })) k++;
            name = 'Sheet' + k;
          }
          if (book.sheets.some(function (s) { return s.name === name; })) {
            throw gasError('A sheet with the name "' + name + '" already exists. Please enter another name.');
          }
          var sd = newSheetData(book, name);
          book.sheets.splice(Math.max(0, Math.min(index, book.sheets.length)), 0, sd);
          ctx.stats.sheetsInserted++;
          ctx.touch();
          return sheetObj(book, sd);
        },
        deleteSheet: function (sheet) {
          if (book.sheets.length <= 1) throw gasError("You can't remove all the sheets in a document.");
          var name = sheet && sheet.getName ? sheet.getName() : String(sheet);
          book.sheets = book.sheets.filter(function (s) { return s.name !== name; });
          ctx.touch();
        },
        getActiveSheet: function () { return sheetObj(book, book.sheets[0]); },
        setActiveSheet: function (s) { return s; },
        getSheetsCount: function () { return book.sheets.length; },
        toast: function () {},
        flush: function () {},
        getOwner: function () { return { getEmail: function () { return ctxOpts.effectiveUser || ''; } }; },
        getEditors: function () { return []; },
        addEditor: function () { ctx.tripwire('SHARING', 'addEditor on ' + book.id); throw gasError('STAGING: sharing is not emulated.'); },
        getRange: function (ref) {
          var s = String(ref), bang = s.lastIndexOf('!');
          var sh = bang >= 0 ? api.getSheetByName(s.slice(0, bang).replace(/^'|'$/g, '')) : api.getActiveSheet();
          if (!sh) throw gasError('Range not found');
          return sh.getRange(bang >= 0 ? s.slice(bang + 1) : s);
        }
      };
      return api;
    }

    function newSheetData(book, name) {
      return { sheetId: Math.floor(Math.random() * 2e9), name: String(name), grid: [],
               maxRows: 1000, maxCols: 26, frozenRows: 0, frozenCols: 0, hidden: false,
               validations: {}, formulas: {}, notes: {} };
    }

    function lastRowOf(sd) {
      for (var r = sd.grid.length - 1; r >= 0; r--) {
        var row = sd.grid[r];
        if (!row) continue;
        for (var c = 0; c < row.length; c++) if (!isEmpty(row[c])) return r + 1;
      }
      return 0;
    }
    function lastColOf(sd) {
      var w = 0;
      sd.grid.forEach(function (row) {
        if (!row) return;
        for (var c = row.length - 1; c >= w; c--) if (!isEmpty(row[c])) { w = c + 1; break; }
      });
      return w;
    }
    function getCell(sd, r, c) { var row = sd.grid[r - 1]; return row ? readCell(row[c - 1]) : ''; }
    function checkValidation(sd, r, c, v) {
      var rule = sd.validations[r + ':' + c];
      if (!rule || rule.allowInvalid || isEmpty(v)) return;
      if (rule.type === 'VALUE_IN_LIST') {
        var list = (rule.values && rule.values[0]) || [];
        var s = v instanceof RealDate ? v.toString() : String(v);
        if (list.indexOf(s) < 0) {
          throw gasError('The data you entered in cell ' + a1(r, c) +
            ' violates the data validation rules set on this cell. Please enter one of the following values: ' +
            list.join(', '));
        }
      }
      if (rule.type === 'CHECKBOX' && typeof v !== 'boolean') {
        throw gasError('The data you entered in cell ' + a1(r, c) +
          ' violates the data validation rules set on this cell.');
      }
    }
    function setCell(book, sd, r, c, v) {
      var cv = coerceWrite(v, book.tz || tz, ctx, sd.name + '!' + a1(r, c));
      checkValidation(sd, r, c, cv);
      while (sd.grid.length < r) sd.grid.push([]);
      var row = sd.grid[r - 1] || (sd.grid[r - 1] = []);
      while (row.length < c) row.push('');
      row[c - 1] = cv;
      if (typeof v === 'string' && v.charAt(0) === '=') sd.formulas[r + ':' + c] = v;
      else delete sd.formulas[r + ':' + c];
      ctx.stats.cellsWritten++;
      ctx.touch();
    }
    function checkBounds(sd, r, c, nr, nc) {
      if (!(r >= 1) || !(c >= 1)) throw gasError('The coordinates of the range are outside the dimensions of the sheet.');
      if (nr !== undefined && !(nr >= 1)) throw gasError('The number of rows in the range must be at least 1.');
      if (nc !== undefined && !(nc >= 1)) throw gasError('The number of columns in the range must be at least 1.');
      if (r + (nr || 1) - 1 > sd.maxRows || c + (nc || 1) - 1 > sd.maxCols) {
        throw gasError('The coordinates of the range are outside the dimensions of the sheet.');
      }
    }

    function sheetObj(book, sd) {
      var api = {
        getName: function () { return sd.name; },
        setName: function (n) {
          if (book.sheets.some(function (s) { return s !== sd && s.name === String(n); })) {
            throw gasError('A sheet with the name "' + n + '" already exists. Please enter another name.');
          }
          sd.name = String(n); ctx.touch(); return api;
        },
        getSheetId: function () { return sd.sheetId; },
        getSheetName: function () { return sd.name; },
        getIndex: function () { return book.sheets.indexOf(sd) + 1; },
        getParent: function () { return bookObj(book); },
        getLastRow: function () { return lastRowOf(sd); },
        getLastColumn: function () { return lastColOf(sd); },
        getMaxRows: function () { return sd.maxRows; },
        getMaxColumns: function () { return sd.maxCols; },
        getFrozenRows: function () { return sd.frozenRows || 0; },
        setFrozenRows: function (n) { sd.frozenRows = Number(n) || 0; ctx.touch(); return api; },
        getFrozenColumns: function () { return sd.frozenCols || 0; },
        setFrozenColumns: function (n) { sd.frozenCols = Number(n) || 0; ctx.touch(); return api; },
        isSheetHidden: function () { return !!sd.hidden; },
        hideSheet: function () { sd.hidden = true; ctx.touch(); return api; },
        showSheet: function () { sd.hidden = false; ctx.touch(); return api; },
        activate: function () { return api; },
        getRange: function (a, b, c2, d) {
          if (typeof a === 'string') {
            var p = parseA1(a, sd);
            checkBounds(sd, p.r, p.c, p.nr, p.nc);
            return rangeObj(book, sd, p.r, p.c, p.nr, p.nc);
          }
          var r = Number(a), c = Number(b);
          var nr = c2 === undefined ? 1 : Number(c2), nc = d === undefined ? 1 : Number(d);
          checkBounds(sd, r, c, nr, nc);
          return rangeObj(book, sd, r, c, nr, nc);
        },
        getDataRange: function () {
          return rangeObj(book, sd, 1, 1, Math.max(1, lastRowOf(sd)), Math.max(1, lastColOf(sd)));
        },
        appendRow: function (values) {
          var r = lastRowOf(sd) + 1;
          var vals = Array.prototype.slice.call(values || []);
          if (r > sd.maxRows) sd.maxRows = r;
          if (vals.length > sd.maxCols) sd.maxCols = vals.length;
          vals.forEach(function (v, i) { setCell(book, sd, r, i + 1, v); });
          if (!vals.length) { while (sd.grid.length < r) sd.grid.push([]); }
          ctx.stats.writes++;
          ctx.touch();
          return api;
        },
        insertRowAfter: function (r) { return api.insertRowsAfter(r, 1); },
        insertRowBefore: function (r) { return api.insertRowsBefore(r, 1); },
        insertRowsAfter: function (r, n) { insertRows(r + 1, n); return api; },
        insertRowsBefore: function (r, n) { insertRows(r, n); return api; },
        insertRows: function (r, n) { insertRows(r, n || 1); return api; },
        deleteRow: function (r) { return api.deleteRows(r, 1); },
        deleteRows: function (r, n) {
          r = Number(r); n = Number(n || 1);
          if (!(r >= 1) || r + n - 1 > sd.maxRows) throw gasError('Those rows are out of bounds.');
          if (sd.maxRows - n < 1) throw gasError("You can't delete all the rows on the sheet.");
          sd.grid.splice(r - 1, n);
          shiftKeyed(sd, r, -n);
          sd.maxRows -= n;
          ctx.stats.writes++; ctx.touch();
          return api;
        },
        insertColumnAfter: function (c) { insertCols(c + 1, 1); return api; },
        insertColumnBefore: function (c) { insertCols(c, 1); return api; },
        insertColumnsAfter: function (c, n) { insertCols(c + 1, n); return api; },
        insertColumnsBefore: function (c, n) { insertCols(c, n); return api; },
        deleteColumn: function (c) { return api.deleteColumns(c, 1); },
        deleteColumns: function (c, n) {
          n = n || 1;
          sd.grid.forEach(function (row) { if (row) row.splice(c - 1, n); });
          sd.maxCols -= n; ctx.touch(); return api;
        },
        clear: function () { sd.grid = []; sd.formulas = {}; sd.notes = {}; ctx.touch(); return api; },
        clearContents: function () { sd.grid = []; sd.formulas = {}; ctx.touch(); return api; },
        clearFormats: function () { return api; },
        clearNotes: function () { sd.notes = {}; return api; },
        sort: function (col, asc) {
          var fr = sd.frozenRows || 0;
          var head = sd.grid.slice(0, fr), body = sd.grid.slice(fr);
          sortRows(body, col, asc !== false);
          sd.grid = head.concat(body); ctx.touch(); return api;
        },
        getDataValidation: function () { return null; },
        setColumnWidth: function () { return api; }, setColumnWidths: function () { return api; },
        setRowHeight: function () { return api; }, setRowHeights: function () { return api; },
        setRowHeightsForced: function () { return api; },
        autoResizeColumn: function () { return api; }, autoResizeColumns: function () { return api; },
        autoResizeRows: function () { return api; },
        hideColumns: function () { return api; }, showColumns: function () { return api; },
        hideRows: function () { return api; }, showRows: function () { return api; },
        hideColumn: function () { return api; }, unhideColumn: function () { return api; },
        hideRow: function () { return api; }, unhideRow: function () { return api; },
        setTabColor: function () { return api; }, getTabColor: function () { return null; },
        protect: function () { return protectionStub(); },
        getProtections: function () { return []; },
        getConditionalFormatRules: function () { return []; },
        setConditionalFormatRules: function () { return api; },
        getFilter: function () { return null; },
        setHiddenGridlines: function () { return api; },
        getCharts: function () { return []; },
        getNamedRanges: function () { return []; },
        copyTo: function (dest) {
          var b = dest && dest.getId ? state.books[dest.getId()] : book;
          var copy = JSON.parse(encodeState(sd), function (k, v) {
            return (v && typeof v === 'object' && v.$date !== undefined && Object.keys(v).length === 1)
              ? new RealDate(v.$date) : v; });
          copy.name = 'Copy of ' + sd.name; copy.sheetId = Math.floor(Math.random() * 2e9);
          b.sheets.push(copy); ctx.touch();
          return sheetObj(b, copy);
        }
      };
      function insertRows(r, n) {
        n = Number(n || 1);
        var blanks = []; for (var i = 0; i < n; i++) blanks.push([]);
        while (sd.grid.length < r - 1) sd.grid.push([]);
        Array.prototype.splice.apply(sd.grid, [r - 1, 0].concat(blanks));
        shiftKeyed(sd, r, n);
        sd.maxRows += n; ctx.touch();
      }
      function insertCols(c, n) {
        sd.grid.forEach(function (row) {
          if (!row) return;
          while (row.length < c - 1) row.push('');
          for (var i = 0; i < n; i++) row.splice(c - 1, 0, '');
        });
        sd.maxCols += n; ctx.touch();
      }
      return api;
    }
    function shiftKeyed(sd, fromRow, delta) {
      ['validations', 'formulas', 'notes'].forEach(function (k) {
        var out = {};
        Object.keys(sd[k] || {}).forEach(function (key) {
          var rc = key.split(':'), r = +rc[0], c = +rc[1];
          if (r >= fromRow) {
            if (delta < 0 && r < fromRow - delta) return;
            out[(r + delta) + ':' + c] = sd[k][key];
          } else out[key] = sd[k][key];
        });
        sd[k] = out;
      });
    }
    function sortRows(rows, col, asc) {
      rows.sort(function (x, y) {
        var a = (x || [])[col - 1], b = (y || [])[col - 1];
        a = a instanceof RealDate ? a.getTime() : a; b = b instanceof RealDate ? b.getTime() : b;
        if (isEmpty(a) && isEmpty(b)) return 0;
        if (isEmpty(a)) return 1;
        if (isEmpty(b)) return -1;
        var r = a < b ? -1 : a > b ? 1 : 0;
        return asc ? r : -r;
      });
    }
    function protectionStub() {
      var p = { setDescription: function () { return p; }, setWarningOnly: function () { return p; },
                removeEditors: function () { return p; }, addEditor: function () { return p; },
                getEditors: function () { return []; }, canEdit: function () { return true; },
                remove: function () {} };
      return p;
    }

    function rangeObj(book, sd, r, c, nr, nc) {
      var api = {
        getRow: function () { return r; },
        getColumn: function () { return c; },
        getLastRow: function () { return r + nr - 1; },
        getLastColumn: function () { return c + nc - 1; },
        getNumRows: function () { return nr; },
        getNumColumns: function () { return nc; },
        getHeight: function () { return nr; },
        getWidth: function () { return nc; },
        getSheet: function () { return sheetObj(book, sd); },
        getA1Notation: function () {
          return nr === 1 && nc === 1 ? a1(r, c) : a1(r, c) + ':' + a1(r + nr - 1, c + nc - 1);
        },
        getValues: function () {
          ctx.stats.reads++; ctx.stats.cellsRead += nr * nc;
          var out = [];
          for (var i = 0; i < nr; i++) {
            var row = [];
            for (var j = 0; j < nc; j++) row.push(getCell(sd, r + i, c + j));
            out.push(row);
          }
          return out;
        },
        getValue: function () { ctx.stats.reads++; ctx.stats.cellsRead++; return getCell(sd, r, c); },
        getDisplayValues: function () {
          return api.getValues().map(function (row) { return row.map(displayOf); });
        },
        getDisplayValue: function () { return displayOf(getCell(sd, r, c)); },
        getFormula: function () { return sd.formulas[r + ':' + c] || ''; },
        getFormulas: function () {
          var out = [];
          for (var i = 0; i < nr; i++) { var row = [];
            for (var j = 0; j < nc; j++) row.push(sd.formulas[(r + i) + ':' + (c + j)] || '');
            out.push(row); }
          return out;
        },
        setFormula: function (f) { setCell(book, sd, r, c, String(f)); return api; },
        setValue: function (v) {
          for (var i = 0; i < nr; i++) for (var j = 0; j < nc; j++) setCell(book, sd, r + i, c + j, v);
          ctx.stats.writes++;
          return api;
        },
        setValues: function (vs) {
          if (!vs || typeof vs.length !== 'number') throw gasError('Cannot convert ' + vs + ' to Object[][].');
          if (vs.length !== nr) {
            throw gasError('The number of rows in the data does not match the number of rows in the range. ' +
              'The data has ' + vs.length + ' but the range has ' + nr + '.');
          }
          vs.forEach(function (row) {
            if (!row || row.length !== nc) {
              throw gasError('The number of columns in the data does not match the number of columns in the range. ' +
                'The data has ' + (row ? row.length : 0) + ' but the range has ' + nc + '.');
            }
          });
          vs.forEach(function (row, i) { row.forEach(function (v, j) { setCell(book, sd, r + i, c + j, v); }); });
          ctx.stats.writes++;
          return api;
        },
        clear: function () { clearCells(); return api; },
        clearContent: function () { clearCells(); return api; },
        clearFormat: function () { return api; },
        clearDataValidations: function () { eachCell(function (rr, cc) { delete sd.validations[rr + ':' + cc]; }); ctx.touch(); return api; },
        setDataValidation: function (rule) {
          eachCell(function (rr, cc) {
            if (rule) sd.validations[rr + ':' + cc] = JSON.parse(JSON.stringify(rule.__rule));
            else delete sd.validations[rr + ':' + cc];
          });
          ctx.touch();
          return api;
        },
        setDataValidations: function (rules) {
          rules.forEach(function (row, i) { row.forEach(function (rule, j) {
            var k = (r + i) + ':' + (c + j);
            if (rule) sd.validations[k] = JSON.parse(JSON.stringify(rule.__rule)); else delete sd.validations[k];
          }); });
          ctx.touch(); return api;
        },
        getDataValidation: function () {
          var rule = sd.validations[r + ':' + c];
          return rule ? validationObject(JSON.parse(JSON.stringify(rule))) : null;
        },
        getDataValidations: function () {
          var out = [];
          for (var i = 0; i < nr; i++) { var row = [];
            for (var j = 0; j < nc; j++) { var rule = sd.validations[(r + i) + ':' + (c + j)];
              row.push(rule ? validationObject(JSON.parse(JSON.stringify(rule))) : null); }
            out.push(row); }
          return out;
        },
        setNote: function (n) { sd.notes[r + ':' + c] = String(n || ''); ctx.touch(); return api; },
        getNote: function () { return sd.notes[r + ':' + c] || ''; },
        offset: function (dr, dc, nnr, nnc) {
          var R = r + dr, C = c + dc, NR = nnr || nr, NC = nnc || nc;
          checkBounds(sd, R, C, NR, NC);
          return rangeObj(book, sd, R, C, NR, NC);
        },
        sort: function (spec) {
          var col = typeof spec === 'number' ? spec : (spec && spec.column) || c;
          var asc = typeof spec === 'object' && spec.ascending === false ? false : true;
          var rows = [];
          for (var i = 0; i < nr; i++) rows.push((sd.grid[r - 1 + i] || []).slice(c - 1, c - 1 + nc));
          sortRows(rows, col - c + 1, asc);
          rows.forEach(function (row, i) {
            for (var j = 0; j < nc; j++) {
              var gr = sd.grid[r - 1 + i] || (sd.grid[r - 1 + i] = []);
              while (gr.length < c - 1 + nc) gr.push('');
              gr[c - 1 + j] = row[j] === undefined ? '' : row[j];
            }
          });
          ctx.touch(); return api;
        },
        activate: function () { return api; },
        merge: function () { return api; }, breakApart: function () { return api; },
        isBlank: function () {
          for (var i = 0; i < nr; i++) for (var j = 0; j < nc; j++) if (!isEmpty(getCell(sd, r + i, c + j))) return false;
          return true;
        },
        getMergedRanges: function () { return []; },
        createFilter: function () { return { remove: function () {} }; },
        protect: function () { return protectionStub(); }
      };
      ['setFontWeight','setFontWeights','setFontColor','setFontColors','setBackground','setBackgrounds',
       'setBackgroundRGB','setWrap','setWraps','setWrapStrategy','setWrapStrategies','setNumberFormat',
       'setNumberFormats','setHorizontalAlignment','setHorizontalAlignments','setVerticalAlignment',
       'setVerticalAlignments','setFontSize','setFontSizes','setFontFamily','setFontFamilies','setFontStyle',
       'setFontStyles','setFontLine','setFontLines','setBorder','setTextRotation','setTextStyle',
       'setTextDirection','setShowHyperlink','setRichTextValue','setRichTextValues','setNotes',
       'applyRowBanding','applyColumnBanding','insertCheckboxes','removeCheckboxes','shiftRowGroupDepth']
        .forEach(function (m) { if (!api[m]) api[m] = function () { return api; }; });
      function eachCell(fn) { for (var i = 0; i < nr; i++) for (var j = 0; j < nc; j++) fn(r + i, c + j); }
      function clearCells() {
        eachCell(function (rr, cc) {
          var row = sd.grid[rr - 1];
          if (row && row.length >= cc) row[cc - 1] = '';
          delete sd.formulas[rr + ':' + cc];
        });
        ctx.touch();
      }
      function displayOf(v) {
        if (v instanceof RealDate) {
          var hasTime = tzParts(v.getTime(), book.tz || tz);
          return formatDate(v, book.tz || tz,
            (hasTime.H || hasTime.m || hasTime.s) ? 'M/d/yyyy H:mm:ss' : 'M/d/yyyy');
        }
        if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
        return String(v);
      }
      return api;
    }

    function knownBook(id) {
      var b = state.books[id];
      return b ? b : null;
    }

    var SpreadsheetApp = {
      openById: function (id) {
        var key = String(id || '');
        var b = knownBook(key);
        ctx.stats.opens++;
        if (b && b.unavailable) {
          // A sandbox book the harness control made unopenable (deleted or
          // unshared, as far as this script can tell). Not a tripwire: the
          // portal is reaching for its own target, not for production.
          throw gasError('You do not have access to the requested document. ' +
            '[STAGING: the harness made this sandbox book unavailable' +
            (b.id === state.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID ? ' - Staging controls > Tracker book.]' : '.]'));
        }
        if (!b) {
          ctx.tripwire('SpreadsheetApp.openById', key);
          throw gasError('Unexpected error while getting the method or property openById on object SpreadsheetApp. ' +
            '[STAGING: ' + key + ' is not a staging workbook. Production is unreachable from this harness.]');
        }
        return bookObj(b);
      },
      openByUrl: function (url) {
        var m = String(url || '').match(/\/d\/([-\w]+)/);
        return SpreadsheetApp.openById(m ? m[1] : url);
      },
      create: function (name, rows, cols) {
        var id = nextId(state, 'B');
        var book = { id: id, name: String(name || 'Untitled spreadsheet'), tz: tz, trashed: false,
                     created: now(), sheets: [] };
        var sd = newSheetData(book, 'Sheet1');
        if (rows) sd.maxRows = rows; if (cols) sd.maxCols = cols;
        book.sheets.push(sd);
        state.books[id] = book;
        state.drive.files[id] = { id: id, name: book.name, mimeType: 'application/vnd.google-apps.spreadsheet',
                                  parents: ['root'], trashed: false };
        ctx.touch();
        return bookObj(book);
      },
      getActiveSpreadsheet: function () { return null; },   // a standalone script has none
      getActive: function () { return null; },
      getActiveSheet: function () { return null; },
      getUi: function () {
        throw gasError('Cannot call SpreadsheetApp.getUi() from this context.');
      },
      newDataValidation: function () { return validationBuilder(null); },
      DataValidationCriteria: DataValidationCriteria,
      flush: function () {},
      WrapStrategy: { WRAP: 'WRAP', CLIP: 'CLIP', OVERFLOW: 'OVERFLOW' },
      BorderStyle: { SOLID: 'SOLID', DOTTED: 'DOTTED', DASHED: 'DASHED', SOLID_MEDIUM: 'SOLID_MEDIUM', SOLID_THICK: 'SOLID_THICK', DOUBLE: 'DOUBLE' },
      ProtectionType: { RANGE: 'RANGE', SHEET: 'SHEET' }
    };

    /* ---------------- Session ---------------- */
    function userObj(email) {
      return { getEmail: function () { return String(email || ''); },
               toString: function () { return String(email || ''); } };
    }
    var Session = {
      getActiveUser: function () { return userObj(ctxOpts.activeUser); },
      getEffectiveUser: function () { return userObj(ctxOpts.effectiveUser); },
      getScriptTimeZone: function () { return tz; },
      getActiveUserLocale: function () { return 'en'; },
      getTemporaryActiveUserKey: function () {
        return 'stg-key-' + String(ctxOpts.activeUser || 'anon').replace(/[^a-z0-9]/gi, '');
      }
    };

    /* ---------------- PropertiesService ---------------- */
    function propsObj(store) {
      var api = {
        getProperty: function (k) {
          var v = store[String(k)];
          return v === undefined ? null : v;
        },
        setProperty: function (k, v) {
          var s = String(v);
          if (s.length > 9 * 1024) ctx.note('PROPERTY_SIZE', 'Property ' + k + ' is ' + s.length +
            ' chars; Apps Script limits a value to 9 KB.');
          store[String(k)] = s; ctx.touch(); return api;
        },
        deleteProperty: function (k) { delete store[String(k)]; ctx.touch(); return api; },
        getProperties: function () { var o = {}; Object.keys(store).forEach(function (k) { o[k] = store[k]; }); return o; },
        setProperties: function (obj, deleteAllOthers) {
          if (deleteAllOthers) Object.keys(store).forEach(function (k) { delete store[k]; });
          Object.keys(obj || {}).forEach(function (k) { store[k] = String(obj[k]); });
          ctx.touch(); return api;
        },
        getKeys: function () { return Object.keys(store); },
        deleteAllProperties: function () { Object.keys(store).forEach(function (k) { delete store[k]; }); ctx.touch(); return api; }
      };
      return api;
    }
    var PropertiesService = {
      getScriptProperties: function () { return propsObj(state.scriptProperties); },
      getUserProperties: function () {
        var who = String(ctxOpts.activeUser || ctxOpts.effectiveUser || '(anonymous)');
        state.userProperties[who] = state.userProperties[who] || {};
        return propsObj(state.userProperties[who]);
      },
      getDocumentProperties: function () { return null; }   // standalone script
    };

    /* ---------------- CacheService ---------------- */
    function cacheObj(bucket) {
      function live(k) {
        var e = bucket[k];
        if (!e) return null;
        if (e.exp && e.exp < nowMs()) { delete bucket[k]; return null; }
        return e.v;
      }
      var api = {
        get: function (k) { return live(String(k)); },
        getAll: function (keys) { var o = {}; (keys || []).forEach(function (k) { var v = live(String(k)); if (v !== null) o[k] = v; }); return o; },
        put: function (k, v, sec) {
          var s = String(v);
          if (s.length > 100 * 1024) throw gasError('Argument too large: value');
          bucket[String(k)] = { v: s, exp: nowMs() + 1000 * Math.min(Number(sec) || 600, 21600) };
          ctx.touch();
        },
        putAll: function (obj, sec) { Object.keys(obj || {}).forEach(function (k) { api.put(k, obj[k], sec); }); },
        remove: function (k) { delete bucket[String(k)]; ctx.touch(); },
        removeAll: function (keys) { (keys || []).forEach(function (k) { delete bucket[String(k)]; }); ctx.touch(); }
      };
      return api;
    }
    var CacheService = {
      getScriptCache: function () { return cacheObj(state.cache.script); },
      getUserCache: function () {
        var who = String(ctxOpts.activeUser || '(anonymous)');
        state.cache.user[who] = state.cache.user[who] || {};
        return cacheObj(state.cache.user[who]);
      },
      getDocumentCache: function () { return null; }
    };

    /* ---------------- LockService ---------------- */
    /* The host runs one execution at a time, so a lock is always granted.
       That is NOT how Apps Script behaves under concurrent users; see README. */
    function lockObj() {
      var held = false;
      return {
        tryLock: function () { held = true; return true; },
        waitLock: function () { held = true; },
        releaseLock: function () { held = false; },
        hasLock: function () { return held; }
      };
    }
    var LockService = { getScriptLock: lockObj, getUserLock: lockObj, getDocumentLock: function () { return null; } };

    /* ---------------- Utilities ---------------- */
    var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    function utf8Bytes(s) {
      var out = [], str = String(s);
      for (var i = 0; i < str.length; i++) {
        var cp = str.codePointAt(i);
        if (cp > 0xffff) i++;
        if (cp < 0x80) out.push(cp);
        else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
        else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
        else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      }
      return out;
    }
    function bytesToString(bytes) {
      var s = '', i = 0;
      while (i < bytes.length) {
        var b = bytes[i++] & 255, cp;
        if (b < 0x80) cp = b;
        else if (b < 0xe0) cp = ((b & 31) << 6) | (bytes[i++] & 63);
        else if (b < 0xf0) { cp = ((b & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63); }
        else { cp = ((b & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63); }
        s += String.fromCodePoint(cp);
      }
      return s;
    }
    function b64enc(bytes, web) {
      var out = '';
      for (var i = 0; i < bytes.length; i += 3) {
        var a = bytes[i] & 255, b = bytes[i + 1], c = bytes[i + 2];
        var n = (a << 16) | ((b & 255) << 8) | (c & 255);
        out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] +
               (b === undefined ? '=' : B64[(n >> 6) & 63]) + (c === undefined ? '=' : B64[n & 63]);
      }
      return web ? out.replace(/\+/g, '-').replace(/\//g, '_') : out;
    }
    function b64dec(s) {
      var str = String(s).replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/]/g, '');
      var out = [];
      for (var i = 0; i < str.length; i += 4) {
        var n = (B64.indexOf(str[i]) << 18) | (B64.indexOf(str[i + 1]) << 12) |
                ((str[i + 2] ? B64.indexOf(str[i + 2]) : 0) << 6) | (str[i + 3] ? B64.indexOf(str[i + 3]) : 0);
        out.push((n >> 16) & 255);
        if (str[i + 2]) out.push((n >> 8) & 255);
        if (str[i + 3]) out.push(n & 255);
      }
      return out.map(function (b) { return b > 127 ? b - 256 : b; });
    }
    function blobObj(data, contentType, name) {
      var bytes = typeof data === 'string' ? utf8Bytes(data) : Array.prototype.slice.call(data || []);
      var b = {
        getBytes: function () { return bytes.slice(); },
        getDataAsString: function () { return bytesToString(bytes); },
        getContentType: function () { return contentType || 'application/octet-stream'; },
        setContentType: function (t) { contentType = t; return b; },
        getName: function () { return name || null; },
        setName: function (n) { name = n; return b; },
        getAs: function (t) { return blobObj(bytes, t, name); },
        copyBlob: function () { return blobObj(bytes, contentType, name); }
      };
      return b;
    }
    var Utilities = {
      formatDate: function (d, z, p) { return formatDate(d, z, p); },
      formatString: function (fmt) {
        var args = Array.prototype.slice.call(arguments, 1), i = 0;
        return String(fmt).replace(/%([-+ 0#]*)(\d*)(?:\.(\d+))?([sdifx%])/g, function (m, fl, w, pr, t) {
          if (t === '%') return '%';
          var v = args[i++];
          if (t === 'd' || t === 'i') v = String(Math.trunc(Number(v)));
          else if (t === 'f') v = Number(v).toFixed(pr ? +pr : 6);
          else if (t === 'x') v = Number(v).toString(16);
          else v = String(v);
          while (v.length < (+w || 0)) v = (fl.indexOf('0') >= 0 && t !== 's' ? '0' : ' ') + v;
          return v;
        });
      },
      sleep: function (ms) { ctx.note('SLEEP', 'Utilities.sleep(' + ms + ') returned immediately in staging.'); },
      getUuid: function () {
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (ch) {
          var n = Math.random() * 16 | 0; return (ch === 'x' ? n : (n & 3 | 8)).toString(16); });
      },
      base64Encode: function (d) { return b64enc(typeof d === 'string' ? utf8Bytes(d) : d, false); },
      base64EncodeWebSafe: function (d) { return b64enc(typeof d === 'string' ? utf8Bytes(d) : d, true); },
      base64Decode: function (s) { return b64dec(s); },
      base64DecodeWebSafe: function (s) { return b64dec(s); },
      newBlob: function (d, t, n) { return blobObj(d, t, n); },
      jsonStringify: function (o) { return JSON.stringify(o); },
      jsonParse: function (s) { return JSON.parse(s); },
      parseCsv: function (s) {
        return String(s).split(/\r?\n/).filter(function (l) { return l.length; }).map(function (l) {
          var out = [], cur = '', q = false;
          for (var i = 0; i < l.length; i++) {
            var ch = l[i];
            if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
            else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
          }
          out.push(cur); return out;
        });
      },
      computeDigest: function () { throw gasError('STAGING: Utilities.computeDigest is not emulated.'); },
      computeHmacSha256Signature: function () { throw gasError('STAGING: Utilities.computeHmacSha256Signature is not emulated.'); },
      DigestAlgorithm: { MD5: 'MD5', SHA_1: 'SHA_1', SHA_256: 'SHA_256', SHA_512: 'SHA_512' },
      Charset: { UTF_8: 'UTF_8', US_ASCII: 'US_ASCII' }
    };

    /* ---------------- Logger / console ---------------- */
    function pushLog(level, args) {
      var msg = Array.prototype.map.call(args, function (a) {
        if (typeof a === 'string') return a;
        try { return JSON.stringify(a); } catch (e) { return String(a); }
      }).join(' ');
      state.logs.push({ at: new RealDate(nowMs()).toISOString(), level: level, exec: label, msg: msg.slice(0, 4000) });
      if (state.logs.length > 1000) state.logs.splice(0, state.logs.length - 1000);
      ctx.touch();
      if (ctxOpts.echo) ctxOpts.echo(level, msg);
    }
    var logBuffer = [];
    var Logger = {
      log: function (fmt) {
        var args = arguments;
        if (typeof fmt === 'string' && arguments.length > 1 && /%s|%d/.test(fmt)) {
          args = [Utilities.formatString.apply(null, arguments)];
        }
        logBuffer.push(Array.prototype.join.call(args, ' '));
        pushLog('Logger', args);
        return Logger;
      },
      getLog: function () { return logBuffer.join('\n'); },
      clear: function () { logBuffer = []; }
    };
    var consoleShim = {
      log: function () { pushLog('log', arguments); },
      info: function () { pushLog('info', arguments); },
      warn: function () { pushLog('warn', arguments); },
      error: function () { pushLog('error', arguments); },
      time: function () {}, timeEnd: function () {}
    };

    /* ---------------- HtmlService ---------------- */
    var XFrameOptionsMode = Object.freeze({ DEFAULT: 'DEFAULT', ALLOWALL: 'ALLOWALL' });
    var SandboxMode = Object.freeze({ IFRAME: 'IFRAME', NATIVE: 'NATIVE', EMULATED: 'EMULATED' });
    var ALLOWED_META = ['viewport', 'apple-mobile-web-app-capable', 'mobile-web-app-capable',
                        'apple-mobile-web-app-title', 'apple-mobile-web-app-status-bar-style',
                        'google-site-verification'];
    function htmlOutput(content) {
      var o = { content: String(content || ''), title: '', meta: [], xfo: 'DEFAULT', sandbox: 'IFRAME',
                favicon: '', width: null, height: null };
      var api = {
        __out: o,
        getContent: function () { return o.content; },
        setContent: function (c) { o.content = String(c); return api; },
        append: function (c) { o.content += String(c); return api; },
        appendUntrusted: function (c) { o.content += String(c).replace(/[&<>"']/g, function (ch) {
          return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); return api; },
        clear: function () { o.content = ''; return api; },
        setTitle: function (t) { o.title = String(t); return api; },
        getTitle: function () { return o.title; },
        addMetaTag: function (name, content) {
          if (ALLOWED_META.indexOf(String(name)) < 0) {
            throw gasError('Meta tag name "' + name + '" is not supported.');
          }
          o.meta.push({ name: String(name), content: String(content) }); return api;
        },
        getMetaTags: function () { return o.meta.map(function (m) {
          return { getName: function () { return m.name; }, getContent: function () { return m.content; } }; }); },
        setXFrameOptionsMode: function (m) {
          if (m === null || m === undefined) throw gasError('Argument cannot be null: mode');
          o.xfo = String(m); return api;
        },
        setSandboxMode: function (m) { o.sandbox = String(m); return api; },
        setFaviconUrl: function (u) { o.favicon = String(u); return api; },
        getFaviconUrl: function () { return o.favicon; },
        setWidth: function (w) { o.width = w; return api; },
        setHeight: function (h) { o.height = h; return api; },
        getWidth: function () { return o.width; },
        getHeight: function () { return o.height; },
        getBlob: function () { return blobObj(o.content, 'text/html', null); },
        getAs: function (t) { return blobObj(o.content, t, null); }
      };
      return api;
    }
    function htmlEscape(v) {
      return String(v == null ? '' : v).replace(/[&<>"']/g, function (ch) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; });
    }
    /** Apps Script scriptlets: <? code ?>, <?= escaped ?>, <?!= raw ?>.
     *  Like the platform, this scans the RAW page — a marker inside an HTML or
     *  JS comment is still a marker. */
    function compileTemplate(src) {
      var re = /<\?(!=|=)?([\s\S]*?)\?>/g, code = 'var __o = [];\n', last = 0, m;
      while ((m = re.exec(src)) !== null) {
        if (m.index > last) code += '__o.push(' + JSON.stringify(src.slice(last, m.index)) + ');\n';
        if (m[1] === '!=') code += '__o.push(__raw((' + m[2] + ')));\n';
        else if (m[1] === '=') code += '__o.push(__esc((' + m[2] + ')));\n';
        else code += m[2] + '\n';
        last = re.lastIndex;
      }
      if (last < src.length) code += '__o.push(' + JSON.stringify(src.slice(last)) + ');\n';
      code += 'return __o.join("");';
      var body = 'with (__vars) {\n' + code + '\n}';
      try {
        // eslint-disable-next-line no-new-func
        return new Function('__vars', '__esc', '__raw', body);
      } catch (e) {
        throw gasError('SyntaxError: ' + e.message + ' (while compiling an HtmlService template)');
      }
    }
    function templateObj(src) {
      var t = {};
      Object.defineProperty(t, 'evaluate', { enumerable: false, value: function () {
        var fn = compileTemplate(src);
        var vars = {};
        Object.keys(t).forEach(function (k) { vars[k] = t[k]; });
        var html = fn(vars, htmlEscape, function (v) { return v == null ? '' : String(v); });
        return htmlOutput(html);
      } });
      Object.defineProperty(t, 'getRawContent', { enumerable: false, value: function () { return src; } });
      Object.defineProperty(t, 'getCode', { enumerable: false, value: function () { return String(compileTemplate(src)); } });
      return t;
    }
    var HtmlService = {
      createHtmlOutput: function (c) {
        if (c && typeof c === 'object' && c.getDataAsString) c = c.getDataAsString();
        return htmlOutput(c || '');
      },
      createHtmlOutputFromFile: function (name) {
        var f = (ctxOpts.files || {})[String(name).replace(/\.html$/, '')];
        if (f === undefined) throw gasError('No HTML file named ' + name + ' was found.');
        return htmlOutput(f);
      },
      createTemplate: function (src) {
        if (src && typeof src === 'object' && src.getDataAsString) src = src.getDataAsString();
        return templateObj(String(src));
      },
      createTemplateFromFile: function (name) {
        var f = (ctxOpts.files || {})[String(name).replace(/\.html$/, '')];
        if (f === undefined) throw gasError('No HTML file named ' + name + ' was found.');
        return templateObj(f);
      },
      getUserAgent: function () { return ctxOpts.userAgent || ''; },
      XFrameOptionsMode: XFrameOptionsMode,
      SandboxMode: SandboxMode
    };

    /* ---------------- FormApp (staging forms only) ---------------- */
    var ItemType = Object.freeze({
      CHECKBOX: 'CHECKBOX', CHECKBOX_GRID: 'CHECKBOX_GRID', DATE: 'DATE', DATETIME: 'DATETIME',
      DURATION: 'DURATION', GRID: 'GRID', IMAGE: 'IMAGE', LIST: 'LIST', MULTIPLE_CHOICE: 'MULTIPLE_CHOICE',
      PAGE_BREAK: 'PAGE_BREAK', PARAGRAPH_TEXT: 'PARAGRAPH_TEXT', SCALE: 'SCALE', SECTION_HEADER: 'SECTION_HEADER',
      TEXT: 'TEXT', TIME: 'TIME', VIDEO: 'VIDEO', FILE_UPLOAD: 'FILE_UPLOAD', RATING: 'RATING'
    });
    var FormApp = {
      openById: function (id) {
        var key = String(id || '');
        var f = state.forms[key];
        if (!f) {
          ctx.tripwire('FormApp.openById', key);
          throw gasError('No item with the given ID could be found. Or you do not have permission to access it. ' +
            '[STAGING: ' + key + ' is not a staging form. Production forms are unreachable from this harness.]');
        }
        return {
          getId: function () { return key; },
          getTitle: function () { return f.title; },
          getPublishedUrl: function () { return 'https://forms.' + STAGING_DOMAIN + '/d/e/' + key + '/viewform'; },
          getEditUrl: function () { return 'https://forms.' + STAGING_DOMAIN + '/d/' + key + '/edit'; },
          getItems: function () { return []; },
          getResponses: function () { return []; },
          getDestinationId: function () { return f.destinationId || ''; },
          createResponse: function () {
            return { submit: function () { ctx.tripwire('FormApp.submit', key);
              throw gasError('STAGING: form submission is blocked.'); },
              withItemResponse: function () { return this; }, toPrefilledUrl: function () { return ''; } };
          }
        };
      },
      openByUrl: function (u) {
        var m = String(u || '').match(/\/d\/(?:e\/)?([-\w]+)/);
        return FormApp.openById(m ? m[1] : u);
      },
      getActiveForm: function () { return null; },
      create: function () { ctx.tripwire('FormApp.create', ''); throw gasError('STAGING: creating forms is not emulated.'); },
      ItemType: ItemType
    };

    /* ---------------- DriveApp (staging files only, read mostly) ---------------- */
    function iter(list) {
      var i = 0;
      return { hasNext: function () { return i < list.length; }, next: function () {
        if (i >= list.length) throw gasError('Cannot retrieve the next object: iterator has reached the end.');
        return list[i++]; }, getContinuationToken: function () { return null; } };
    }
    function folderObj(fd) {
      var api = {
        getId: function () { return fd.id; },
        getName: function () { return fd.name; },
        setName: function (n) { fd.name = String(n); ctx.touch(); return api; },
        getUrl: function () { return 'https://drive.' + STAGING_DOMAIN + '/drive/folders/' + fd.id; },
        createFolder: function (n) {
          var id = nextId(state, 'F');
          state.drive.folders[id] = { id: id, name: String(n), parent: fd.id };
          ctx.touch();
          return folderObj(state.drive.folders[id]);
        },
        addFile: function (f) {
          var rec = state.drive.files[f.getId()];
          if (rec && rec.parents.indexOf(fd.id) < 0) rec.parents.push(fd.id);
          ctx.touch(); return api;
        },
        removeFile: function (f) {
          var rec = state.drive.files[f.getId()];
          if (rec) rec.parents = rec.parents.filter(function (p) { return p !== fd.id; });
          ctx.touch(); return api;
        },
        getFiles: function () {
          return iter(Object.keys(state.drive.files).map(function (k) { return state.drive.files[k]; })
            .filter(function (f) { return f.parents.indexOf(fd.id) >= 0; }).map(fileObj));
        },
        getFolders: function () {
          return iter(Object.keys(state.drive.folders).map(function (k) { return state.drive.folders[k]; })
            .filter(function (f) { return f.parent === fd.id; }).map(folderObj));
        },
        setTrashed: function (b) { fd.trashed = !!b; ctx.touch(); return api; }
      };
      return api;
    }
    function fileObj(fr) {
      var api = {
        getId: function () { return fr.id; },
        getName: function () { return fr.name; },
        setName: function (n) {
          fr.name = String(n);
          if (state.books[fr.id]) state.books[fr.id].name = fr.name;
          ctx.touch(); return api;
        },
        getUrl: function () { return 'https://docs.' + STAGING_DOMAIN + '/file/d/' + fr.id; },
        getMimeType: function () { return fr.mimeType; },
        getParents: function () {
          return iter(fr.parents.map(function (p) { return folderObj(state.drive.folders[p] || { id: p, name: p }); }));
        },
        isTrashed: function () { return !!fr.trashed; },
        setTrashed: function (b) {
          // Only ever a staging file: anything else never got this far.
          fr.trashed = !!b; if (state.books[fr.id]) state.books[fr.id].trashed = !!b;
          ctx.note('DRIVE_TRASH', 'staging file ' + fr.id + ' trashed=' + !!b);
          ctx.touch(); return api;
        },
        getLastUpdated: function () { return now(); },
        getDateCreated: function () { return fr.created || now(); },
        moveTo: function (folder) { fr.parents = [folder.getId()]; ctx.touch(); return api; },
        getOwner: function () { return userObj(ctxOpts.effectiveUser); },
        getSharingAccess: function () { return 'PRIVATE'; },
        setSharing: function () { ctx.tripwire('SHARING', 'setSharing ' + fr.id); throw gasError('STAGING: sharing is not emulated.'); }
      };
      return api;
    }
    var DriveApp = {
      getFileById: function (id) {
        var key = String(id || '');
        var f = state.drive.files[key];
        if (f && f.unavailable) {
          throw gasError('No item with the given ID could be found. Or you do not have permission to access it. ' +
            '[STAGING: the harness made this sandbox file unavailable.]');
        }
        if (f && f.driveSilent) {
          // Drive itself not answering (the book still opens through SpreadsheetApp).
          throw gasError('Service error: Drive [STAGING: the harness made Drive stop answering about this sandbox file.]');
        }
        if (!f) {
          ctx.tripwire('DriveApp.getFileById', key);
          throw gasError('No item with the given ID could be found. Or you do not have permission to access it. ' +
            '[STAGING: ' + key + ' is not a staging file.]');
        }
        return fileObj(f);
      },
      getFolderById: function (id) {
        var f = state.drive.folders[String(id)];
        if (!f) { ctx.tripwire('DriveApp.getFolderById', String(id)); throw gasError('No item with the given ID could be found.'); }
        return folderObj(f);
      },
      getRootFolder: function () { return folderObj(state.drive.folders.root); },
      getFoldersByName: function (n) {
        return iter(Object.keys(state.drive.folders).map(function (k) { return state.drive.folders[k]; })
          .filter(function (f) { return f.name === String(n) && f.id !== 'root'; }).map(folderObj));
      },
      getFilesByName: function (n) {
        return iter(Object.keys(state.drive.files).map(function (k) { return state.drive.files[k]; })
          .filter(function (f) { return f.name === String(n); }).map(fileObj));
      },
      createFolder: function (n) { return folderObj(state.drive.folders.root).createFolder(n); },
      createFile: function (name, content, mime) {
        var id = nextId(state, 'D');
        state.drive.files[id] = { id: id, name: String(name), mimeType: mime || 'text/plain', parents: ['root'],
                                  trashed: false, content: String(content || '').slice(0, 200000) };
        ctx.touch();
        return fileObj(state.drive.files[id]);
      },
      searchFiles: function () { return iter([]); },
      searchFolders: function () { return iter([]); }
    };

    /* ---------------- ScriptApp ---------------- */
    function triggerBuilder(fn) {
      var t = { handler: String(fn), kind: '', detail: {} };
      var b = {
        timeBased: function () { t.kind = 'CLOCK'; return b; },
        forSpreadsheet: function (x) { t.kind = 'SPREADSHEET'; t.detail.source = x && x.getId ? x.getId() : String(x); return b; },
        forForm: function (x) { t.kind = 'FORM'; t.detail.source = x && x.getId ? x.getId() : String(x); return b; },
        onFormSubmit: function () { t.detail.event = 'ON_FORM_SUBMIT'; return b; },
        onEdit: function () { t.detail.event = 'ON_EDIT'; return b; },
        onChange: function () { t.detail.event = 'ON_CHANGE'; return b; },
        onOpen: function () { t.detail.event = 'ON_OPEN'; return b; },
        everyMinutes: function (n) { t.detail.every = n + 'm'; return b; },
        everyHours: function (n) { t.detail.every = n + 'h'; return b; },
        everyDays: function (n) { t.detail.every = n + 'd'; return b; },
        everyWeeks: function (n) { t.detail.every = n + 'w'; return b; },
        onWeekDay: function (d) { t.detail.weekday = String(d); return b; },
        atHour: function (h) { t.detail.hour = h; return b; },
        nearMinute: function (m) { t.detail.minute = m; return b; },
        inTimezone: function (z) { t.detail.tz = z; return b; },
        at: function (d) { t.detail.at = d; return b; },
        after: function (ms) { t.detail.after = ms; return b; },
        create: function () {
          t.id = 'stg-trigger-' + (state.triggers.length + 1);
          state.triggers.push(t); ctx.touch();
          ctx.note('TRIGGER', 'Trigger for ' + t.handler + ' recorded; the harness never fires triggers.');
          return triggerObj(t);
        }
      };
      return b;
    }
    function triggerObj(t) {
      return { getHandlerFunction: function () { return t.handler; }, getUniqueId: function () { return t.id; },
               getEventType: function () { return t.detail.event || t.kind; },
               getTriggerSourceId: function () { return t.detail.source || null; } };
    }
    var ScriptApp = {
      getService: function () {
        return { getUrl: function () { return ctxOpts.serviceUrl || ''; }, isEnabled: function () { return true; } };
      },
      getProjectTriggers: function () { return state.triggers.map(triggerObj); },
      getUserTriggers: function () { return []; },
      newTrigger: function (fn) { return triggerBuilder(fn); },
      deleteTrigger: function (tr) {
        var id = tr && tr.getUniqueId ? tr.getUniqueId() : '';
        state.triggers = state.triggers.filter(function (t) { return t.id !== id; }); ctx.touch();
      },
      getOAuthToken: function () { return 'staging-token-not-valid-anywhere'; },
      getScriptId: function () { return 'STAGING-SCRIPT'; },
      invalidateAuth: function () {},
      requireScopes: function () {},
      requireAllScopes: function () {},
      AuthMode: { NONE: 'NONE', CUSTOM_FUNCTION: 'CUSTOM_FUNCTION', LIMITED: 'LIMITED', FULL: 'FULL' },
      WeekDay: { MONDAY: 'MONDAY', TUESDAY: 'TUESDAY', WEDNESDAY: 'WEDNESDAY', THURSDAY: 'THURSDAY',
                 FRIDAY: 'FRIDAY', SATURDAY: 'SATURDAY', SUNDAY: 'SUNDAY' }
    };

    /* ---------------- mail: CAPTURED, never sent ---------------- */
    function capture(via, msg) {
      var rec = { at: new RealDate(nowMs()).toISOString(), via: via, exec: label,
                  from: ctxOpts.effectiveUser || '', to: String(msg.to || ''), cc: String(msg.cc || ''),
                  bcc: String(msg.bcc || ''), subject: String(msg.subject || ''),
                  body: String(msg.body || '').slice(0, 20000), htmlBody: String(msg.htmlBody || '').slice(0, 50000),
                  name: String(msg.name || ''), replyTo: String(msg.replyTo || ''), sent: false };
      var all = [rec.to, rec.cc, rec.bcc].join(',').split(/[,;\s]+/).filter(Boolean);
      var outside = all.filter(function (a) { return !/@staging\.invalid$/i.test(a); });
      if (outside.length) {
        ctx.tripwire('MAIL_TO_NON_STAGING_ADDRESS', outside.join(', ') + ' (captured, not sent)');
      }
      state.outbox.push(rec);
      ctx.touch();
    }
    function mailArgs(a, b, c, d) {
      if (a && typeof a === 'object') return a;
      var o = d && typeof d === 'object' ? JSON.parse(JSON.stringify(d)) : {};
      o.to = a; o.subject = b; o.body = c;
      return o;
    }
    var MailApp = {
      sendEmail: function (a, b, c, d) { capture('MailApp.sendEmail', mailArgs(a, b, c, d)); },
      getRemainingDailyQuota: function () {
        return Math.max(0, 100 - state.outbox.filter(function (m) { return /^MailApp/.test(m.via); }).length);
      }
    };
    var GmailApp = {
      sendEmail: function (a, b, c, d) { capture('GmailApp.sendEmail', mailArgs(a, b, c, d)); },
      createDraft: function (a, b, c, d) {
        capture('GmailApp.createDraft', mailArgs(a, b, c, d));
        return { getId: function () { return 'stg-draft-' + state.outbox.length; },
                 send: function () { ctx.note('MAIL', 'draft.send() captured, not sent'); } };
      },
      getAliases: function () { return []; },
      search: function () { return []; },
      getInboxThreads: function () { return []; }
    };

    /* ---------------- network: blocked ---------------- */
    var UrlFetchApp = {
      fetch: function (url) {
        ctx.tripwire('UrlFetchApp.fetch', String(url));
        throw gasError('STAGING: outbound network is blocked in the staging harness (' + url + ').');
      },
      fetchAll: function (reqs) {
        ctx.tripwire('UrlFetchApp.fetchAll', String((reqs || []).length) + ' requests');
        throw gasError('STAGING: outbound network is blocked in the staging harness.');
      }
    };

    var ContentService = {
      createTextOutput: function (s) {
        var o = { content: String(s || ''), mime: 'TEXT' };
        return { setMimeType: function (m) { o.mime = m; return this; }, getContent: function () { return o.content; },
                 append: function (x) { o.content += x; return this; } };
      },
      MimeType: { JSON: 'JSON', TEXT: 'TEXT', CSV: 'CSV', JAVASCRIPT: 'JAVASCRIPT', XML: 'XML' }
    };

    return {
      ctx: ctx,
      services: {
        SpreadsheetApp: SpreadsheetApp, Session: Session, PropertiesService: PropertiesService,
        CacheService: CacheService, LockService: LockService, Utilities: Utilities, Logger: Logger,
        HtmlService: HtmlService, FormApp: FormApp, DriveApp: DriveApp, ScriptApp: ScriptApp,
        MailApp: MailApp, GmailApp: GmailApp, UrlFetchApp: UrlFetchApp, ContentService: ContentService,
        console: consoleShim, Date: DateClass
      }
    };
  }

  /* ------------------------------------------------------------------ *
   *  google.script.run marshalling rules
   * ------------------------------------------------------------------ */
  /** What the browser receives from a server function's return value.
   *
   *  Apps Script documents that only primitives, plain objects and arrays of
   *  them are legal; a Date (or a function, or a DOM node) anywhere in the
   *  value is illegal. In practice the success handler then receives null
   *  for the WHOLE value. That is reproduced here and reported, because it
   *  is exactly the kind of failure that looks fine in a Node test. */
  function marshalReturn(v) {
    var problems = [];
    var seen = [];
    function walk(x, path) {
      if (x === null) return null;
      if (x === undefined) return undefined;
      var t = typeof x;
      if (t === 'string' || t === 'boolean') return x;
      if (t === 'number') return isFinite(x) ? x : null;
      if (t === 'function') { problems.push({ path: path, kind: 'function' }); return undefined; }
      if (x instanceof RealDate) { problems.push({ path: path, kind: 'Date' }); return null; }
      if (t === 'object') {
        if (seen.indexOf(x) >= 0) { problems.push({ path: path, kind: 'circular' }); return null; }
        seen.push(x);
        var out;
        if (Array.isArray(x)) {
          out = x.map(function (y, i) { var w = walk(y, path + '[' + i + ']'); return w === undefined ? null : w; });
        } else {
          var proto = Object.getPrototypeOf(x);
          if (proto !== Object.prototype && proto !== null) {
            problems.push({ path: path, kind: 'non-plain object' });
          }
          out = {};
          Object.keys(x).forEach(function (k) {
            var w = walk(x[k], path + '.' + k);
            if (w !== undefined) out[k] = w;
          });
        }
        seen.pop();
        return out;
      }
      return null;
    }
    var value = walk(v, '$');
    var fatal = problems.some(function (p) { return p.kind === 'Date' || p.kind === 'circular' || p.kind === 'non-plain object'; });
    return { value: fatal ? null : value, problems: problems, nulled: fatal };
  }
  /** Arguments the browser may send. Dates and functions make the call fail. */
  function checkArgs(args) {
    var bad = '';
    function walk(x, path) {
      if (bad) return;
      if (x === null || x === undefined) return;
      var t = typeof x;
      if (t === 'function') { bad = path; return; }
      if (x instanceof RealDate) { bad = path; return; }
      if (t === 'object') Object.keys(x).forEach(function (k) { walk(x[k], path + '.' + k); });
    }
    (args || []).forEach(function (a, i) { walk(a, 'arg' + i); });
    return bad;
  }

  return {
    RealDate: RealDate,
    DEFAULT_TZ: DEFAULT_TZ,
    emptyState: emptyState,
    encodeState: encodeState,
    decodeState: decodeState,
    createServices: createServices,
    formatDate: formatDate,
    zonedToUtc: zonedToUtc,
    marshalReturn: marshalReturn,
    checkArgs: checkArgs,
    gasError: gasError
  };
}));
