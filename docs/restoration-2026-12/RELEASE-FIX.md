# Fix release and rollback: tracker v20.8.1 and portal 2.12.1

Status: **RELEASED BY THE OWNER ON 2026-12-05.** The owner pasted the tracker `Code.gs` (build `a54952e9`) at about
16:17 UTC (11:17 Eastern) and deployed the portal (portal-2.12.1, build `193ea250`) as a new version of the existing
deployment by 18:14 UTC (1:14 PM Eastern); see "Release record" below. The rollback procedures below still apply.

**What it is.** The fixes for the defects that the independent re-verification of 2026-12-05 found in the released
build (DEFECTS.md section 3.9, P3C-T1 to P3C-T9 and P3C-P1 to P3C-P6), plus the two gaps that the integration check
then found in the tracker fixes (fix round 9b: RF9-A and RF9-B, and the review findings RV9B-1 to RV9B-6). It changes
code only. It adds no tab, column, form, trigger, property, approval key or access rule, and it changes no historical
record. The one new rule, the reason standard on tracker skill decisions, is under "What changes for people".

Source for both files: branch `claude/scems-tracker-restore-zi7ouh`, code at commit `d7214da` (later commits on the
branch change documents only).

| Piece | What you paste | Where | Check after paste |
| --- | --- | --- | --- |
| Portal ("SCEMS Portal" project) | `portal/SCEMS_PORTAL_ONE_FILE.gs` | that project's `Code.gs` | run `portalPasteCheck`: `The paste is complete. portal-2.12.1, build 193ea250, page is 218513 characters.` |
| Tracker (the Apps Script project bound to the tracker spreadsheet) | `Code.gs` (repository root) | Extensions → Apps Script → `Code.gs` | health check first line: `SCEMS HEALTH CHECK — v20.8.1 build a54952e9 — read only, …` |

The build code (8 characters) is computed from the source files when the file is built. If it matches, the whole file
from that build was pasted. Tracker: if the line says `build (none: ...)`, the paste was cut short; paste again. Portal:
if `portalPasteCheck` is missing from the function list, or a red error appears, paste again.

**What is live now.** Portal `portal-2.12.0 build b7fd621a` and tracker `v20.8.0 build 615507e8`, released the morning
of 2026-12-05 ([RELEASE.md](RELEASE.md)). The first scheduled tracker run on that build passed (RELEASE.md step 6).

**How it was tested.** On the repair branch only, at commit `d7214da`: 99 test files, 10,776 assertions passed, 0
failed; the staging walkthrough on desktop, tablet and phone sizes, 1,271 checks, 0 failed, 0 console errors, 399
screenshots (the same checks as the round 9 merge); each fix reproduced before and after by an independent reviewer
and then re-verified by a separate verifier; an integration check of the two pieces together, including one updated
without the other (on the round 9 builds; round 9b changed the tracker only, and its verifier compared the new tracker
with the round 9 tracker on synthetic and production-shaped data); and a final check of this document against the code
at `d7214da` by two independent checkers (the exact messages, function and menu names, and the safety claims:
permissions, order, rollback, scheduled jobs). Not tested (BLOCKED): sign-ins other than the owner's, real form
submissions, real phones, the run time of the new skills-form check on the live forms.

## Before you start (about 5 minutes)

1. **The tracker spreadsheet must not be in the Drive trash.** (It was not at 12:50 UTC on 2026-12-05.)
2. **Save what is live now. This is the rollback.**
   - **Portal:** "SCEMS Portal" project → Deploy → **Manage deployments**. Write down the **version number** of the
     active web-app deployment (the one deployed on 2026-12-05). That number is the one-click rollback.
   - **Tracker:** tracker spreadsheet → Extensions → Apps Script → `Code.gs` → select all → copy → paste into a new
     Google Doc named `ROLLBACK tracker Code.gs v20.8.0 (date)`. (The same code is also in the repository at commit
     `6ca45b9`, file `Code.gs`, build `615507e8`: the commit released on 2026-12-05.)
   - **Do not use the earlier rollback Doc** made on 2026-12-05 before the first release. It holds the older v20.7.1
     code. The rollback for this release is v20.8.0, the code that is live now.
3. **Pick a quiet time.** Each paste takes about a minute. A form submitted during a paste runs on whichever code is
   saved at that moment; nothing is lost either way.
4. **No property changes.** Leave every script property as it is. This release needs none.
5. **Runtime (look, do not change).** In the tracker's Apps Script project, Project Settings (the gear icon): "Enable
   Chrome V8 runtime" should be ticked. The new reason check was tested on that runtime. If it is not ticked, stop and
   report; do not change it.

## Portal 2.12.1 (recommended first; either order is safe)

**Run only `portalPasteCheck` in the portal project.** Run nothing else from the function list, in particular not
`goLive`, `FINISH`, `START`, any name in capitals, anything starting with `apply`, `undo`, `un`, `retire`, `add`,
`assign`, `enable`, `disable`, `fix`, `go`, `set`, `clear`, `point`, `lock` or `run`, and nothing that a message
suggests. (This replaces the
shorter list in RELEASE.md, which left some writing functions out.)

1. **Paste.** "SCEMS Portal" → `Code.gs` → select all → paste the whole of `portal/SCEMS_PORTAL_ONE_FILE.gs` → Save.
   - No red error marker should appear.
   - Run ▶ `portalPasteCheck`. Read the **Execution log** at the bottom of the editor: after the time and "Info", the
     line should read exactly
     `The paste is complete. portal-2.12.1, build 193ea250, page is 218513 characters.`
2. **Permissions.** No new permission screen is expected: 2.12.1 calls exactly the same Google services, and the same
   methods of them, as 2.12.0. You do not need to run `authorizePortalNow` or `warmFormCache` again. If Google does ask
   for a new permission at any point, stop and report what it asks for.
3. **Deploy.** Deploy → **Manage deployments** → select the active web app → pencil (Edit) → Version: **New version**
   → Deploy.
   - Do **not** use "New deployment". It would create a different link and break the QR codes.
   - Leave "Execute as" and "Who has access" as they are.
4. **Open pages should reload.** A portal tab opened before step 3 keeps showing the old screens (for example zeros
   where 2.12.1 says "Not known") until it is reloaded. Its saves reach the new code, which applies the new checks, so
   nothing is lost; but ask anyone with the portal open to reload it once step 3 is done.
5. **Smoke test (1 minute).** Open the usual portal link as yourself. The footer reads `portal-2.12.1 build 193ea250`
   and the Division desk lists trainees.

**Portal rollback (under a minute).** Deploy → Manage deployments → Edit → Version: the number you wrote down → Deploy.
Same link. Afterwards the footer reads `portal-2.12.0 build b7fd621a`. The editor still holds 2.12.1, so
`portalPasteCheck` still says 2.12.1; that is expected.

## Tracker v20.8.1

**In the tracker, use only these:** SCEMS menu → **What needs attention?**; Run ▶ `healthCheckV20_2` (the same check,
for the full text); Run ▶ `previewSkillMatrixRebuildV20_8`; and Run ▶ `restartLivenessAfterRollbackV20_8` only in the
re-paste case described below. Do not run any other function or SCEMS menu item, and do not run any function named on
a `run:` line of the health check (for example `goLive`, `fullBackupV20_1` or `WORK_AUDIT_FLAGS`). (This replaces the
shorter list in RELEASE.md, which left some writing functions and menu items out.) Delivery mode stays TEST.

1. **Paste.** Tracker spreadsheet → Extensions → Apps Script → `Code.gs` → select all → paste the whole of `Code.gs`
   → Save. Reload the spreadsheet; the **SCEMS** menu should appear as before.
2. **Health check.** SCEMS menu → **What needs attention?**
   - The first line should read `SCEMS HEALTH CHECK — v20.8.1 build a54952e9 — read only, except one liveness start row
     and one script property (SCEMS_LIVENESS_STARTED_BUILD) per build`.
   - Because this is a new build, its first run writes one `SCHEDULED JOB LIVENESS STARTED` row to `18 SYSTEM LOG`
     and sets `SCEMS_LIVENESS_STARTED_BUILD` to `build a54952e9`. That is expected. The row's detail reads
     `build a54952e9 | first run of this Code.gs since another build started 2026-12-05 02:53 (…)`, the bracket
     naming whatever ran first: `the spreadsheet was opened`, `the health check`, or `a call to …` if a form or a
     trigger ran first.
   - The other lines should match this morning's check: the TEST-mode BLOCKER and the same WARN lines (the skills
     matrix differs from a rebuild, 3 unowned audit flags, the newest full backup is old, orphan Form Responses
     tabs). A line that was not there this morning: report it.
   - The box shows only the first 1,400 characters. If it stops part way through a line, Run ▶ `healthCheckV20_2` in
     the Apps Script editor and read the whole report in the Execution log.
   - Expected, as today: `*** DELIVERY MODE : TEST ***` and a `BLOCKER Delivery is in TEST MODE` line with
     `run: goLive()`. **Do not run `goLive`.**
   - New in v20.8.1: if any skills form response never reached the ledger, the check now names each one by form and
     response ID and points to the report that lists the replay call. By count, none is expected: in the 2026-12-05
     export the skills forms' latest response tabs hold 16, 11, 3 and 0 responses (combined, EMT, Advanced EMT,
     Paramedic) and the ledger holds 16, 11, 3 and 0 for those forms. The export has no response IDs, so this is a
     count match, not a proof. Report such a line; do not replay it without approval.
   - Also new: a WARN line starting `Skills form responses NOT CHECKED` means the tracker could not open a skills form
     (or its ledger tab) to make that check. It is not expected, because the forms open normally. Report it; change
     nothing.
3. **Skills matrix preview (required).** Run ▶ `previewSkillMatrixRebuildV20_8`. It only reads. It shows no box; read
   its report in the **Execution log** at the bottom of the editor.
   - Expected, as this morning: `196` rows now and `253` after a rebuild (add 57, change 92, leave 104, remove 0);
     readiness changes none; `HOLDS AND SIGN-OFFS : ALL KEPT` (18 of 18 holds, 31 of 31 sign-offs). This release does
     not change how the matrix is counted.
   - If someone has submitted a skills form since this morning, the matrix has already been rebuilt and the row counts
     will differ. The line that matters is still the holds line.
   - That line must begin exactly `2. HOLDS AND SIGN-OFFS : ALL KEPT.` If it says `NOT ALL KEPT` or
     `KEPT ON SINGLE ROWS`, roll back the tracker (below) and report the output.
4. **Next morning (the person supporting the release checks it from a read-only export; nothing for you to do unless
   asked).** In `18 SYSTEM LOG`, the 7:34 AM run should read `SCHEDULED JOB COMPLETED` with
   `dailyChecks | by its trigger | build a54952e9`. The roll-back signs are the same as RELEASE.md step 6, plus one
   more: no such row, or "Exceeded maximum execution time" for `dailyChecks` in the Executions list. The new
   skills-form check opens all nine stored forms on each daily run and each health check, and its run time has not
   been measured live (DEFECTS.md RF9-15; the forms hold under 50 responses each, so it is expected to be short).

**Tracker rollback (about a minute).** Open the ROLLBACK Doc from "Before you start", copy everything, paste it over
`Code.gs`, Save. The triggers carry on by name. Going back from v20.8.1 to v20.8.0 needs no other step. Afterwards the
health check's first line reads `v20.8.0 build 615507e8`. Records written by v20.8.1 while it ran stay; they are
ordinary records.

**Pasting v20.8.1 again after a rollback.** If v20.8.1 had already completed a scheduled job before the rollback (for
example a 7:34 AM run), nothing extra is needed. If it had completed none, run ▶ `restartLivenessAfterRollbackV20_8`
once from the editor right after the paste, as RELEASE.md describes; without it, HOME would show a false "scheduled
job not completing" warning until each job next completes (the daily job the next morning; the weekly jobs as late as
the next Monday).

**Either piece can go first, and either can be rolled back alone.** The integration check ran every combination of old
and new on the shared tabs; none is worse than what is live today. Only the pair of both new pieces closes all the
write races on tabs `17`, `21` and `92`, so paste both on the same day.

## What changes for people

- **Training Division, tracker TRAINEES tab:**
  - The **Release** tick now asks one Yes/No question naming the ticked trainee and closes only that trainee. If you
    answer No, or the close cannot be done, the box is unticked and nothing is logged as released. If a close stops
    part way, the tracker says exactly what was done.
  - The **Concerns** column and the trainee file built by the Open file and Release ticks now include the trainee's
    urgent concerns. Before, they missed them.
- **Anyone recording a skill decision in the tracker:** the reason must have at least 8 letters or digits in your own
  words, the same rule the portal already uses. The "[THRESHOLD OVERRIDE]" marker alone, or one letter, is refused
  before anything is saved. This also applies to "Revoke sign-off" (owner question P74). The tracker's own tags
  ("[direct entry]" and "[migrated v20.1]") are not counted as your words. Existing records are not changed.
- **Skills forms:** a skills submission that meets a busy tracker is no longer silently skipped. It is logged, the
  Training Division gets an ACTION REQUIRED notice (to the TEST inbox while delivery is TEST), and the health check
  reports it until it is replayed (the exception report, `ingestionExceptionReportV20_1`, names it with the call that
  replays it). If the tracker cannot open a skills form to make that check, the health check, the
  exception report and the daily run say so (one `SKILLS LEDGER CHECK NOT MADE` warning row on `18 SYSTEM LOG` per daily
  run, no email) instead of reporting "none missing".
- **Handover-card requests:** if the tracker is busy, the card is not sent until the response is replayed. The FTO
  gets a "request received" notice and the Training Division gets ACTION REQUIRED (both to the TEST inbox while
  delivery is TEST; owner question P75). Before, the
  card was always sent, but its ledger row could be lost.
- **Portal, all roles:** if a tab the portal reads has been renamed or removed, screens now say "Not known" or "Not
  read" and name the tab, instead of showing zeros or "Ready to clear for the truck".
- **Portal reasons** (advance, release, close, settle, clear a response, acknowledgement, coaching) can no longer be
  made of invisible characters. The minimum length is unchanged.
- **Portal rename tool (owner only):** a rename now also updates the person's entry in `90 PERSON REGISTRY`, so their
  skill evidence keeps counting. It refuses a rename it cannot do safely instead of guessing (owner question P78).
  Open `12 DECISION QUEUE` items keep the old name (owner question P80).
- **Printed Division report:** a category whose tab cannot be read is listed as "Not in this report" instead of being
  left out silently.
- **No change to:** forms, form IDs, links, QR codes, response destinations, delivery mode (TEST), triggers, script
  properties, approval keys, access, historical records or tabs.

The three things people were asked to avoid after the first release (the TRAINEES Release tick, the TRAINEES Concerns
column and the portal rename tool for trainees) are safe to use again once both pieces are pasted.

## Owner questions raised by this round

None of these blocks the release. Each is in [OWNER-QUESTIONS.md](OWNER-QUESTIONS.md) (P74 to P82); until the owner
answers, the build does the cautious thing described there.

## Release record

Times are UTC on 2026-12-05. Checked from the owner's screenshots and a read-only export.

| Time | Step | Seen |
| --- | --- | --- |
| 16:17 | Tracker `Code.gs` pasted; spreadsheet reopened | Editor header `Build a54952e9`; `18 SYSTEM LOG` row `SCHEDULED JOB LIVENESS STARTED`, `build a54952e9 \| first run of this Code.gs since another build started 2026-12-05 02:53 (the spreadsheet was opened)`, written in the empty row after the last entry |
| 16:18 | Health check (SCEMS → What needs attention?) | One `93 ACCESS LOG` row (`healthCheckV20_2`) |
| about 16:25 | Health check again, screenshot seen | First line `SCEMS HEALTH CHECK — v20.8.1 build a54952e9 — read only, …`; `*** DELIVERY MODE : TEST ***`; the same BLOCKER (TEST MODE, `run: goLive()`) and WARN lines as this morning (05 SKILLS PROGRESS differs from a rebuild with holds 18 of 18 and sign-offs 31 of 31 kept, 3 unowned audit flags, newest full backup 110 days old, 10 orphan Form Responses tabs). No skills-ledger line: the check adds those before the audit-flag line, and none is there. The box stops at 1,400 characters, inside the orphan-tabs line; what follows comes from the estate check, whose code is unchanged from v20.8.0, and INFO lines |
| 16:20 | `previewSkillMatrixRebuildV20_8` | 196 rows now, 253 after a rebuild (add 57, change 92, leave 104, remove 0); readiness changes none; `2. HOLDS AND SIGN-OFFS : ALL KEPT.` 18 of 18 holds, 31 of 31 sign-offs; `NOTHING WAS CHANGED.` One `93 ACCESS LOG` row |
| 16:20 | Read-only export compared with the 13:13 export | 59 tabs, same names and order; the only changes are the one `18` row and the two `93` rows above |
| by 18:14 | Portal pasted and deployed as a new version (owner) | The live web-app link shows the footer `portal-2.12.1 build 193ea250` and the Division desk loads (4 in training). The link is the same `…lM4FeSNxg/exec` address that the portal's own "Portal link for the crew" card showed at 07:49 UTC, so the link and QR codes are unchanged. The `portalPasteCheck` output was not seen; the live footer shows the same build |
| 18:14 | Inbox tab count | No number on the Inbox tab in the screenshot (2 at 07:49). Expected straight after loading: the portal fills the Inbox count in the background after the page opens (`ensureDivisionInbox_`), and the tab shows no number until then |

## Approval request

To go ahead, the owner tells the person supporting this release, in the owner's own words, that the owner approves:
1. **Portal:** paste `portal/SCEMS_PORTAL_ONE_FILE.gs` from commit `d7214da` (build `193ea250`) into "SCEMS Portal",
   and deploy it as a new version of the existing web-app deployment (same link).
2. **Tracker:** paste `Code.gs` from commit `d7214da` (build `a54952e9`) into the tracker spreadsheet's Apps Script
   project.

**Resources affected:** those two Apps Script projects only. No spreadsheet, form, trigger, script property (other than
the tracker's own `SCEMS_LIVENESS_STARTED_BUILD`) or deployment link is created, deleted or re-pointed. The tracker's
first run writes one `18 SYSTEM LOG` row; each editor-only action adds one `93 ACCESS LOG` row. Rollback: the two
procedures above. The owner does the paste; the repair environment cannot reach Apps Script.
