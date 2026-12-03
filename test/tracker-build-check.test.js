// SCEMS v20.8 round 8b cleanup, T11 (Phase 3 finding P3-O3): the tracker build
// has a check-only mode, the twin of `node tools/build-one-file.js --check`.
//
//   node tools/build-tracker.js --check
//
// writes nothing, exits 0 when Code.gs is exactly a fresh build of tracker/*.gs
// (the SCEMS_BUILD stamp included), and otherwise exits non-zero with a
// one-line reason. Run here on the repository itself and on a temporary copy
// with one character changed at a time.
//   node test/tracker-build-check.test.js
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const F = require('./tracker-fakes.js');
const { ok, section } = F;

const run = (root, args) => {
  const r = spawnSync(process.execPath, [path.join(root, 'tools', 'build-tracker.js')].concat(args || []),
    { cwd: root, encoding: 'utf8' });
  return { status: r.status, out: String(r.stdout || ''), err: String(r.stderr || '') };
};
/** sha256 of every file under dir, keyed by relative path: what "writes nothing" is checked against. */
function snapshot(dir) {
  const out = {};
  (function walk(d) {
    fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!/^(\.git|node_modules)$/.test(e.name)) walk(p); return; }
      out[path.relative(dir, p)] = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
    });
  })(dir);
  return JSON.stringify(out);
}
const oneLine = s => s.trim().length > 0 && s.trim().split('\n').length === 1;

// ---------------------------------------------------------------- //
section('--check on this repository');
// ---------------------------------------------------------------- //
const repoBefore = snapshot(path.join(F.ROOT, 'tracker')) + snapshot(path.join(F.ROOT, 'test', 'fixtures')) +
  crypto.createHash('sha256').update(fs.readFileSync(path.join(F.ROOT, 'Code.gs'))).digest('hex');
const here = run(F.ROOT, ['--check']);
ok(here.status === 0 && /^Code\.gs is up to date \(build [0-9a-f]{8}\)$/.test(here.out.trim()),
   'exit 0 on the clean tree: Code.gs is a fresh build, stamp included (' + here.out.trim() + here.err.trim() + ')');
ok(snapshot(path.join(F.ROOT, 'tracker')) + snapshot(path.join(F.ROOT, 'test', 'fixtures')) +
   crypto.createHash('sha256').update(fs.readFileSync(path.join(F.ROOT, 'Code.gs'))).digest('hex') === repoBefore,
   'and it wrote nothing (tracker/, test/fixtures/ and Code.gs byte for byte as before)');

// ---------------------------------------------------------------- //
section('--check on a temporary copy, one character changed at a time');
// ---------------------------------------------------------------- //
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'scems-tracker-check-'));
try {
  // Only what the build reads. Code-before-refile.gs is left out on purpose: the
  // write mode creates it when it is missing, and --check must not.
  fs.cpSync(path.join(F.ROOT, 'tools'), path.join(TMP, 'tools'), { recursive: true });
  fs.cpSync(path.join(F.ROOT, 'tracker'), path.join(TMP, 'tracker'), { recursive: true });
  fs.mkdirSync(path.join(TMP, 'test', 'fixtures'), { recursive: true });
  fs.copyFileSync(path.join(F.ROOT, 'test', 'fixtures', 'Code-after-refile.gs'), path.join(TMP, 'test', 'fixtures', 'Code-after-refile.gs'));
  const CODE = path.join(TMP, 'Code.gs');
  const fresh = fs.readFileSync(path.join(F.ROOT, 'Code.gs'), 'utf8');
  fs.writeFileSync(CODE, fresh);
  const stamp = (fresh.match(/^var SCEMS_BUILD = '([0-9a-f]{8})';$/m) || [])[1];

  let snap = snapshot(TMP);
  let r = run(TMP, ['--check']);
  ok(r.status === 0 && snapshot(TMP) === snap && !fs.existsSync(path.join(TMP, 'test', 'fixtures', 'Code-before-refile.gs')),
     'an exact copy: exit 0, and nothing written (not even the fixture the write mode creates)');

  // one character in the body of Code.gs
  const at = fresh.indexOf('function decisionAlerts_(v) {');
  const tampered = fresh.slice(0, at + 9) + 'X' + fresh.slice(at + 10);
  fs.writeFileSync(CODE, tampered);
  snap = snapshot(TMP);
  r = run(TMP, ['--check']);
  const line = fresh.slice(0, at).split('\n').length;
  ok(r.status !== 0 && oneLine(r.err) && new RegExp('differs from a fresh build at line ' + line + '\\b').test(r.err) &&
     /Run: node tools\/build-tracker\.js/.test(r.err),
     'one character changed in Code.gs: non-zero exit, one line naming line ' + line + ' (' + r.err.trim() + ')');
  ok(snapshot(TMP) === snap && fs.readFileSync(CODE, 'utf8') === tampered, 'and Code.gs is left as it was: --check repairs nothing');

  // one character of the stamp
  const badStamp = (stamp[0] === 'a' ? 'b' : 'a') + stamp.slice(1);
  fs.writeFileSync(CODE, fresh.replace("var SCEMS_BUILD = '" + stamp + "';", "var SCEMS_BUILD = '" + badStamp + "';"));
  r = run(TMP, ['--check']);
  ok(r.status !== 0 && oneLine(r.err) && r.err.indexOf('stamped ' + badStamp + ' but tracker/*.gs builds ' + stamp) >= 0,
     'one character of SCEMS_BUILD changed: non-zero exit, one line naming both stamps');

  // the stamp line gone (a paste cut short)
  fs.writeFileSync(CODE, fresh.replace(/^var SCEMS_BUILD = .*$/m, ''));
  r = run(TMP, ['--check']);
  ok(r.status !== 0 && oneLine(r.err) && /has no SCEMS_BUILD stamp/.test(r.err), 'no stamp: non-zero exit, and it says so');

  // one character in a source file: Code.gs is now stale
  fs.writeFileSync(CODE, fresh);
  const src = path.join(TMP, 'tracker', fs.readdirSync(path.join(TMP, 'tracker')).filter(f => /\.gs$/.test(f)).sort()[0]);
  fs.appendFileSync(src, ' ');
  r = run(TMP, ['--check']);
  ok(r.status !== 0 && oneLine(r.err) && new RegExp('stamped ' + stamp + ' but tracker/\\*\\.gs builds [0-9a-f]{8}').test(r.err),
     'one character added to a source: non-zero exit (Code.gs is stale)');

  // Code.gs missing
  fs.rmSync(CODE);
  r = run(TMP, ['--check']);
  ok(r.status !== 0 && oneLine(r.err) && /Code\.gs is missing/.test(r.err) && !fs.existsSync(CODE),
     'no Code.gs: non-zero exit, and none is written');

  // the write mode is unchanged: it rebuilds the stale file, and the check then passes
  fs.writeFileSync(CODE, fresh);
  const w = run(TMP, []);
  ok(w.status === 0 && fs.readFileSync(CODE, 'utf8') !== fresh && run(TMP, ['--check']).status === 0,
     'the write mode still writes Code.gs (the source changed above), after which --check exits 0');
} finally {
  fs.rmSync(TMP, { recursive: true, force: true });
}

F.done();
