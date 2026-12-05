# Fix release and rollback: tracker v20.8.1 and portal 2.12.1

Status: **PREPARED, NOT RELEASED.** It needs the owner's explicit approval (see "Approval request" at the end).
Nothing in the live tracker or portal changes until the owner pastes it.

**What it is.** The fixes for the defects that the independent re-verification of 2026-12-05 found in the released
build (DEFECTS.md section 3.9, P3C-T1 to P3C-T9 and P3C-P1 to P3C-P6), plus the two gaps that the integration check
then found in the tracker fixes (fix round 9b: RF9-A and RF9-B, and the review findings RV9B-1 to RV9B-6). It changes
code only. It adds no tab, column,
form, trigger, property, approval rule or access rule, and it changes no historical record.

Source for both files: branch `claude/scems-tracker-restore-zi7ouh`, code at commit `d7214da` (later commits on the
branch change documents only).

| Piece | What you paste | Where | Check after paste |
| --- | --- | --- | --- |
| Portal ("SCEMS Portal" project) | `portal/SCEMS_PORTAL_ONE_FILE.gs` | that project's `Code.gs` | run `portalPasteCheck`: `The paste is complete. portal-2.12.1, build 193ea250, page is 218513 characters.` |
| Tracker (the Apps Script project bound to the tracker spreadsheet) | `Code.gs` (repository root) | Extensions → Apps Script → `Code.gs` | health check first line: `SCEMS HEALTH CHECK — v20.8.1 build a54952e9 — read only, …` |

The build code (8 characters) is computed from the source files. If it matches, what you pasted is exactly what was
tested. If the line says `build (none: ...)`, the paste was cut short: paste again.

**What is live now.** Portal `portal-2.12.0 build b7fd621a` and tracker `v20.8.0 build 615507e8`, released the morning
of 2026-12-05 ([RELEASE.md](RELEASE.md)). The first scheduled tracker run on that build passed (RELEASE.md step 6).

**How it was tested.** On the repair branch only, at commit `d7214da`: 99 test files, 10,776 assertions passed, 0
failed; the staging walkthrough on desktop, tablet and phone sizes, re-run on this commit in progress (the round 9 merge, with the same portal, gave 1,271 checks, 0 failed, 0 console errors); each fix reproduced before
and after by an independent reviewer and then re-verified by a separate verifier; an integration check of the two
pieces together, including one updated without the other (on the round 9 builds; round 9b changed the tracker only,
and its verifier compared the new tracker with the round 9 tracker on synthetic and production-shaped data). Not tested (BLOCKED): sign-ins other than the owner's, real
form submissions, real phones.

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

## Portal 2.12.1 (do this first)

The same "do not run" list as RELEASE.md applies: do not run `setUpStaging`, `pointAtStaging`,
`pointAtProductionReadOnly`, `goReadOnly`, anything `START` suggests, any `run…ForReal`, or anything starting with
`apply`, `undo`, `retire` or `add`, nor `setPortalShortAddress` or `clearFormCache`.

1. **Paste.** "SCEMS Portal" → `Code.gs` → select all → paste the whole of `portal/SCEMS_PORTAL_ONE_FILE.gs` → Save.
   - No red error marker should appear.
   - Run ▶ `portalPasteCheck`. It should read exactly:
     `The paste is complete. portal-2.12.1, build 193ea250, page is 218513 characters.`
2. **Permissions.** No new permission screen is expected: 2.12.1 uses the same Google services as 2.12.0, and the
   project lists no special permissions. You do not need to run `authorizePortalNow` or `warmFormCache` again. If
   Google does ask for a new permission at any point, stop and report what it asks for.
3. **Deploy.** Deploy → **Manage deployments** → select the active web app → pencil (Edit) → Version: **New version**
   → Deploy.
   - Do **not** use "New deployment". It would create a different link and break the QR codes.
   - Leave "Execute as" and "Who has access" as they are.
4. **Open pages must reload.** A tab opened before step 3 runs the old page. A save from it is refused with "Reload
   the page and try again. Nothing was written." Reloading fixes it.
5. **Smoke test (1 minute).** Open the usual portal link as yourself. The footer reads `portal-2.12.1 build 193ea250`
   and the Division desk lists trainees.

**Portal rollback (under a minute).** Deploy → Manage deployments → Edit → Version: the number you wrote down → Deploy.
Same link.

## Tracker v20.8.1

The same "do not run" list as RELEASE.md applies: `START_HERE`, `ELITE_ESTATE`, `installTriggers`,
`repairAllTriggersNow`, `goLive`, `goLiveV19`, anything starting with `apply`, `repair` or `freshStart`, and any
migration or backfill. Delivery mode stays TEST.

1. **Paste.** Tracker spreadsheet → Extensions → Apps Script → `Code.gs` → select all → paste the whole of `Code.gs`
   → Save. Reload the spreadsheet; the **SCEMS** menu should appear as before.
2. **Health check.** SCEMS menu → **What needs attention?**
   - The first line should read `SCEMS HEALTH CHECK — v20.8.1 build a54952e9 — read only, except one liveness start row
     and one script property (SCEMS_LIVENESS_STARTED_BUILD) per build`.
   - Because this is a new build, its first run writes one `SCHEDULED JOB LIVENESS STARTED` row to `18 SYSTEM LOG`
     and sets `SCEMS_LIVENESS_STARTED_BUILD` to `build a54952e9`. That is expected. The row's detail reads
     `build a54952e9 | first run of this Code.gs since another build started 2026-12-05 02:53 (…)`, the bracket
     naming whatever ran first (opening the sheet, or this health check).
   - The other lines should match this morning's check: the TEST-mode BLOCKER and the same WARN lines (the skills
     matrix differs from a rebuild, 3 unowned audit flags, the newest full backup is old, orphan Form Responses
     tabs). A line that was not there this morning: report it.
   - Expected, as today: `*** DELIVERY MODE : TEST ***` and a `BLOCKER Delivery is in TEST MODE` line with
     `run: goLive()`. **Do not run `goLive`.**
   - New in v20.8.1: if any skills form response never reached the ledger, the check now names it, with the call that
     replays it. Report such a line; do not replay it without approval.
   - Also new: a WARN line starting `Skills form responses NOT CHECKED` means the tracker could not open a skills form
     (or its ledger tab) to make that check. It is not expected, because the forms open normally. Report it; change
     nothing.
3. **Skills matrix preview (required).** Run ▶ `previewSkillMatrixRebuildV20_8`. It only reads.
   - Expected, as this morning: `196` rows now and `253` after a rebuild (add 57, change 92, leave 104, remove 0);
     readiness changes none; `HOLDS AND SIGN-OFFS : ALL KEPT` (18 of 18 holds, 31 of 31 sign-offs). This release does
     not change how the matrix is counted.
   - If someone has submitted a skills form since this morning, the matrix has already been rebuilt and the row counts
     will differ. The line that matters is still `ALL KEPT`.
   - If it does not read `ALL KEPT`, roll back the tracker (below) and report the output.
4. **Next morning (checked automatically from a read-only export).** In `18 SYSTEM LOG`, the 7:34 AM run should read
   `SCHEDULED JOB COMPLETED` with `dailyChecks | by its trigger | build a54952e9`. The roll-back signs are the same as
   RELEASE.md step 6.

**Tracker rollback (about a minute).** Open the ROLLBACK Doc from "Before you start", copy everything, paste it over
`Code.gs`, Save. The triggers carry on by name. Going back from v20.8.1 to v20.8.0 needs no other step. Records
written by v20.8.1 while it ran stay; they are ordinary records.

**Pasting v20.8.1 again after a rollback.** If v20.8.1 had already completed a scheduled job before the rollback (for
example a 7:34 AM run), nothing extra is needed: it writes its own new start row. If it had completed none, run ▶
`restartLivenessAfterRollbackV20_8` once from the editor right after the paste, as RELEASE.md describes; without it,
HOME would show a false "scheduled job not completing" warning until the next morning's run.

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
  names it until it is replayed. If the tracker cannot open a skills form to make that check, the health check, the
  exception report and the daily run say so (one `SKILLS LEDGER CHECK NOT MADE` warning row on `18 SYSTEM LOG` per daily
  run, no email) instead of reporting "none missing".
- **Handover-card requests:** if the tracker is busy, the card is not sent until the response is replayed. The FTO
  gets a "request received" notice and the Training Division gets ACTION REQUIRED (owner question P75). Before, the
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
