// SCEMS v20.8 (Phase 3b, review ID-2 parity): the tracker side of the shared
// response-tab vectors. test/fixtures/response-tab-classes.json lists row-1
// headers of Google Forms response tabs and the class each should get; the
// portal reads the same file in test/portal-response-tab-classes.test.js
// (responseTabClassV1_). This file runs every vector through the tracker's
// own router, classifySheetEventV20_1_, so the two projects cannot drift:
// a tab the portal lists as waiting for the tracker is one the tracker would
// route the same way, and a tab the portal leaves out as the Decision Record
// is one the tracker mirrors onto 16 DECISIONS RAW.
// Header names only; no response values, no people.
//   node test/tracker-response-tab-classes.test.js
process.env.TZ = 'America/New_York';
const fs = require('fs');
const path = require('path');
const F = require('./tracker-fakes.js');
const { ok, section, tab } = F;
F.install();
eval(F.code());

const V = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'response-tab-classes.json'), 'utf8'));
const classes = V.classes || [];

section('Shared vectors: the file is well formed');
ok(Array.isArray(V.vectors) && V.vectors.length >= 10, V.vectors.length + ' vectors');
ok(V.vectors.every(v => Array.isArray(v.headers) && classes.indexOf(v['class']) >= 0),
   'every vector has a header row and a known class');
for (const c of ['skill-combined', 'eval', 'reflect', 'urgent', 'decision', '']) {
  ok(V.vectors.some(v => v['class'] === c), 'at least one vector of class ' + JSON.stringify(c));
}

section('Shared vectors: the tracker router gives every vector its class');
V.vectors.forEach(function (v, i) {
  F.reset();
  const sh = tab('Form Responses ' + (90 + i), v.headers, [], 1);
  let got;
  try { got = classifySheetEventV20_1_(sh); } catch (e) { got = 'THREW ' + String(e.message || e).slice(0, 60); }
  ok(got === v['class'], v.name + ': ' + JSON.stringify(got) + (got === v['class'] ? '' : ' (expected ' + JSON.stringify(v['class']) + ')'));
});

F.done();
