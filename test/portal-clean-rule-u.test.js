// Rule U note parity, portal against tracker (cleanup round, items P4 and P7a).
//
// The note 'Marked closed, but no resolution is recorded' is informational:
// it never changes open / closed. The lead's text (CONTRACT.md "Rule U note
// wording", "Matching detail", "hyphens", "what a word is"):
//   - open unless RESOLUTION (TCO) is non-blank after Normalise;
//   - the note when there is no resolution AND (DATE CLOSED is non-blank after
//     Normalise, OR the normalised STATUS (Normalise, lower case, collapse
//     spaces) BEGINS WITH closed / resolved / complete / completed / done /
//     case closed / no action AND holds no negation);
//   - a negation is one of the WORDS not, never, open, opened, reopen,
//     reopened, re-opened, pending, or a word ending in n't / n\u2019t;
//   - a WORD is a maximal run of letters (\p{L}), digits (\p{N}) and
//     apostrophes (' or \u2019); every other character separates words.
//
// Runs the portal's urgentRowStateV1_ (portal/20_Data.gs) and the tracker's
// urgentConcernStateV20_8_ (tracker/60_reporting.gs, read from Code.gs, read
// only) on one table of STATUS strings, each crossed with RESOLUTION and DATE
// CLOSED variants, and asserts that both give the lead's answer.
//
// TRACKER_DIFFERS lists the strings on which the tracker as built in this
// checkout (8f5ad76) does not yet read words the lead's way: n't before a
// hyphen ("closed don't-know", one of the lead's twelve vectors), a non-ASCII
// letter next to a negation, a word in quotation marks. For those the portal
// is held to the lead's text and the tracker's answer is printed, not
// asserted: the tracker side is aligned on its own branch, and this test
// does not edit tracker files.
//
//   node test/portal-clean-rule-u.test.js
process.env.TZ = 'America/New_York';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let PASS = 0, FAIL = 0;
function ok(c, w) { if (c) { PASS++; console.log('  PASS  ' + w); } else { FAIL++; console.log('  FAIL  ' + w); } }
function section(t) { console.log('\n' + t); }
function show(x) { return String(JSON.stringify(x)).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')); }

// The tracker, read only, in its own scope.
const F = require('./tracker-fakes.js');
F.install();
const TR = new Function(F.code() + '\n;return { state: urgentConcernStateV20_8_, note: URGENT_MARKED_CLOSED_NOTE_V20_8 };')();
// The portal, in its own scope (the rule U functions are pure).
const PO = new Function(['00_Config', '10_Identity', '20_Data'].map(n =>
  fs.readFileSync(path.join(ROOT, 'portal', n + '.gs'), 'utf8')).join('\n') +
  '\n;return { state: urgentRowStateV1_, note: URGENT_MARKED_CLOSED_NOTE_V1 };')();

function tracker(res, st, closed) {
  const s = TR.state([res, st, closed], { resolution: 0, status: 1, dateClosed: 2 });
  return { open: !!s.open, note: s.note === TR.note ? 'note' : (s.note ? 'OTHER:' + s.note : '') };
}
function portal(res, st, closed) {
  const s = PO.state([res, st, closed], 0, 1, 2);
  return { open: !!s.open, note: s.note === PO.note ? 'note' : (s.note ? 'OTHER:' + s.note : '') };
}

/* [STATUS, note shown?] with no resolution and a blank DATE CLOSED. */
const LEAD_65 = [  // the lead's 65-row table (test/portal-views-round8b.test.js H7)
  ['Closed', true], ['CLOSED', true], ['closed.', true], ['Closed?', true], ['Closed by TCO', true],
  ['Closed/Resolved', true], ['Closed-out', true], ['Case closed', true], ['Case Closed', true], ['Resolved', true],
  ['Complete', true], ['Completed by FTO', true], ['Done', true], ['Done?', true], ['No action', true],
  ['No action needed', true], ['No  action', true], ['Close', false], ['Close out', false], ['Closes', false],
  ['Closing', false], ['Closure', false], ['Closedown', false], ['Was closed', false], ['Already closed', false],
  ['Marked complete', false], ['Was resolved', false], ['Case resolved', false], ['Concern closed', false], ['TCO: closed', false],
  ['- Closed', false], ['1. Closed', false], ['"Closed"', false], ['Not closed', false], ['Closed, not resolved', false],
  ['Never closed', false], ['Open', false], ['Reopened', false], ['Re-opened', false], ['Closed (re-opened)', false],
  ['Closed - opened in error', false], ['Closed then reopened', false], ['Closed, reopen if needed', false], ['Pending closure', false],
  ['Resolved - pending review', false], ["Closed; can't confirm", false], ['Closed; can\u2019t confirm', false],
  ['Closed; cannot confirm', true], ['Done - noted', true], ['Closed (notified TCO)', true], ['Completed - opening new case', true],
  ['Incomplete', false], ['Unresolved', false], ['Not complete', false], ['No further action', false],
  ['No action taken yet, pending', false], ['Handled', false], ['Finished', false], ['In progress', false],
  ['Opened and closed', false], ["Shouldn't be closed", false], ['Clos\u200Bed', true], [' Closed', true],
  ['Closed\uFEFF', true], ['Cl\u00C2osed', true]
];
const LEAD_HYPHENS = [  // "a hyphen splits words"
  ['Closed (re-open)', false], ['Closed, open-ended', false], ['Closed - re-open if seen again', false],
  ['Resolved; re-opened', false], ['Done (non-urgent)', true], ['Closed-out by TCO', true], ['Completed - follow-up booked', true]
];
const LEAD_WORDS = [    // "what a word is": the lead's twelve shared vectors
  ['closed_not', false], ['closed pending_review', false], ["closed'not", true], ['closed\u2019not', true],
  ["closed don't-know", false], ['closed/open', false], ['Closed (not needed)', false], ['closed isn\u2019t', false],
  ['Closed: noted', true], ['closed cannot', true], ['Closed - re-opened', false], ['Resolved_pending', false]
];
const MORE = [          // more separators, digits, case and spacing
  ['Closed|open', false], ['Closed+pending', false], ['Closed (Pending)', false], ['Closed\tnot', false],
  ['Done:open', false], ['Closed; wasn\u2019t', false], ["Closed n't", false], ['closed... open', false],
  ['Case closed_pending', false], ['No action_needed', true], ['Complete (re-open requested)', false],
  ['Closed–open', false], ['Closed—never', false], ['Closed2 not', false], ['Closed open2', true],
  ['CLOSED  BY  TCO', true], ['\u00A0Closed\u00A0', true], ['Closed (opening a new file)', true],
  ['Resolved, notified FTO', true], ['Done; never again', false], ['No action - not needed', false],
  ['Closed [pending]', false], ['Closed {open}', false], ['Closed #not', false], ['Closed @pending', false]
];
const TRACKER_DIFFERS = [  // portal held to the lead's text; the tracker's answer is printed
  ["closed don't-know", false],     // the lead's vector (also in LEAD_WORDS): n't before a hyphen
  ["Closed, isn't-it", false],      // n't before a hyphen (the tracker checks n't on the whole hyphenated word)
  ['Closed éopen', true],       // a non-ASCII letter is part of the word: 'éopen' is not 'open'
  ["Closed 'not' sure", true],      // apostrophes are word characters: "'not'" is not the word 'not'
  ['Closed \u2019never\u2019', true]
];
const TABLE = LEAD_65.concat(LEAD_HYPHENS, LEAD_WORDS, MORE);
const PENDING = TRACKER_DIFFERS.map(x => x[0]);
const PARITY = TABLE.filter(([s]) => PENDING.indexOf(s) < 0);
const RES = ['', 'Resolved on shift by the TCO.', '\u200B', '\u00A0', ' \uFEFF ', '\u00C2'];
const CLOSED = ['', '2026-11-30', ' ', '\u200B', '\u00A0\u00A0', new Date(2026, 10, 30, 12)];
const resolved = r => String(r).replace(/[\u00C2\u200B-\u200D\uFEFF]/g, '').replace(/\u00A0/g, ' ').trim() !== '';
const dated = c => String(c).replace(/[\u00C2\u200B-\u200D\uFEFF]/g, '').replace(/\u00A0/g, ' ').trim() !== '';

/* ================================================================== */
section('P4  the table (' + TABLE.length + ' STATUS strings; ' + PARITY.length + ' asserted in both projects)');
/* ================================================================== */
ok(PARITY.length >= 80 && LEAD_65.length === 65 && LEAD_WORDS.length === 12,
   'at least 80 STATUS strings asserted in both projects: the lead\'s 65, the hyphen forms, the lead\'s word vectors and more');
ok(TABLE.some(([s]) => /\u2019/.test(s)) && TABLE.some(([s]) => /-/.test(s)) && TABLE.some(([s]) => /_/.test(s)),
   'it holds curly apostrophes, hyphenated forms and underscores');

/* ================================================================== */
section('P4  STATUS alone (no resolution, DATE CLOSED blank): the lead\'s answer, in both projects');
/* ================================================================== */
PARITY.forEach(([st, want]) => {
  const p = portal('', st, ''), t = tracker('', st, '');
  ok(p.open && (p.note === 'note') === want && t.open && t.note === p.note,
     show(st) + ' -> ' + (want ? 'note' : 'no note') + ' (portal ' + (p.note || '-') + ', tracker ' + (t.note || '-') + ')');
});

/* ================================================================== */
section('P4  every STATUS crossed with RESOLUTION and DATE CLOSED: open and note agree');
/* ================================================================== */
{
  let n = 0;
  const diff = [], wrong = [];
  PARITY.forEach(([st, want]) => RES.forEach(res => CLOSED.forEach(cl => {
    n++;
    const p = portal(res, st, cl), t = tracker(res, st, cl);
    const expOpen = !resolved(res);
    const expNote = expOpen && (dated(cl) || want);
    if (p.open !== t.open || p.note !== t.note) diff.push(show([res, st, String(cl)]) + ' portal ' + JSON.stringify(p) + ' tracker ' + JSON.stringify(t));
    if (p.open !== expOpen || (p.note === 'note') !== expNote) wrong.push(show([res, st, String(cl)]) + ' ' + JSON.stringify(p));
  })));
  ok(diff.length === 0, n + ' cases: portal and tracker give the same open and note' + (diff.length ? ': ' + diff.slice(0, 5).join(' | ') : ''));
  ok(wrong.length === 0, n + ' cases: open exactly when RESOLUTION is non-blank after Normalise is absent; the note exactly as the lead says' +
     (wrong.length ? ': ' + wrong.slice(0, 5).join(' | ') : ''));
}

/* ================================================================== */
section('P4/P7a  the lead\'s words on the portal for every string; the tracker printed where it is not aligned yet');
/* ================================================================== */
TABLE.concat(TRACKER_DIFFERS).forEach(([st, want]) => {
  const p = portal('', st, '');
  ok(p.open && (p.note === 'note') === want, 'portal: ' + show(st) + ' -> ' + (want ? 'note' : 'no note'));
});
/* ================================================================== */
/* ================================================================== */
TRACKER_DIFFERS.forEach(([st, want]) => {
  const t = tracker('', st, '');
  console.log('  INFO  tracker: ' + show(st) + ' -> ' + (t.note || 'no note') +
              (((t.note === 'note') === want) ? ' (agrees)' : ' (TRACKER DIFFERS from the lead\'s text)'));
});

/* ================================================================== */
section('P7a  a letter or digit in any script right after the opening word: not a listed word');
/* ================================================================== */
// A fixed sample of the rule U fuzz: the reviewer's reference written from
// the contract text alone, run on 140,535 cases (the reviewer's 120,028 and
// 20,507 more with a non-ASCII character right after the opening word): the
// portal and the tracker cleanup's urgentConcernStateV20_8_ each differ from
// it on 0. The portal read only ASCII a-z and 0-9 after the opening word, so
// 'closed' + U+00E9 got the note (8,283 of those cases differed at d750e6b).
// [RESOLUTION, STATUS, DATE CLOSED, open, note]
const NON_ASCII = [
  ['', 'closedé', '', true, false], ['', 'Closedñ', '', true, false], ['', 'resolvedß', '', true, false],
  ['', 'done٣', '', true, false], ['', 'Closed²', '', true, false], ['', 'no actionж', '', true, false],
  ['', 'case closed中', '', true, false], ['', 'completedΩ', '', true, false], ['', 'CLOSEDÉ by TCO', '', true, false],
  ['', 'completeı', '', true, false], ['', 'Clo​sedñ', '', true, false], ['', 'ClosedÂé', '', true, false],
  [' ', ' doneé', '', true, false], ['​', 'no action٣(case closed 7', '​', true, false],
  [' ', 'Closed²﻿close, completeß', '', true, false],
  ['', 'Closed é', '', true, true], ['', 'Closed·', '', true, true], ['', 'closed–é', '', true, true],
  ['', 'closed́', '', true, true], ['', 'closedé', '11/20/2026', true, true], ['x', 'closedé', '', false, false]
];
NON_ASCII.forEach(([res, st, cl, open, note]) => {
  const p = portal(res, st, cl);
  ok(p.open === open && (p.note === 'note') === note,
     'portal: ' + show([res, st, cl]) + ' -> ' + (open ? 'open' : 'resolved') + ', ' + (note ? 'note' : 'no note'));
});
// The tracker cleanup (its own branch), when its worktree is beside this one: the same answers.
{
  const trk = path.join(ROOT, '..', 'wt8-ctrk', 'Code.gs');
  if (fs.existsSync(trk)) {
    const T2 = new Function(fs.readFileSync(trk, 'utf8') +
      '\n;return { state: urgentConcernStateV20_8_, note: URGENT_MARKED_CLOSED_NOTE_V20_8 };')();
    const differ = NON_ASCII.filter(([res, st, cl]) => {
      const t = T2.state([res, st, cl], { resolution: 0, status: 1, dateClosed: 2 }), p = portal(res, st, cl);
      return !!t.open !== p.open || (t.note === T2.note) !== (p.note === 'note');
    });
    ok(differ.length === 0, 'the tracker cleanup\'s urgentConcernStateV20_8_ gives the same ' + NON_ASCII.length + ' answers' +
       (differ.length ? ' (differ: ' + differ.map(x => show(x[1])).join(', ') + ')' : ''));
  }
}
NON_ASCII.slice(0, 3).forEach(([res, st, cl, open, note]) => {
  const t = tracker(res, st, cl);
  console.log('  INFO  tracker in this checkout (8f5ad76): ' + show(st) + ' -> ' + (t.note || 'no note') +
              (((t.note === 'note') === note) ? ' (agrees)' : ' (differs; aligned on the tracker cleanup branch)'));
});

console.log('\n' + PASS + ' passed, ' + FAIL + ' failed');
process.exit(FAIL ? 1 : 0);
