// SCEMS v20.8 — the tracker web app names a missing page instead of going blank (A4).
//
// The tracker's doGet serves the HTML file PORTAL_FILE_V19 ('portal') from
// the Apps Script project. When that file is not in the project, portalHtmlV19_
// returns html '' and doGet used to serve an empty page: nothing on screen
// said what was wrong. It now serves a short plain page naming the missing
// file. Nothing else about doGet changes: when the file is there it is served
// exactly as before. Synthetic data only. Nothing is sent.
//   node test/tracker-access-doget.test.js
const F = require('./tracker-fakes.js');
const { S, ok, section } = F;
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
  createHtmlOutputFromFile: name => { OPENED.push(name); if (FILE === null) throw new Error('No HTML file named ' + name + ' was found.'); return output(FILE); },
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

F.done();
