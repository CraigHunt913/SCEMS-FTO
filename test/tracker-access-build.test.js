// SCEMS v20.8 — the tracker says which build it is (D16, shared rule B).
//
// Four materially different integration builds all reported 'v20.8.0', so a
// paste could not be tied to the commit that was tested. tools/build-tracker.js
// now stamps SCEMS_BUILD into Code.gs: the first 8 hex of sha256 of the
// tracker/*.gs sources as concatenated, the same method as the portal's
// PORTAL_BUILD. versionReportV20_1 and both health checks print
// 'v20.8.0 build <hash>'.
//
// Synthetic accounts only. Nothing is sent.
//   node test/tracker-access-build.test.js
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const F = require('./tracker-fakes.js');
const { S, ok, section, prodTab } = F;
const { FILES } = require('../tools/tracker-plan.js');
const { build } = require('../tools/build-tracker.js');
F.install();
const CODE = F.code();
eval(CODE);

const SRC = path.join(F.ROOT, 'tracker');
const recomputed = crypto.createHash('sha256')
  .update(FILES.map(([n]) => fs.readFileSync(path.join(SRC, n + '.gs'), 'utf8')).join('\n'))
  .digest('hex').slice(0, 8);

// ---------------------------------------------------------------- //
section('The stamp in Code.gs is the hash of tracker/*.gs');
// ---------------------------------------------------------------- //
const stamped = (CODE.match(/^var SCEMS_BUILD = '([0-9a-f]{8})';$/m) || [])[1];
ok(!!stamped, 'Code.gs carries one top-level SCEMS_BUILD of 8 hex characters (' + stamped + ')');
ok((CODE.match(/^var SCEMS_BUILD = /mg) || []).length === 1, 'exactly one');
ok(stamped === recomputed, 'and it equals sha256(tracker/*.gs joined in build order).slice(0, 8) = ' + recomputed);
ok(typeof SCEMS_BUILD === 'string' && SCEMS_BUILD === recomputed, 'the loaded script sees the same value');
ok(new RegExp('^ \\* Build ' + recomputed + '$', 'm').test(CODE.slice(0, 2000)), 'the file header names the build too');
ok(!FILES.some(([n]) => /var SCEMS_BUILD/.test(fs.readFileSync(path.join(SRC, n + '.gs'), 'utf8'))),
   'no source file holds the stamp, so the hash is never computed over itself');
ok(build() === CODE, 'rebuilding an unchanged tree gives the same file, stamp included (deterministic)');

// ---------------------------------------------------------------- //
section('The real build tool, on a temporary copy of the repository (review8 F6)');
// ---------------------------------------------------------------- //
// A changed source gives a changed stamp. This runs tools/build-tracker.js
// itself (the command a person runs), not a recomputation in this test, so a
// build tool that kept an old stamp or hashed the wrong files would fail here.
const stampOf = code => (String(code).match(/^var SCEMS_BUILD = '([0-9a-f]{8})';$/m) || [])[1];
const headerStampOf = code => (String(code).slice(0, 2000).match(/^ \* Build ([0-9a-f]{8})$/m) || [])[1];
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'scems-tracker-build-'));
try {
  fs.cpSync(F.ROOT, TMP, { recursive: true, filter: src => !/^(\.git|node_modules)$/.test(path.basename(src)) });
  const runBuild = () => {
    execFileSync(process.execPath, [path.join(TMP, 'tools', 'build-tracker.js')], { cwd: TMP, stdio: 'pipe' });
    return fs.readFileSync(path.join(TMP, 'Code.gs'), 'utf8');
  };
  const unchanged = runBuild();
  ok(unchanged === CODE && stampOf(unchanged) === stamped,
     'the build tool run on an unchanged copy writes this Code.gs exactly, stamp ' + stamped);
  fs.appendFileSync(path.join(TMP, 'tracker', FILES[0][0] + '.gs'), ' ');
  const changed = runBuild();
  const newStamp = stampOf(changed);
  ok(!!newStamp && newStamp !== stamped && headerStampOf(changed) === newStamp,
     'one extra space in one source: the build tool writes a different stamp, in the header and on the last line (' +
     stamped + ' -> ' + newStamp + ')');
  const copyHash = crypto.createHash('sha256')
    .update(FILES.map(([n]) => fs.readFileSync(path.join(TMP, 'tracker', n + '.gs'), 'utf8')).join('\n'))
    .digest('hex').slice(0, 8);
  ok(newStamp === copyHash, 'and the new stamp is the hash of the changed sources (' + copyHash + ')');
  ok(build() === CODE, 'the repository itself is untouched (still builds to this Code.gs)');
} finally {
  fs.rmSync(TMP, { recursive: true, force: true });
}

// ---------------------------------------------------------------- //
section('What a person running the checks sees');
// ---------------------------------------------------------------- //
const label = SCEMS_VERSION + ' build ' + recomputed;
F.reset();
prodTab(TAB.LOG, []);
S.ACTIVE = 'owner@example.invalid'; S.EFFECTIVE = 'owner@example.invalid'; S.UI = false;   // owner, script editor
const vr = String(versionReportV20_1());
ok(vr.indexOf('SCEMS source version : ' + label) >= 0, 'versionReportV20_1 prints "' + label + '"');
const hc = String(healthCheckV20_2());
ok(hc.split('\n')[0].indexOf(label) >= 0, 'healthCheckV20_2 prints it on its first line');
let rh = '';
try { rh = String(runtimeHealthCheckV20_1()); } catch (e) { rh = 'THREW ' + e.message; }
ok(rh.split('\n')[0].indexOf(label) >= 0, 'runtimeHealthCheckV20_1 prints it on its first line' +
   (/^THREW/.test(rh) ? ' — ' + rh.slice(0, 120) : ''));
ok(SCEMS_VERSION === 'v20.8.1', 'the version itself is unchanged by this check (v20.8.1)');

F.done();
