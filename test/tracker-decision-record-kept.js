// Joint review PJ18. The tracker side of the Training Decision Record parity
// check (test/portal-add-trainee.test.js, PJ18): runs each synthetic world of
// test/fixtures/decision-record-kept-vectors.json through THIS tree's tracker
// (Code.gs, loaded with test/tracker-fakes.js) and prints, per world and per
// delivery mode (the tracker's own LIVE / TEST flag), what the tracker keeps
// (decisionRecordKeptNamesV20_8_, beside activeTraineesV20_1_) and the
// Decision Record's Trainee list refreshDropdownsV20_8_ writes. A tracker from
// before round 4 TR23 has no decisionRecordKeptNamesV20_8_: it prints
// {"available":false}. Read only; synthetic data only. Run in its own process
// so the tracker's globals never meet the portal's.
//   node test/tracker-decision-record-kept.js test/fixtures/decision-record-kept-vectors.json
process.env.TZ = 'America/New_York';
const fs = require('fs');
const F = require('./tracker-fakes.js');
const { S } = F;
F.install();
eval(F.code());
const V = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
if (typeof decisionRecordKeptNamesV20_8_ !== 'function') {
  process.stdout.write(JSON.stringify({ available: false }) + '\n');
  process.exit(0);
}
systemLog_ = function () {};
if (!('ItemType' in FormApp)) FormApp.ItemType = { LIST: 'LIST' };
function listItem(title) {
  let c = [];
  return { asListItem: () => ({ getTitle: () => title, setChoiceValues: v => { c = v.slice(); },
                                getChoices: () => c.map(x => ({ getValue: () => x })) }),
           choices: () => c.slice() };
}
function world(w, mode) {
  F.reset();
  Object.keys(w.tabs).forEach(name => { const g = w.tabs[name]; F.tab(name, g[0], g.slice(1)); });
  S.PROPS[LIVE_FLAG_KEY] = mode;
  const dec = listItem('Trainee');
  S.FORMS.DECFORM = { getId: () => 'DECFORM', getTitle: () => FORM_TITLES.DECISION, getItems: () => [dec] };
  S.PROPS.FORM_IDS = JSON.stringify(['DECFORM']);
  return dec;
}
const results = {};
V.worlds.forEach(w => {
  results[w.id] = {};
  ['LIVE', 'TEST'].forEach(mode => {
    world(w, mode);
    const active = activeTraineesV20_1_().map(r => r.name).sort();
    const kept = decisionRecordKeptNamesV20_8_(active);
    const dec = world(w, mode);
    let threw = '';
    try { refreshDropdownsV20_8_(); } catch (e) { threw = String(e.message || e); }
    results[w.id][mode] = { kept: kept, decisionRecord: dec.choices() };
    if (threw) results[w.id][mode].refreshThrew = threw;
  });
});
process.stdout.write(JSON.stringify({ available: true, results: results }) + '\n');
