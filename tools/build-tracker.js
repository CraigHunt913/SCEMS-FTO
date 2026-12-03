/**
 * Put the tracker back together from tracker/*.gs into one pasteable Code.gs.
 *
 * Same shape as the portal's one-file build: the sources are what you edit,
 * the single file is what you paste. Apps Script would happily hold fifteen
 * files, but pasting fifteen times is fifteen chances to paste one of them
 * into the wrong place.
 *
 *   node tools/build-tracker.js            writes Code.gs
 *   node tools/build-tracker.js --check    writes nothing; exits non-zero if
 *                                          Code.gs is not a fresh build
 *   node tools/build-tracker.js --split    the one-time refile: rebuilds
 *                                          tracker/*.gs from the frozen
 *                                          pre-refile file, then Code.gs;
 *                                          refuses (exit 1, nothing written)
 *                                          if that would change any existing
 *                                          tracker/*.gs file
 *   ... --split --force                    the same, changing them anyway
 *                                          (undoes every edit since the refile)
 *   anything else                          prints the usage, exits 2, writes
 *                                          nothing
 * Every refusal is decided before anything is written.
 *
 * Two things this refuses to do:
 *
 *   LOSE ANYTHING   Every declaration in the original must come out the other
 *                   side byte for byte. Not "equivalent" - identical.
 *
 *   REORDER A       Functions hoist, so moving one is free. A top-level
 *   DEPENDENCY      `var X = TAB.QUEUE` does not: it is evaluated where it
 *                   sits, and moving it above TAB makes it undefined at load
 *                   with no error anywhere. Eight constants in this file are
 *                   built from TAB or FORM_TITLES. The build checks each one
 *                   still lands after what it needs, and stops if not.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { parse } = require('./split-tracker.js');
const { FILES, fileFor, KEEP } = require('./tracker-plan.js');
const KEEP_SECTION = KEEP;

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'tracker');

/** Lines the rebuild deliberately does not carry over.
 *
 *  Kept here, at module scope, so the split and the verification cannot
 *  disagree about what "lost" means. Everything on this list is printed by
 *  the build when it runs, so dropping it stays a decision on the record
 *  rather than something nobody noticed. */
const OBSOLETE = [
  /^={4,}/, /^[0-9]{2}_[a-z_]+\.gs$/, /^SCEMS FTPD v[\d.]+ ?: ?[0-9]{2}_/,
  /PART \d+ of \d+/, /^PART \d/, /^PARTS \d/, /^earlier 0i files/,
  /^Save after each part/, /^it must print/, /CONSOLIDATED SINGLE-FILE BUILD/,
  /^Everything from v20\.1\.0h plus/, /^to exactly one definition of everything/
];

/** The refile split of codePath, computed and not written: { files: {
 *  name: the tracker/<name>.gs text }, buckets, dropped }. */
function splitPlan(codePath) {
  const src = fs.readFileSync(codePath, 'utf8');
  const units = parse(src);
  const buckets = {}, banners = {}, dropped = [];
  FILES.forEach(([f]) => { buckets[f] = []; banners[f] = []; });

  // A banner's prose belongs to whichever file its functions went to.
  //
  // This is where most of the design record lives, and all of it was about to
  // be lost. The v20.4 block is the only place that says 235 sites look a
  // column up by its header text, which is why renaming one on the sheet was
  // dangerous. The v20.3 block quotes the Chief describing what he wanted,
  // verbatim. Each ADD-ON header says why that function exists at all -
  // "through the FULL validated path, not around it" is the entire reason
  // recordSkillDirect is shaped the way it is.
  //
  // What IS dropped gets listed and printed rather than quietly discarded:
  // the ==== rules, the version-stamped filenames, and paste instructions for
  // a five-part release that has not existed since this became one file.

  const prose = u => u.lines
    .map(l => l.replace(/^[\s]*(\/\*+|\*+\/?|\/\/)?[\s]*/, '').replace(/[\s*\/=]+$/, '').trim())
    .filter(t => {
      if (!t) return false;
      if (OBSOLETE.some(re => re.test(t))) { dropped.push(t); return false; }
      return true;
    });

  // Loose text - an end-of-section note, a reviewer's aside - stays with the
  // declaration it followed. Dropping it because it is not code is exactly
  // the kind of quiet loss this rebuild exists to avoid.
  let last = null, waiting = [];
  units.forEach(u => {
    if (u.kind === 'banner') { waiting = waiting.concat(prose(u)); return; }
    if (u.kind === 'decl') {
      const f = fileFor(u);
      if (!f) throw new Error('Nothing says where ' + u.name + ' goes. Add it to tracker-plan.js.');
      if (waiting.length) { banners[f] = banners[f].concat(waiting); waiting = []; }
      buckets[f].push(u);
      last = f;
      return;
    }
    if (u.kind === 'other' && last && u.lines.some(l => l.trim())) buckets[last].push(u);
  });

  const files = {};
  FILES.forEach(([name, blurb]) => {
    const kept = (banners[name] || []).filter((v, i, arr) => arr.indexOf(v) === i);
    const head = '/**\n * SCEMS Field Training Tracker — ' + name + '\n *\n * ' +
      blurb.replace(/(.{1,72})( |$)/g, '$1\n * ').trimEnd() + '\n' +
      (kept.length
        ? ' *\n * What the blocks these came from used to say, kept because for several\n' +
          ' * of them it is the only record of why they exist:\n *\n' +
          kept.map(l => ' *   ' + l).join('\n') + '\n'
        : '') + ' */\n\n';
    files[name] = head + buckets[name].map(u => u.lines.join('\n').replace(/^\n+/, '')).join('\n\n') + '\n';
  });
  return { files: files, buckets: buckets, dropped: dropped };
}

/** Writes the refile split of codePath into tracker/ and lists what it
 *  deliberately did not carry over. Returns the buckets, as before. */
function splitOut(codePath, plan) {
  const p = plan || splitPlan(codePath);
  if (!fs.existsSync(SRC)) fs.mkdirSync(SRC);
  FILES.forEach(([name]) => fs.writeFileSync(path.join(SRC, name + '.gs'), p.files[name]));
  const dropped = p.dropped;
  if (dropped.length) {
    const once = dropped.filter((v, i, a2) => a2.indexOf(v) === i);
    console.log('deliberately not carried over (' + once.length + ' distinct lines: banner\n' +
      '  rules, version-stamped filenames, and paste instructions for a five-part\n' +
      '  release that has not existed since this became one file):');
    once.forEach(l => console.log('    ' + l));
  }
  return p.buckets;
}

/** v20.8 (D16, shared rule B). Which build this is: the first 8 hex of the
 *  sha256 of tracker/*.gs joined in build order, the same method as the
 *  portal's PORTAL_BUILD. Computed from the sources, before the stamp line
 *  exists, so it never covers itself. Deterministic: an unchanged tree gives
 *  the same stamp, and any change to any source gives a different one. */
function sourceText(name, sources) {
  return sources && sources[name] !== undefined ? sources[name] : fs.readFileSync(path.join(SRC, name + '.gs'), 'utf8');
}

/** `sources` (optional): { name: text } used in place of tracker/<name>.gs,
 *  so a split can be built and checked before anything is written. */
function buildHash(sources) {
  const stampSource = FILES.map(([name]) => sourceText(name, sources)).join('\n');
  return crypto.createHash('sha256').update(stampSource).digest('hex').slice(0, 8);
}

function build(sources) {
  // Each file's own header comes through. It names the file and says what
  // belongs in it, which is the navigation the single file otherwise has
  // none of - stripping it to avoid "too many headers" was throwing away
  // the point of the exercise.
  const parts = FILES.map(([name]) =>
    '/* ' + '='.repeat(70) + ' */\n' + sourceText(name, sources));
  const hash = buildHash(sources);
  return HEAD.replace(' * SCEMS FIELD TRAINING TRACKER\n', ' * SCEMS FIELD TRAINING TRACKER\n * Build ' + hash + '\n') +
    parts.join('\n\n') + '\n' + STAMP(hash);
}

/** The last thing in Code.gs. versionReportV20_1 and the health checks print
 *  it; a paste that was cut short has no stamp, and they say so. */
const STAMP = hash => [
  '',
  '/* ' + '='.repeat(70) + ' */',
  '/** BUILD STAMP. Written by tools/build-tracker.js; do not edit. The first',
  ' *  8 hex of sha256 over tracker/*.gs in build order. A test recomputes it. */',
  'var SCEMS_BUILD = \'' + hash + '\';',
  ''
].join('\n');

const HEAD = [
  '/**',
  ' * SCEMS FIELD TRAINING TRACKER',
  ' *',
  ' * BUILT FILE. Do not edit this. Edit the files in tracker/ and run',
  ' *   node tools/build-tracker.js',
  ' * A test fails if this file and those sources disagree.',
  ' *',
  ' * This used to be one file ordered by when each thing was written, with',
  ' * fourteen blocks marked ADD-ON appended to the bottom across six versions.',
  ' * It is now ordered by what each thing does. No behaviour changed in the',
  ' * move, and a test proves every declaration came through byte for byte.',
  ' */',
  ''
].join('\n');

/** Every line of the original, still there, the same number of times.
 *
 *  This is the check that matters, and it is deliberately parser-independent.
 *  Comparing parse(original) against parse(built) proved nothing at all: the
 *  same parser bug on both sides made two wrong answers agree, and a build
 *  that had truncated every array literal reported "all identical". A count
 *  of the actual lines cannot lie that way. */
function everyLineSurvived(original, built) {
  // Content, not indentation. A line of prose that moves from a banner into
  // a file header is the same line; a line that disappears is not.
  const bag = s => {
    const m = {};
    s.split('\n').forEach(l => {
      const k = l.replace(/^[\s]*(\/\*+|\*+\/?|\/\/)?[\s]*/, '')
                 .replace(/[\s*\/=-]+$/, '')
                 .replace(/\s+/g, ' ').trim();
      if (!k) return;
      if (/^[=\-*\/ ]+$/.test(k)) return;          // rules and blank comment lines
      m[k] = (m[k] || 0) + 1;
    });
    return m;
  };
  const a = bag(original), b = bag(built);
  const gone = [];
  Object.keys(a).forEach(k => {
    if ((b[k] || 0) >= a[k]) return;
    if (OBSOLETE.some(re => re.test(k))) return;   // dropped on purpose, and printed
    gone.push(k);
  });
  return gone;
}

/** Nothing lost, nothing gained, nothing reordered past what it needs. */
function verify(originalPath, built) {
  const before = parse(fs.readFileSync(originalPath, 'utf8')).filter(u => u.kind === 'decl');
  const after = parse(built).filter(u => u.kind === 'decl');

  // Compare the CODE, not the comment above it. A section heading that used
  // to float between two functions now travels with one of them, so the text
  // of a unit legitimately shifts; its body must not.
  const codeOf = u => {
    const ls = u.lines.slice();
    while (ls.length && !/^(function|var|const|let)\s/.test(ls[0])) ls.shift();
    return ls.join('\n').trim();
  };
  const b = {}, a = {};
  before.forEach(u => { b[u.name] = codeOf(u); });
  after.forEach(u => { a[u.name] = codeOf(u); });

  const lost = Object.keys(b).filter(n => !(n in a));
  const gained = Object.keys(a).filter(n => !(n in b));
  const changed = Object.keys(b).filter(n => n in a && a[n] !== b[n]);

  // the eight that must stay downstream of what builds them
  const order = {};
  after.forEach((u, i) => { order[u.name] = i; });
  const needs = { DECISIONS_TAB: 'TAB', ARCHIVE_TAB: 'TAB', SKILL_CATALOG_TAB: 'TAB',
    FTO_ROSTER_TAB_V19: 'TAB', TRAINEE_SKILLS_TAB_V19: 'TAB',
    EXPECTED_FORMS_V19: 'FORM_TITLES', SKILL_FORM_TITLE_V19: 'FORM_TITLES',
    HANDOVER_FORM_TITLE_V19: 'FORM_TITLES' };
  const misordered = Object.keys(needs).filter(n =>
    order[n] !== undefined && order[needs[n]] !== undefined && order[n] < order[needs[n]]);

  const gone = everyLineSurvived(fs.readFileSync(originalPath, 'utf8'), built);

  return { lost, gained, changed, misordered, gone,
           ok: !lost.length && !gained.length && !changed.length &&
               !misordered.length && !gone.length,
           count: before.length };
}

module.exports = { splitOut, splitPlan, build, buildHash, verify, everyLineSurvived, OBSOLETE, SRC };

const USAGE = 'usage: node tools/build-tracker.js [--check | --split [--force]]   (no argument writes Code.gs; ' +
  '--check writes nothing; --split rebuilds tracker/ from the frozen pre-refile file and, without --force, ' +
  'refuses to change an existing tracker/*.gs file)';

/** Round 8b cleanup (F5). '' when tracker/*.gs and the build plan (FILES in
 *  tools/tracker-plan.js) name the same files; otherwise a one-line reason. A
 *  .gs file the plan does not name would never reach Code.gs, and a planned
 *  file that is not there would stop the build with a stack trace. */
function planProblem(willWrite) {
  const planned = FILES.map(([name]) => name + '.gs');
  const have = (fs.existsSync(SRC) ? fs.readdirSync(SRC).filter(f => /\.gs$/.test(f)) : [])
    .concat((willWrite || []).map(n => n + '.gs')).filter((v, i, a) => a.indexOf(v) === i).sort();
  const extra = have.filter(f => planned.indexOf(f) < 0);
  const missing = planned.filter(f => have.indexOf(f) < 0);
  if (extra.length) {
    return 'tracker/' + extra.join(', tracker/') + (extra.length > 1 ? ' are' : ' is') +
      ' not in the build plan (FILES in tools/tracker-plan.js), so ' + (extra.length > 1 ? 'they' : 'it') +
      ' would never reach Code.gs';
  }
  if (missing.length) {
    return 'the build plan (FILES in tools/tracker-plan.js) names tracker/' + missing.join(', tracker/') +
      ', which ' + (missing.length > 1 ? 'do' : 'does') + ' not exist';
  }
  return '';
}

/** P3-O3: `node tools/build-tracker.js --check`, the twin of
 *  tools/build-one-file.js --check. Writes nothing at all (not Code.gs, not
 *  the frozen fixture the write mode creates when it is missing). Exit 0 when
 *  Code.gs is exactly what a fresh build gives, SCEMS_BUILD stamp included;
 *  otherwise exit 1 with a one-line reason on stderr: also (F5) when tracker/
 *  and the build plan disagree, and (F6) when the order-check fixture is gone. */
function check(codePath) {
  const plan = planProblem();
  if (plan) return { ok: false, why: plan };
  const built = build();
  const FIXTURE = path.join(ROOT, 'test', 'fixtures', 'Code-after-refile.gs');
  if (!fs.existsSync(FIXTURE)) {
    return { ok: false, why: 'test/fixtures/Code-after-refile.gs is missing, so the declaration-order check cannot run' };
  }
  const v = verify(FIXTURE, built);
  if (v.misordered.length) {
    return { ok: false, why: 'a declaration moved above something it is built from (' + v.misordered.join(', ') + ')' };
  }
  if (!fs.existsSync(codePath)) return { ok: false, why: 'Code.gs is missing' };
  const current = fs.readFileSync(codePath, 'utf8');
  if (current === built) return { ok: true, why: 'Code.gs is up to date (build ' + buildHash() + ')' };
  const stamp = s => (s.match(/^var SCEMS_BUILD = '([0-9a-f]{8})';$/m) || [])[1];
  const have = stamp(current), want = buildHash();
  let why;
  if (!have) why = 'Code.gs has no SCEMS_BUILD stamp (cut short or hand-edited); the sources build ' + want;
  else if (have !== want) why = 'Code.gs is stamped ' + have + ' but tracker/*.gs builds ' + want;
  else {
    const a = current.split('\n'), b = built.split('\n');
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    why = 'Code.gs differs from a fresh build at line ' + (i + 1) + ' (stamp ' + have + ' matches, so Code.gs itself was edited)';
  }
  return { ok: false, why: why };
}

module.exports.check = check;
module.exports.planProblem = planProblem;

// Round 8b cleanup (F6): the arguments are exact. --check=1, -check, --Check,
// a second argument, anything unknown: the usage, exit 2, nothing written.
// (R3: --split, the one-time refile, and --split --force.)
const ARGS = require.main === module ? process.argv.slice(2) : [];
const ARGS_OK = [[], ['--check'], ['--split'], ['--split', '--force'], ['--force', '--split']]
  .some(a => a.length === ARGS.length && a.every((x, i) => x === ARGS[i]));
if (require.main === module && !ARGS_OK) {
  console.error('Unknown argument ' + JSON.stringify(ARGS.join(' ')) + '. ' + USAGE + '. Nothing was written.');
  process.exit(2);
}

if (require.main === module && ARGS[0] === '--check') {
  let r;
  try { r = check(path.join(ROOT, 'Code.gs')); }
  catch (e) { r = { ok: false, why: 'the check could not run (' + String(e && e.message || e).split('\n')[0] + ')' }; }
  if (r.ok) { console.log(r.why); process.exit(0); }
  console.error('Code.gs is STALE: ' + r.why + '. Run: node tools/build-tracker.js');
  process.exit(1);
}

if (require.main === module) {
  const CODE = path.join(ROOT, 'Code.gs');
  // The file as it was shipped, frozen. Every build is checked against it, so
  // "the refile changed nothing" is a thing the machine asserts rather than a
  // thing I claim. It can be deleted once nobody needs the reassurance.
  const ORIG = path.join(ROOT, 'test', 'fixtures', 'Code-before-refile.gs');
  const SPLIT = ARGS.indexOf('--split') >= 0, FORCE = ARGS.indexOf('--force') >= 0;
  // Round 8b cleanup (R2): every refusal below is decided before anything is
  // written; the frozen copy above is made (when it is missing) only after
  // all of them have passed. It was copied first, so a refused build still
  // wrote it and then said "Nothing was written."
  const refuse = why => {
    console.error('Not built: ' + why + '. Nothing was written.');
    process.exit(1);
  };
  const freeze = !fs.existsSync(ORIG) && fs.existsSync(CODE);

  let sources = null, split = null;
  if (SPLIT) {
    // the split reads the frozen file, or Code.gs when it is not frozen yet (which is what gets frozen)
    const from = fs.existsSync(ORIG) ? ORIG : CODE;
    if (!fs.existsSync(from)) refuse('there is no test/fixtures/Code-before-refile.gs and no Code.gs to split');
    try { split = splitPlan(from); }
    catch (e) { refuse('the split could not be planned (' + String(e && e.message || e).split('\n')[0] + ')'); }
    // Round 8b cleanup (R3): --split rewrote every tracker/*.gs from the frozen
    // pre-refile file and exited 0, silently undoing every change since the
    // refile. It now refuses when any existing source would change, unless
    // --force says that is the point. Into an empty tracker/ it works as before.
    const changing = FILES.map(([name]) => name).filter(name => {
      const f = path.join(SRC, name + '.gs');
      return fs.existsSync(f) && fs.readFileSync(f, 'utf8') !== split.files[name];
    });
    if (changing.length && !FORCE) {
      refuse('--split would rewrite ' + changing.length + ' existing tracker/*.gs file' + (changing.length > 1 ? 's' : '') +
        ' (tracker/' + changing.slice(0, 3).join('.gs, tracker/') + '.gs' + (changing.length > 3 ? ', ...' : '') +
        ') from the frozen pre-refile file, undoing every change made since the refile; run --split --force only if that is what you mean');
    }
    sources = split.files;
  }
  // Round 8b cleanup (F5): a source the plan does not name would be left out
  // of Code.gs without a word, so the write mode refuses too.
  const plan = planProblem(SPLIT ? FILES.map(([name]) => name) : []);
  if (plan) refuse(plan);
  const FIXTURE = path.join(ROOT, 'test', 'fixtures', 'Code-after-refile.gs');
  if (!fs.existsSync(FIXTURE)) refuse('test/fixtures/Code-after-refile.gs is missing, so the declaration-order check cannot run');
  const built = build(sources);

  // The lossless check belongs to the REFILE, and it is a historical fact:
  // the file before it and the file straight after it, both frozen, compared
  // in test/tracker-refile.test.js. It is not a constraint on every edit made
  // afterwards - a fix is supposed to change the code, and a build that
  // refused to let it would be a build nobody could use.
  //
  // What the build still enforces is the part that stays true forever: no
  // declaration may move above something it is built from.
  const v = verify(FIXTURE, built);
  if (v.misordered.length) refuse('a declaration moved above something it is built from (' + v.misordered.join(', ') + ')');

  // Every check has passed: only now is anything written.
  if (freeze) fs.copyFileSync(CODE, ORIG);
  if (SPLIT) {
    splitOut(null, split);
    console.log('split ' + (fs.existsSync(ORIG) ? ORIG : CODE) + ' into ' + SRC);
  }
  fs.writeFileSync(CODE, built);
  const changes = v.lost.length + v.gained.length + v.changed.length;
  console.log('wrote Code.gs  (' + Math.round(built.length / 1024) + ' KB, ' +
    built.split('\n').length + ' lines, ' + v.count + ' declarations' +
    (changes ? ', ' + changes + ' changed since the refile' : ', unchanged since the refile') + ')');
  if (v.lost.length)    console.log('  removed: ' + v.lost.join(', '));
  if (v.gained.length)  console.log('  added:   ' + v.gained.join(', '));
  if (v.changed.length) console.log('  edited:  ' + v.changed.join(', '));
}
