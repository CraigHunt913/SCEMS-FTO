// SCEMS v20.8 — the tracker web app names a missing page instead of going blank (A4).
//
// The tracker's doGet serves the HTML file PORTAL_FILE_V19 ('portal') from
// the Apps Script project. When that file is not in the project, portalHtmlV19_
// returns html '' and doGet used to serve an empty page: nothing on screen
// said what was wrong. It now serves a short plain page naming the missing
// file. Nothing else about doGet changes: when the file is there it is served
// exactly as before.
// review8 F5: a missing file, an empty file and a file that could not be
// loaded for another reason (quota, authorisation) are told apart. The page
// says which and never carries the error text; 18 SYSTEM LOG gets one row with
// it. An empty (or whitespace-only) file is handled like a missing one.
// Synthetic data only. Nothing is sent.
//   node test/tracker-access-doget.test.js
const F = require('./tracker-fakes.js');
const { S, ok, section, prodTab } = F;
F.install();

let SERVED = null, FILE = null, OPENED = [];
const output = html => {
  const o = { html: html, title: '', meta: [], xfo: null };
  o.setTitle = t => { o.title = t; return o; };
  o.addMetaTag = (n, c) => { o.meta.push([n, c]); return o; };
  o.setXFrameOptionsMode = m => { o.xfo = m; return o; };
  o.getContent = () => html;
  return o;
};
global.HtmlService = {
  createHtmlOutput: h => (SERVED = output(String(h))),
  createHtmlOutputFromFile: name => {
    OPENED.push(name);
    if (FILE instanceof Error) throw FILE;                         // any other service error
    if (FILE === null) throw new Error('No HTML file named ' + name + ' was found.');   // Apps Script's own wording
    return output(FILE);
  },
  XFrameOptionsMode: { ALLOWALL: 'ALLOWALL' }
};
eval(F.code());

function world(file) { F.reset(); SERVED = null; FILE = file; OPENED = []; S.ACTIVE = ''; S.EFFECTIVE = 'owner@example.invalid'; S.UI = false; }

// ---------------------------------------------------------------- //
section('The page file is not in the project');
// ---------------------------------------------------------------- //
world(null);
const r = doGet();
const text = SERVED ? SERVED.html : '';
ok(r === SERVED && text.length > 0, 'doGet serves a page, not an empty one');
ok(OPENED.indexOf(PORTAL_FILE_V19) >= 0 && text.indexOf("'" + PORTAL_FILE_V19 + "'") >= 0 && /missing/i.test(text),
   "the page says the HTML file '" + PORTAL_FILE_V19 + "' is missing from this Apps Script project");
ok(text.length < 1500 && !/<script/i.test(text) && !/@/.test(text), 'short, plain (no script), and names nobody');
ok(SERVED.title === 'SCEMS Field Training Portal' && SERVED.xfo === 'ALLOWALL', 'served with the same title and framing as before');
ok(S.SENT.length === 0 && Object.keys(S.PROPS).length === 0 && Object.keys(S.SHEETS).length === 0,
   'it writes nothing and sends nothing');

// ---------------------------------------------------------------- //
section('The page file is there: served as before');
// ---------------------------------------------------------------- //
const PAGE = '<html><head><style>:root{--badge:none; --badge-size:0px;}</style></head><body>' +
  '<a href="https://forms.example.invalid/static" data-scems-form="EVAL">Shift evaluation</a></body></html>';
world(PAGE);
doGet();
const served = SERVED ? SERVED.html : '';
ok(served.indexOf('data-scems-form="EVAL"') >= 0 && served.indexOf('Shift evaluation') >= 0 && !/missing/i.test(served),
   'the file is served, not the missing-file page');
ok(served === portalHtmlV19_().html, 'byte for byte what portalHtmlV19_ builds (badge injected, links left when no form is stored)');

// ---------------------------------------------------------------- //
section('Missing, empty or unreadable: the page says which, the error text goes to 18 SYSTEM LOG (review8 F5)');
// ---------------------------------------------------------------- //
const logRows = () => (S.SHEETS[TAB.LOG] ? S.SHEETS[TAB.LOG].g.slice(4).filter(r => r && r[0]) : []);
function serve(file) { world(file); prodTab(TAB.LOG, []); doGet(); return SERVED ? SERVED.html : ''; }
const fixSteps = html => (html.split('<p>')[2] || '');

const missing = serve(null);
let logs = logRows();
ok(/is missing from this Apps Script project/.test(missing) && !/could not be loaded/i.test(missing) && !/is empty/.test(missing),
   'file not in the project: the page says it is missing');
ok(missing.indexOf('No HTML file named') < 0 && missing.indexOf('was found') < 0, 'the error text is not on the page');
ok(logs.length === 1 && logs[0][1] === 'ERROR' && logs[0][2] === 'PORTAL PAGE FILE MISSING' &&
   String(logs[0][3]).indexOf('No HTML file named ' + PORTAL_FILE_V19 + ' was found.') >= 0,
   'one 18 SYSTEM LOG row, PORTAL PAGE FILE MISSING, carrying the error text');
ok(Object.keys(S.SHEETS).join() === TAB.LOG && S.SENT.length === 0 && Object.keys(S.PROPS).length === 0,
   'nothing else is written, stored or sent');

const QUOTA = 'Service invoked too many times for one day: synthetic quota text';
const unloadable = serve(new Error(QUOTA));
logs = logRows();
ok(/could not be loaded/.test(unloadable) && !/missing/i.test(unloadable) && !/is empty/.test(unloadable) &&
   unloadable.indexOf("'" + PORTAL_FILE_V19 + "'") >= 0,
   'any other loading error: the page names the file and says it could not be loaded, not that it is missing');
ok(unloadable.indexOf(QUOTA) < 0 && unloadable.indexOf('too many times') < 0 && /18 SYSTEM LOG/.test(unloadable),
   'the error text stays off the page, which points at 18 SYSTEM LOG instead');
ok(logs.length === 1 && logs[0][1] === 'ERROR' && logs[0][2] === 'PORTAL PAGE FILE COULD NOT BE LOADED' &&
   String(logs[0][3]).indexOf(QUOTA) >= 0,
   'one 18 SYSTEM LOG row, PORTAL PAGE FILE COULD NOT BE LOADED, carrying the error text');
ok(unloadable.length < 1500 && !/<script/i.test(unloadable) && !/@/.test(unloadable) &&
   SERVED.title === 'SCEMS Field Training Portal' && SERVED.xfo === 'ALLOWALL' && S.SENT.length === 0,
   'short, plain, names nobody, same title and framing, nothing sent');

[['', 'an empty file'], ['  \n\t ', 'a whitespace-only file']].forEach(([content, label]) => {
  const page = serve(content);
  const rows = logRows();
  ok(page.indexOf("'" + PORTAL_FILE_V19 + "'") >= 0 && /is empty, so there is nothing to serve/.test(page) &&
     fixSteps(page) !== '' && fixSteps(page) === fixSteps(missing),
     label + ': handled like a missing file (a named page with the same fix steps), and it says the file is empty');
  ok(rows.length === 1 && rows[0][1] === 'ERROR' && rows[0][2] === 'PORTAL PAGE FILE EMPTY',
     label + ': one 18 SYSTEM LOG row, PORTAL PAGE FILE EMPTY');
});

serve(PAGE);
ok(logRows().length === 0 && SERVED.html.indexOf('data-scems-form="EVAL"') >= 0,
   'a file that is there is served and writes no 18 SYSTEM LOG row');

// Any web visitor reaches doGet, so a broken deployment must not add a log
// row per page load: at most one per kind every 10 minutes (script cache).
const realCache = global.CacheService, CACHE = {};
global.CacheService = { getScriptCache: () => ({ get: k => (k in CACHE ? CACHE[k] : null), put: (k, v) => { CACHE[k] = String(v); } }) };
world(null); prodTab(TAB.LOG, []);
doGet(); doGet(); doGet();
const afterThree = logRows().length;
FILE = new Error(QUOTA); doGet(); doGet();
const kinds = logRows().map(r => r[2]).join(' | ');
global.CacheService = realCache;
ok(afterThree === 1 && kinds === 'PORTAL PAGE FILE MISSING | PORTAL PAGE FILE COULD NOT BE LOADED',
   'three loads with the file missing write one row; two more with another error write one more (got ' + kinds + ')');

// Phase 3b verifier v1 (P3B-7), round 5 TR33: the 10 minutes start only when the row really is on 18 SYSTEM LOG.
// When systemLog_ could not write it and fell back to Logger, the next page load must try again.
{
  const C33 = {};
  global.CacheService = { getScriptCache: () => ({ get: k => (k in C33 ? C33[k] : null), put: (k, v) => { C33[k] = String(v); } }) };
  const keyed = () => Object.keys(C33).some(k => /^SCEMS_PAGE_PROBLEM_LOGGED_/.test(k));
  world(null);                                   // no 18 SYSTEM LOG tab: the row goes to Logger
  doGet();
  const keyedNoTab = keyed();
  prodTab(TAB.LOG, []);                          // the tab is there again, inside the 10 minutes
  doGet();
  const rowsAfter = logRows().map(r => r[2]).join(' | ');
  doGet();
  ok(!keyedNoTab && rowsAfter === 'PORTAL PAGE FILE MISSING' && logRows().length === 1 && keyed(),
     'no 18 SYSTEM LOG tab: nothing is cached, so the next load writes the row; after that the 10 minutes hold (got ' + rowsAfter + ')');
  Object.keys(C33).forEach(k => delete C33[k]);
  world(null); prodTab(TAB.LOG, []);
  const sh33 = S.SHEETS[TAB.LOG], realRange33 = sh33.getRange;
  sh33.getRange = function () { const r = realRange33.apply(this, arguments); r.setValues = () => { throw new Error('synthetic write failure'); }; return r; };
  doGet();
  const keyedFailed = keyed(), rowsFailed = logRows().length;
  delete sh33.getRange; if (sh33.getRange !== realRange33) sh33.getRange = realRange33;
  doGet();
  ok(!keyedFailed && rowsFailed === 0 && logRows().length === 1 && logRows()[0][2] === 'PORTAL PAGE FILE MISSING',
     'the write to 18 SYSTEM LOG fails: nothing is cached, so the next load writes the row');
  global.CacheService = realCache;
}

F.done();
