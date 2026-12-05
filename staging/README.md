# Local staging harness for the Field Training portal

This directory runs the **real portal server code** (`portal/*.gs`, unmodified,
evaluated in the same order `test/portal.test.js` uses) and the real page
(`portal/Index.html`) against an emulation of the Apps Script services, over a
**synthetic** workbook.

Nothing here can reach Google. The emulator only knows the workbooks it built
itself, every person in them is invented and has an `@staging.invalid` address,
and `MailApp`/`GmailApp` messages are captured to an outbox and never sent. When
portal code tries to open a spreadsheet, form or file that is not part of the
sandbox, the call fails the way an inaccessible id fails on Google, and the
attempt is recorded as a **tripwire**.

You can run it two ways:

| | `server.js` | `dist/scems-staging-demo.html` |
|---|---|---|
| Runs the portal code in | Node (`America/New_York`, like the project) | your browser tab |
| Workbook state | `staging/.state/*.json`, shared by every browser session | this browser's `localStorage` only |
| Who you are | the `stg_identity` cookie, set by the switcher | the switcher, kept in `localStorage` |
| Network | localhost only | none at all (blocked by a Content-Security-Policy) |
| Used by | `walkthrough.js` (Playwright) | anyone you send the one file to |

Both show the same banner, **STAGING — synthetic data — not connected to
production**, and the same role switcher.

## Quick start

```bash
# 1. The server. Open http://127.0.0.1:8790/
node staging/server.js                    # reuses staging/.state if present
node staging/server.js --fresh            # rebuild the sandbox first
node staging/server.js --fresh --clock 2026-08-19T10:00:00-04:00   # see the sandbox "as of" its own dates
node staging/server.js --fresh --fixtures prod-urgent              # 04 URGENT CONCERNS RAW in its production shape
node staging/server.js --fresh --clock 2026-08-19T10:00:00-04:00 --fixtures prod-urgent,md-decisions
                                          # the Medical Director's decision queue, production-shaped
node staging/server.js --fresh --fixtures prod-shift               # no SHIFT on 01; each FTO's SHIFT on 22 (rule S)
node staging/server.js --fresh --fixtures archive                  # 17 TRAINEE ARCHIVE for the Division's Archived list
node staging/server.js --fresh --fixtures other-book               # a second synthetic book in PORTAL_OTHER_SPREADSHEET_IDS
node staging/server.js --fresh --fixtures dup-names                # two people, one name; a re-enrolment; PERSON ID on 19
node staging/server.js --fresh --book trashed                       # the tracker in the Drive trash
node staging/server.js --fresh --book no-master                     # opens, but 01 TRAINEE MASTER renamed: NOT_A_TRACKER
node staging/server.js --fresh --book not-tracker                   # pointed at another invented spreadsheet: NOT_A_TRACKER
node staging/server.js --source onefile   # run portal/SCEMS_PORTAL_ONE_FILE.gs instead of the split files

# 2. The single-file demo. Open the file in any browser; no server needed.
node staging/build-demo.js                # -> staging/dist/scems-staging-demo.html

# 3. The Playwright walk of every role on desktop, iPad and iPhone 13.
node staging/build-demo.js && node staging/walkthrough.js --out /some/dir
```

`walkthrough.js` uses `require('playwright')` and the Chromium that is already
installed; it installs nothing. It starts its own server on a free port with a
throwaway state directory, resets the sandbox before each device, writes PNGs
(device scale factor 1) and `walkthrough-report.json` into `--out`, and exits 1
if any check failed. A failing check is a finding, not a harness error: the
report says what was expected and what the screen or the workbook showed.

## The sandbox

The seed is the portal's **own** `setUpStaging()`, run inside the emulator as if
from the Apps Script editor by the Training Division test identity. It builds a
book of invented people (six trainees, two FTOs) and points the portal at it
in STAGING mode. Owner decision D-2 (the two-key release is for a Paramedic
only) is in the seed: Theo Marsh (Paramedic, Phase 4, every skill signed off)
has the Division Chief's key on `16 DECISIONS RAW` and an Advancement review
AWAITING MEDICAL DIRECTOR on `12 DECISION QUEUE`, so Theo cannot be cleared until
the Medical Director's key is filed; Priya Okafor (Advanced EMT, Phase 4) is
cleared on the Division key alone. The harness then does three things to that
synthetic book, and nothing else:

1. rewrites every `@example.org` address the portal's seed writes to `@staging.invalid`;
2. sets the leadership script properties an operator would set
   (`PORTAL_DIVISION_EMAILS`, `PORTAL_MEDICAL_EMAILS`, `PORTAL_SUPERVISORS`);
3. optionally applies fixtures (comma-separated, applied in order). Header
   rows are the **production header rows** (header names only, taken from the
   2026-12-02 snapshot schema); every row under them is invented.
   - `prod-urgent` replaces `04 URGENT CONCERNS RAW` with rows that exercise
     every branch of the Medical Director's concerns list under rule U (D9:
     only a non-blank RESOLUTION (TCO) closes a concern): open, resolved
     (Jamie Rivers: RESOLUTION, DATE CLOSED and STATUS Closed - hidden),
     marked Resolved by STATUS with no resolution (Sam Ledger - still open,
     with "Marked closed, but no resolution is recorded"), and a concern
     filed with no trainee named. The sandbox's own `04` (from
     `setUpStaging()`) has production's `RESOLUTION (TCO)`, `DATE CLOSED`,
     `STATUS` and `OWNER` columns (round 8b), so rule U reads it the same
     way; its one concern has no resolution and is open.
   - `prod-shift` takes the SHIFT column off `01 TRAINEE MASTER` (as in
     production) and adds SHIFT to `22 FTO ROSTER` (Dana Whitlock A, Marcus
     Vane B). Under rule S (D10) a trainee's shift is then their FTO's: the A
     supervisor sees Jamie Rivers, Alex Bramble and Theo Marsh, the B
     supervisor Priya Okafor. Sam Ledger has no FTO, so their shift is not
     recorded: each supervisor sees "1 active trainee has no recorded
     shift" (no name), and the Training Division's People tab names them
     under **Shift not recorded**.
   - `archive` writes `17 TRAINEE ARCHIVE` with the header the tracker
     writes (`DATE ARCHIVED, TRAINEE, LEVEL, ENTRY PROFILE, FTO, PHASE AT
     EXIT, FINAL STATUS, EVALS LOGGED, NOTES`): Morgan Tally archived twice
     (the newest row is listed, "2 archive entries") and Rosa Quill (also
     still on the master), plus one evaluation for Morgan Tally on `02`. The
     Division's Menu lists them under **Archived**; each opens the
     read-only record view. No other role is sent the list.
   - `other-book` builds a second invented spreadsheet ("SCEMS STAGING —
     second tracker (invented)") holding one more evaluation for Jamie
     Rivers, and lists it in `PORTAL_OTHER_SPREADSHEET_IDS`. `POST
     /__staging/otherbook {"state": "trashed" | "unavailable" |
     "unconfirmed" | "available"}` makes it unreadable the same ways as the
     tracker (D11): trashed or unopenable, its rows are left out and every
     role's screen says so, naming it by its place in the property, never
     by file id; Drive not answering, its rows are shown with a note. It is
     registered with the emulator, so reaching for it is never a tripwire.
   - `md-decisions` is the Medical Director's decision flow. `12 DECISION
     QUEUE` gets the live header row **as it is**, blank E and every label
     from E on one column to the right of its data (A-D04 / B-13), over data
     in the positions the tracker writes. Items, against the sandbox clock:
     a clinical disagreement for Jamie Rivers that is overdue, one for Alex
     Bramble inside its 72 hours, Theo Marsh's Advancement review
     (Paramedic, Phase 4) with the Division Chief's key filed and
     AWAITING MEDICAL DIRECTOR, an NRT outcome for Sam Ledger (a Division
     item, not the Medical Director's) and a closed item. `16 DECISIONS RAW` holds the
     decision records those rows imply, plus Priya Okafor's Division key
     (Advanced EMT: nothing for the Medical Director), and `02 FTO SHIFT EVAL
     RAW` gets the production header (the seed's evaluations, Theo's among
     them, carried over column by column) plus the two evaluations that
     raised the clinical items. It replaces all of 12 and 16, so the seed's
     own rows there are written again.
   - `dual-keys` files both release authorisations for Theo Marsh (Division
     Chief of Training and Medical Director, two different invented people,
     after Theo's Advancement review was raised) and closes that review on 12,
     so a two-key release can be walked to the end. The walkthrough also
     clears Priya Okafor, an Advanced EMT, on the Division key alone.
   - `dup-names` is a name that picks more than one row of `01 TRAINEE
     MASTER` (post-3b addendum, rule K1). Alex Bramble is re-enrolled: a
     Cleared / Independent row (Marcus Vane, Phase 4, shift B) sits ABOVE their
     active row, and every screen and write uses the one active row (Dana
     Whitlock, Phase 3, shift A); Marcus Vane is not their officer through the
     cleared row. Kai Fern is two people on two ACTIVE rows (an EMT with Dana
     Whitlock on A shift, `kai.fern.one@staging.invalid`; a Paramedic with
     Marcus Vane on B shift, `kai.fern.two@staging.invalid`), with a record
     under the shared name on `02` (one evaluation from each officer, the same
     day), `03`, `04` and `PORTAL COACHING`. Both Kai Ferns, both officers and
     both supervisors get a red "Record held back" notice and nothing of
     either enrolment; the Training Division and the Medical Director get the
     record under a red "Two people, one name" caution; every write keyed by
     the name is refused ("More than one active trainee row matches this
     name. ...") and writes nothing. `19 SKILL EVIDENCE LOG` gains a `PERSON
     ID` column and `90 PERSON REGISTRY` two TRAINEE rows: one 19 row says
     TRAINEE Jamie Rivers but carries Theo Marsh's PERSON ID, and it is
     Theo's, as the tracker counts it. On 19, one combined skills-log
     response (three skills for Alex Bramble written in one batch) is not on
     the Inbox Settle list, and one response written twice (the same
     Tourniquet row again ten minutes later) is.

### Test identities

| Switcher | Address | Resolves to |
|---|---|---|
| Trainee — Jamie Rivers | `jamie.rivers@staging.invalid` | TRAINEE |
| FTO — Dana Whitlock | `dana.whitlock@staging.invalid` | FTO |
| Training Division | `division.lead@staging.invalid` | TRAINING_DIVISION |
| Supervisor (A shift) | `supervisor.a@staging.invalid` | SUPERVISOR |
| Medical Director | `medical.director@staging.invalid` | MEDICAL_DIRECTOR |
| Trainee — Alex Bramble / Sam Ledger, FTO — Marcus Vane, Supervisor (B shift) | `…@staging.invalid` | as named |
| Trainee — Kai Fern #1 / #2 (dup-names fixture) | `kai.fern.one@staging.invalid`, `kai.fern.two@staging.invalid` | TRAINEE under `dup-names`; NONE without it |
| Unrecognised account | `stranger@staging.invalid` | NONE |
| Google does not name the visitor | (empty) | NONE |

The role is decided by the **portal's own** `resolveViewerV1_()` from
`Session.getActiveUser()`. The switcher changes only what the emulated
`Session` reports. It never calls `switchRoleForTestingV1` and never edits
portal code or the roster.

### Staging controls

Under **Staging controls** in the bar:

- **Portal mode**: sets `PORTAL_MODE` on the synthetic book to STAGING, LIVE or PRODUCTION, so you can see the
  LIVE and read-only screens without any real data;
- **Clock**: the real clock, or the sandbox's own date (2026-08-19 14:00 ET). The setUpStaging data is dated
  August 2026, so with the real clock everyone reads "100+ days ago". The sandbox clock runs on from the moment it
  is set (Reset sandbox sets it again), so hours left count down;
- **Latency**: how long each `google.script.run` call takes to come back (0 to 4 s), for testing loading states and
  double taps;
- **Fail next call**: the next server call fails before it runs (nothing written), for testing error handling;
- **Tracker book**: makes the portal's target book unreadable the ways production's can be: **In the Drive trash**
  (it still opens, as Google allows until the purge, and `DriveApp` reports `isTrashed()`), **Cannot be opened**
  (`openById` and `DriveApp` refuse it, as for a deleted or unshared file) or **Not configured** (the target script
  property removed; **Available** puts it back). **Opens; Drive not answering** leaves the book readable but makes
  `DriveApp.getFileById` fail with a service error, so the portal cannot confirm the book is not in the trash and
  every role's screen carries that as a non-blocking note. Only ever the sandbox book; never a tripwire;
- **Reset sandbox**: runs the seed again;
- **Inspector**: tabs and row counts, the captured outbox, tripwires, fidelity notes and the last executions with
  their sheet-read counts.

### State on disk (server)

`staging/.state/` (gitignored) holds `books.json` (workbooks, Drive), `properties.json`
(script/user properties, cache, triggers, harness settings), `outbox.json`, and
`journal.json` (executions, logs, tripwires, notes). Dates are stored as
`{"$date": iso}`. Every request that writes saves before it responds, so a page
refresh, a new browser, or a server restart sees what was written.

Server endpoints (all under `/__staging/`, localhost only, POSTs need
`x-staging: 1` and a JSON body): `doget`, `rpc`, `identity`, `reset`, `mode`,
`clock`, `failnext`, `book` (`{"state": "available" | "trashed" | "unavailable" | "unconfigured" | "unconfirmed" | "no-master" | "not-tracker"}`;
the last two are the PR1 cases: a book that opens but has no `01 TRAINEE MASTER` tab, and a target that is
another invented spreadsheet - every role gets the blocking "not pointed at the tracker" screen and every write refuses),
`sandbox` (`{"remembered": false}` makes the portal forget which book is the sandbox, so STAGING is
pointed at a book that is not the remembered sandbox and the server treats it as read only;
`{"remembered": true}` puts it back), `tab` (`{"tab": "02 FTO SHIFT EVAL RAW" | "03 SELF-REFLECTION RAW" |
"20 SKILL VALIDATION QUEUE" | "PORTAL COACHING", "state": "renamed" | "present"}` renames that tab in the sandbox,
or gives it back its name: every screen that reads it says it was not read - "Not known" / "Not read", the tab
and the fix - and none shows zeros or an all-clear), `summary`, `outbox`, `state`.

## Layout

```
core/gas-emulator.js    Apps Script services. Environment-agnostic: no Node or DOM APIs.
core/portal-runtime.js  Loads the .gs sources, runs one execution per call, seeds. Environment-agnostic.
client/gsr-shim.js      google.script.run / host / url / history inside the app iframe.
client/shell.js         The outer page: banner, switcher, controls, inspector, RPC bridge.
lib/page.js             Node helpers shared by the server and the demo build.
server.js               localhost HTTP server.
build-demo.js           The single-file demo.
walkthrough.js          Playwright walk of every role on three devices.
```

## How faithful it is

**Emulated the way the platform behaves** (each one matters to this code):

- one **execution per call**: every `doGet`, `google.script.run` call and editor run re-evaluates the whole
  script, so `PEOPLE_CACHE_V1`, `TAB_CACHE_V1` and the rest start empty each time, as on Google;
- only top-level functions not ending in `_` are callable from the page;
- `google.script.run` marshalling: a `Date` anywhere in a return value makes the page receive `null` (reported
  in the inspector and as a flash), `undefined` array items become `null`, and a `Date` or function argument
  fails the call;
- the page is served in a sandboxed iframe with the same sandbox flags Apps Script uses, `<base target="_top">`,
  `alert`/`confirm` and pop-ups (the PDF report) work as they do there; the title and viewport meta tag from
  `doGet` are applied to the outer page;
- HtmlService templates scan the raw page for `<? ?>` markers (including inside comments) like the real one;
- Sheets: `getLastRow()` is the last row with content, ranges outside the grid throw, `setValues` dimension
  mismatches throw the real message, a written string is parsed like typed input (numbers, `TRUE`/`FALSE`,
  ISO and US dates, a leading apostrophe forces text), and list data validation with "reject input" is
  enforced on script writes;
- `Session.getActiveUser()` is the visitor; `getEffectiveUser()` is the deployer (`portal.owner@staging.invalid`),
  as with "Execute as: me";
- `SpreadsheetApp.getUi()` throws "Cannot call SpreadsheetApp.getUi() from this context", as in a web app.

**Not emulated, or only approximately** — results in these areas prove nothing about Google:

- No live Google service is involved. Passing here does not show the deployed web app works; the deployed
  build, its OAuth grants and its `/exec` URL are BLOCKED from this container.
- **Concurrency**: one execution at a time. `LockService` always grants. Two people writing at once cannot be
  reproduced here.
- **Quotas and timing**: no 6-minute limit, no Sheets latency. Execution times in the inspector are Node times;
  read counts are a better guide to real cost.
- **Formulas** are stored as text, never evaluated. Number formats, conditional formatting, protections,
  filters and charts are no-ops.
- **FormApp/DriveApp** only know staging resources. Every registered production form id fails (recorded as a
  tripwire), so form-link cards always fall back to "switched off" or no link, and anything that would write
  to a real form is shown as an attempt, not performed.
- **Error text**: a server exception reaches the page as `Error.message` without a prefix. Whether the live
  runtime prefixes it ("Error: …") is unverified.
- `Date`-in-return → `null` follows Google's documented restriction on legal return types and widely reported
  behaviour; it has not been re-checked against the live runtime from here.
- The demo runs in the **browser's** time zone; the server and the walkthrough use `America/New_York`. The seed
  dates each item at noon Eastern and the sandbox clock is a fixed instant, so the hours on the Medical Director's
  chips are the same in every zone. The Overdue/Breached word, the missed-window sentence and the shown dates
  still follow the browser's zone, because the start of today and the dates use local time. On a computer set
  to a US time zone the demo reads as the walkthrough expects (it compares UTC and Eastern time at the sandbox
  start). Between UTC+5 and UTC+8 the Overdue item can read Breached at once or within the first hour, from
  UTC+8 eastward every date reads one day late, and in UTC the item turns Breached 6 hours after the clock is
  set. Production is not affected: the server uses the script's time zone.
- The demo removes the page's Google Fonts `<link>` tags (system fonts are used instead); the server serves
  the page byte-for-byte and the walkthrough blocks and records the font request.
- Google's own chrome around a web app (the "created by another user" banner, account chooser, OAuth consent)
  is not reproduced.
- **Tracker book states**: whether a real trashed spreadsheet still opens with `openById` until it is purged, and
  the exact error text Google gives for a deleted or unshared one, are assumptions (inferred, not re-checked from
  here); so is the shape of a Drive service error (the "unconfirmed" state). The production tracker really is in
  the Drive trash (verified from Drive metadata, 2026-12-02); its behaviour through the deployed portal is BLOCKED.
- **The Training Decision Record link**: form links are off in staging and the production forms are unreachable,
  so the Medical Director's "Record your decision" button is never shown here; only its absence and the plain
  explanation are walked. The button itself is covered by `test/portal-ui-medical.test.js` with a fixture URL.
