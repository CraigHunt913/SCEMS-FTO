// SCEMS v20.8 round 8b cleanup, T11 (Phase 3 finding P3-O3): the tracker build
// has a check-only mode, the twin of `node tools/build-one-file.js --check`.
//
//   node tools/build-tracker.js --check
//
// writes nothing, exits 0 when Code.gs is exactly a fresh build of tracker/*.gs
// (the SCEMS_BUILD stamp included), and otherwise exits non-zero with a
// one-line reason. Run here on the repository itself and on a temporary copy
// with one character changed at a time. Since the review of 8824c64 (F5, F6):
// a tracker/*.gs file the build plan does not name, or a planned file that is
// not there, fails with one line; a mistyped argument prints the usage, exits
// 2 and writes nothing; a missing order-check fixture is one line, not a stack.
// Since the re-review of c48eb5b (R2, R3): every write-mode refusal comes
// before any write (the frozen Code-before-refile.gs included), and --split
// refuses to change an existing tracker/*.gs file unless --force is given.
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
  const at = fresh.indexOf('function decisionAlerts_(v, verifiedEmail) {');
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

  // ---------------------------------------------------------------- //
  section('F5  tracker/ and the build plan (FILES in tools/tracker-plan.js) must name the same files');
  // ---------------------------------------------------------------- //
  fs.writeFileSync(CODE, fresh);
  fs.rmSync(path.join(TMP, 'tracker'), { recursive: true, force: true });
  fs.cpSync(path.join(F.ROOT, 'tracker'), path.join(TMP, 'tracker'), { recursive: true });
  ok(run(TMP, ['--check']).status === 0, 'control: the copy is fresh again');
  const EXTRA = path.join(TMP, 'tracker', '96_extra.gs');
  fs.writeFileSync(EXTRA, 'function extraV99_() { return 1; }\n');
  snap = snapshot(TMP);
  r = run(TMP, ['--check']);
  ok(r.status === 1 && oneLine(r.err) && /tracker\/96_extra\.gs is not in the build plan \(FILES in tools\/tracker-plan\.js\)/.test(r.err) &&
     snapshot(TMP) === snap,
     'a .gs file the plan does not name: exit 1, one line naming it, nothing written (' + r.err.trim() + ')');
  r = run(TMP, []);
  ok(r.status === 1 && /Not built: tracker\/96_extra\.gs is not in the build plan/.test(r.err) && snapshot(TMP) === snap,
     'and the write mode refuses too, writing nothing (its code would never reach Code.gs)');
  fs.rmSync(EXTRA);
  const PLANNED = path.join(TMP, 'tracker', '99_config.gs');
  fs.renameSync(PLANNED, PLANNED + '.away');
  snap = snapshot(TMP);
  r = run(TMP, ['--check']);
  ok(r.status === 1 && oneLine(r.err) && /names tracker\/99_config\.gs, which does not exist/.test(r.err) && !/\n\s+at /.test(r.err) &&
     snapshot(TMP) === snap,
     'a planned file that is not there: exit 1, one line, no stack trace (' + r.err.trim() + ')');
  fs.renameSync(PLANNED + '.away', PLANNED);
  ok(run(TMP, ['--check']).status === 0, 'control: restored, the check passes again');

  // ---------------------------------------------------------------- //
  section('F6  a mistyped argument prints the usage, exits 2 and writes nothing');
  // ---------------------------------------------------------------- //
  fs.appendFileSync(path.join(TMP, 'tracker', '00_core.gs'), '\n');   // Code.gs is now stale, so a write would show
  fs.rmSync(path.join(TMP, 'test', 'fixtures', 'Code-before-refile.gs'), { force: true });
  [['--check=1'], ['-check'], ['--Check'], ['--chek'], ['check'], ['--check', '--split'], ['--check', 'extra'],
   ['--force'], ['--split', '--force', '--check'], ['--split', '--split']].forEach(args => {
    const before = snapshot(TMP);
    const u = run(TMP, args);
    ok(u.status === 2 && oneLine(u.err) && /usage: node tools\/build-tracker\.js \[--check \| --split \[--force\]\]/.test(u.err) && !u.out.trim() &&
       snapshot(TMP) === before && !fs.existsSync(path.join(TMP, 'test', 'fixtures', 'Code-before-refile.gs')),
       JSON.stringify(args.join(' ')) + ': usage on one line, exit 2, nothing written' +
       (args.length > 1 ? ' (at 8824c64 the second argument was ignored)' : ' (at 8824c64 it ran the write mode, exit 0)'));
  });
  r = run(TMP, ['--check']);
  ok(r.status === 1 && /is stamped [0-9a-f]{8} but tracker\/\*\.gs builds/.test(r.err), 'control: --check itself still reports the stale Code.gs');
  const FIX = path.join(TMP, 'test', 'fixtures', 'Code-after-refile.gs');
  fs.renameSync(FIX, FIX + '.away');
  snap = snapshot(TMP);
  r = run(TMP, ['--check']);
  ok(r.status === 1 && oneLine(r.err) && /test\/fixtures\/Code-after-refile\.gs is missing/.test(r.err) && !/\n\s+at /.test(r.err) &&
     snapshot(TMP) === snap,
     'the order-check fixture missing: exit 1, one line, no stack trace (' + r.err.trim() + ')');
  fs.renameSync(FIX + '.away', FIX);

  // ---------------------------------------------------------------- //
  section('R2  the write mode decides every refusal before it writes anything, the frozen copy included');
  // ---------------------------------------------------------------- //
  fs.rmSync(path.join(TMP, 'tracker'), { recursive: true, force: true });
  fs.cpSync(path.join(F.ROOT, 'tracker'), path.join(TMP, 'tracker'), { recursive: true });
  fs.writeFileSync(CODE, fresh);
  const ORIG = path.join(TMP, 'test', 'fixtures', 'Code-before-refile.gs');
  fs.rmSync(ORIG, { force: true });
  fs.writeFileSync(path.join(TMP, 'tracker', '15_extra.gs'), 'function extraV99_() { return 1; }\n');
  snap = snapshot(TMP);
  r = run(TMP, []);
  ok(r.status === 1 && oneLine(r.err) && /^Not built: tracker\/15_extra\.gs is not in the build plan.*Nothing was written\.$/.test(r.err.trim()) &&
     !fs.existsSync(ORIG) && snapshot(TMP) === snap,
     'the frozen copy missing and an unplanned file present: exit 1, one line, and no file created (it wrote Code-before-refile.gs first)');
  fs.rmSync(path.join(TMP, 'tracker', '15_extra.gs'));
  fs.renameSync(FIX, FIX + '.away');
  snap = snapshot(TMP);
  r = run(TMP, []);
  ok(r.status === 1 && oneLine(r.err) && /Code-after-refile\.gs is missing/.test(r.err) && !fs.existsSync(ORIG) && snapshot(TMP) === snap,
     'the order-check fixture missing: the write mode refuses in one line too, and creates nothing');
  fs.renameSync(FIX + '.away', FIX);
  r = run(TMP, []);
  ok(r.status === 0 && fs.existsSync(ORIG) && fs.readFileSync(ORIG, 'utf8') === fresh && fs.readFileSync(CODE, 'utf8') === fresh,
     'control: with nothing to refuse, the write mode freezes the missing copy (from Code.gs as it was) and writes Code.gs');

  // ---------------------------------------------------------------- //
  section('R3  --split refuses to rewrite an existing tracker/*.gs file unless --force is given');
  // ---------------------------------------------------------------- //
  fs.copyFileSync(path.join(F.ROOT, 'test', 'fixtures', 'Code-before-refile.gs'), ORIG);   // the real frozen file
  const srcSnap = () => snapshot(path.join(TMP, 'tracker'));
  snap = snapshot(TMP);
  r = run(TMP, ['--split']);
  ok(r.status === 1 && oneLine(r.err) && /^Not built: --split would rewrite \d+ existing tracker\/\*\.gs files? .*--split --force.*Nothing was written\.$/.test(r.err.trim()) &&
     snapshot(TMP) === snap && /masterStatusWriteHoldV20_8_/.test(fs.readFileSync(CODE, 'utf8')),
     'a bare --split over the current sources: exit 1, one line, nothing written (it rewrote every source from the pre-refile file and exited 0)');
  const current = srcSnap();
  fs.readdirSync(path.join(TMP, 'tracker')).forEach(f => fs.rmSync(path.join(TMP, 'tracker', f)));
  r = run(TMP, ['--split']);
  const splitSrc = srcSnap();
  ok(r.status === 0 && fs.readdirSync(path.join(TMP, 'tracker')).filter(f => /\.gs$/.test(f)).length === 17 &&
     run(TMP, ['--check']).status === 0,
     'a bare --split into an empty tracker/ still works: 17 sources written, Code.gs built from them (--check exits 0)');
  snap = snapshot(TMP);
  r = run(TMP, ['--split']);
  ok(r.status === 0 && snapshot(TMP) === snap, 'a bare --split whose output equals the sources already there changes nothing and is allowed');
  fs.rmSync(path.join(TMP, 'tracker'), { recursive: true, force: true });
  fs.cpSync(path.join(F.ROOT, 'tracker'), path.join(TMP, 'tracker'), { recursive: true });
  fs.writeFileSync(CODE, fresh);
  ok(srcSnap() === current && current !== splitSrc, 'control: the current sources are back, and differ from the split');
  r = run(TMP, ['--split', '--force']);
  ok(r.status === 0 && srcSnap() === splitSrc && !/masterStatusWriteHoldV20_8_/.test(fs.readFileSync(CODE, 'utf8')),
     '--split --force, the deliberate case: the sources are rewritten from the pre-refile file and Code.gs rebuilt from them');
  fs.rmSync(path.join(TMP, 'tracker'), { recursive: true, force: true });
  fs.cpSync(path.join(F.ROOT, 'tracker'), path.join(TMP, 'tracker'), { recursive: true });
  r = run(TMP, ['--force', '--split']);
  ok(r.status === 0 && srcSnap() === splitSrc, 'the two flags in either order');
} finally {
  fs.rmSync(TMP, { recursive: true, force: true });
}

F.done();
