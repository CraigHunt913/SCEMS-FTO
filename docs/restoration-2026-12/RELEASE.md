# Production release and rollback: tracker v20.8.0 and portal 2.12.0

Status: **RELEASED on 2026-12-05 by the owner**, with the owner's explicit approval, from commit `6ca45b9`. Portal:
pasted 07:41 UTC, deployed as a new version of the existing deployment at about 07:48 UTC (same link), footer seen at
07:50 UTC. Tracker: pasted at about 07:53 UTC, health check `v20.8.0 build 615507e8` at 07:58 UTC, matrix preview ALL
KEPT at 08:00 UTC; the tracker project has no web-app deployment. Step 6 passed: the first
scheduled run, at 07:34 Eastern (12:34 UTC) on 2026-12-05, reads `dailyChecks | by its trigger | build 615507e8`,
with no refused call (read-only export checked at 12:50 UTC). The Monday jobs are checked after 2026-12-07 and
`monthlySnapshot` after 2027-01-01. The steps below are kept as the record of what was done and as the rollback reference.
The independent re-verification after the release found defects that a fix release will address
(DEFECTS.md section 3.9); that fix release needs its own approval.

## Before you start: owner decisions

- **The tracker spreadsheet must not be in the Drive trash.** A read-only check on 2026-12-04 found it in the trash
  again (after its 7:34 AM Eastern daily run that day). Restore it first (drive.google.com → Trash → right-click
  "SCEMS Field Training Tracker Master*****" → Restore). The old copy, with underscores in its name, is a
  different file.
- **One owner item blocks the paste.** The owner must have seen the value of the portal property
  `PORTAL_OTHER_SPREADSHEET_IDS` (owner question P68). Portal step 2 stops there. The owner's approval of this
  release is also required.
- **The delivery mode stays TEST.** It is not part of this release and does not block it.
- **Do soon, independent of the release.** These owner actions are urgent, but the release does not wait for them:
  the twin workbook (actions 4 and 26), the monthly backups in the Drive trash (action 16, time-critical) and the
  public repository (action 19). See [OWNER-QUESTIONS.md](OWNER-QUESTIONS.md).

**When a step says "stop and report".** Stop, and do not continue. Give the line, list or row the step names to
whoever is supporting this release. Never post it in a public issue or a public chat. Script property values stay
in the private ROLLBACK Doc (step 0) and are never reported.

Source for both files: branch `claude/scems-tracker-restore-zi7ouh`, commit `6ca45b9`.

| Piece | What you paste | Where | Check after paste |
| --- | --- | --- | --- |
| Portal ("Field Training", the standalone Apps Script project "SCEMS Portal") | `portal/SCEMS_PORTAL_ONE_FILE.gs` | that project's `Code.gs` | run `portalPasteCheck`. It should say `The paste is complete. portal-2.12.0, build b7fd621a` |
| Tracker (the Apps Script project bound to the tracker spreadsheet) | `Code.gs` (repository root) | Extensions → Apps Script → `Code.gs` | health check first line: `v20.8.0 build 615507e8` |

The build code (8 characters) is computed from the source files. If it matches the code above, what you pasted is
exactly what was tested. If the line says `build (none: ...)`, the paste was cut short: paste again.

**What is live today.** This comes from the workbook, not from Apps Script. The portal wrote audit rows stamped
`portal-2.11.0`, and the tracker's system log is stamped `v20.7.1`. The repair environment could not read the live
Apps Script source (BLOCKED). That is why step 0 saves it before anything is pasted.

## Before you start (about 10 minutes)

0. **Save what is live now. This is the real rollback.**
   - **Tracker files:** open the tracker spreadsheet → Extensions → Apps Script and look at the file list on the left.
     - Expected: `Code.gs`, `appsscript.json`, and possibly an HTML file named `portal` (the tracker's own page).
     - This release does not touch any HTML file. Leave it alone.
     - If there is any other `.gs` file, stop and report the list of file names. Pasting would then create duplicate
       functions.
   - **Tracker code:** open `Code.gs`, select all, copy, and paste it into a new Google Doc named
     `ROLLBACK tracker Code.gs v20.7.1 (date)`.
   - **Portal:** open the "SCEMS Portal" Apps Script project.
     - Check the file list the same way.
     - Copy `Code.gs` into a Doc named `ROLLBACK portal Code.gs (date)`.
     - Then Deploy → Manage deployments. Write down the **version number** shown on the active web-app deployment.
       This is the one-click rollback.
     - Check that the active web-app deployment's URL is the portal link people use (the one behind the QR codes).
       If it is not, stop and report: the portal is then served by another project.
     - **What the editor holds is not what the portal serves.** A read-only Drive export on 2026-12-04 found that
       the "SCEMS Portal" editor holds a copy of the *tracker* code (v20.7.1: one `Code.gs` and `appsscript.json`),
       not portal code. The portal's audit rows show portal-2.11.0 in use until 2026-09-11, so the live portal is
       the saved deployment version, and the tracker code was pasted into the editor after that. The version number
       you write down is therefore the portal's only real rollback; the Doc copy only restores what the editor held.
     - **Portal script properties:** Project Settings (the gear icon) → Script properties. Copy every property whose
       name starts with `PORTAL_`, name and value, into the same ROLLBACK Doc. Keep that Doc private: never put these
       values in the repository, an issue or a chat. A deployment version does not include script properties, so this
       copy is the only way to put them back.
   - **Tracker web app:** in the tracker's Apps Script project, Deploy → Manage deployments. If there is a web-app
     deployment, write its version number in the tracker ROLLBACK Doc.
1. **Time zone check (look, do not change).** In each project open Project Settings (the gear icon).
   - "Time zone" must be **(GMT-05:00) Eastern Time - New York**.
   - Dates, the 72-hour clock and the Phase-4 window are worked out in that zone.
   - If either project shows another zone, stop and report it. Do not change it.

   **Tracker triggers check (look, do not change).** In the tracker's Apps Script project open Triggers (the clock
   icon) and read the "Function" column.
   - Expected names: `dailyChecks`, `systemHeartbeat`, `weeklyRollup`, `traineeStatusCards`, `supervisorDigest`,
     `monthlySnapshot`, `onSheetEdit`, `onHubFormSubmit`, `onHandoverSubmitV19`, `onSkillsGridSubmitV20`. Every one of
     these still exists, under the same name, in v20.8.0.
   - v20.8.0 makes 16 helper functions private, so they can no longer be run directly from the editor or a link. These
     are their old names: `mirror`, `queueAdd`, `sendMail`, `sendHtmlMail`, `decisionAlerts`, `urgentAlerts`,
     `evalAlerts`, `reflectAlerts`, `remindOverdue`, `ftoList`, `syncLevelFormChoicesV20_1`,
     `refreshTraineeSkillsViewV19`, `ackFlagStyleV20_1`, `traineeList`, `getList`, `engineRows`.
   - No version of the code in the repository ever installed a trigger on any of those 16. Someone could still have
     added one by hand.
   - If any trigger names one of the 16, stop and report the list of trigger function names. After the paste, such a
     trigger would fail on every run.
   - Any name not in either list: stop and report the list.
2. **Name a version of the spreadsheet.** In the tracker spreadsheet: File → Version history → Name current version →
   `before v20.8.0`.
   - This release does not change the sheet structure. The named version is a restore point anyway.
3. **Medical Director on record (look, do not change).** In the tracker spreadsheet, tab `90 PERSON REGISTRY`, find
   the Medical Director's row.
   - It should read ACTIVE `Y` and ROLE `Medical Director`.
   - v20.8 counts a Medical Director release key only when the person who filed it is the Medical Director on record.
   - If the row is missing or reads differently, stop and report it. Adding or changing a registry row is your
     decision, and it is not part of this release.
4. **Pick a quiet time.**
   - Pasting takes about a minute per project.
   - A form submitted during the paste runs on whichever code is saved at that moment. Nothing is lost either way.

## Portal 2.12.0 (do this first: it is the Medical Director's review screen)

**Do not run** any of these in the portal project:
- `setUpStaging`, `pointAtStaging`, `pointAtProductionReadOnly`, `goReadOnly`, or anything `START` suggests
- any function whose name starts with `run` and ends with `ForReal` (for example `runBackfillForReal`), or starts
  with `apply`, `undo`, `retire` or `add`
- `setPortalShortAddress` and `clearFormCache`.

Why:
- Some of these point the live portal at a sandbox, make it read only, or overwrite who has access
  (`PORTAL_DIVISION_EMAILS`, `PORTAL_SUPERVISORS`). Others change records or settings.
- Script properties are not part of a deployment version, so the portal rollback below would not undo them.

If `authorizePortalNow` or `warmFormCache` reports a Spreadsheet or Forms error, stop and report the line. Do not
follow the tool's own advice, even when it names one of the functions above. Leave the deployment's access settings
(who it runs as, and who has access) unchanged, even if a message states different ones.

1. **Paste.** Open the "SCEMS Portal" project → `Code.gs` → select all → paste the whole of
   `portal/SCEMS_PORTAL_ONE_FILE.gs` from the commit above → Save (the disk icon).
   - No red error marker should appear.
   - Run ▶ `portalPasteCheck`. It should read `portal-2.12.0, build b7fd621a`.
2. **Script properties.** Project Settings (gear) → Script properties. Check them; do not guess:
   - `PORTAL_MODE` reads `LIVE`. The portal audit shows it was set to LIVE on 2026-08-29.
     **In 2.12.0 an empty PORTAL_MODE means read-only.** If it is empty, the portal would stop accepting changes.
     Setting it is a property change: list it in the approval request (item 3) before you set it.
   - `PORTAL_MEDICAL_EMAILS` contains the address the Medical Director signs in with. Without it, the Medical Director sees the
     "not recognised" screen instead of the Medical Director screen. If it is missing, adding the address is a
     property change: list it in the approval request (item 3).
   - `PORTAL_OTHER_SPREADSHEET_IDS`: note whether it is set. This is the one owner item the release waits for (P68).
     If it lists the old copy of the tracker (its address contains `1q7On`), **stop before you deploy and report that
     it does**. The value itself stays in the ROLLBACK Doc. Do not change it yourself.
     - Why: that copy stopped receiving form data on 2026-08-13 but still runs its own jobs. The version live now,
       with it listed, counts 3 trainees who are archived on the live tracker as current trainees, read from the old
       copy (counts from the 2026-12-02 exports). Portal 2.12.0 leaves the old copy's trainee list out, with a
       warning on the screen, because its columns do not line up, but still reads that copy's skills tabs. Whether to
       keep it listed is your decision (owner question P68). Changing it is a separate approval.
   - Check `PORTAL_TARGET_SPREADSHEET_ID`, `PORTAL_DIVISION_EMAILS`, `PORTAL_SUPERVISORS`, `PORTAL_PUBLIC_URL` and
     `PORTAL_FORM_LINKS` for anything unexpected.
     - Before this release, any visitor could call the editor tools that change these (defect B-01).
     - Report a value nobody remembers setting (give the property's name; the value stays in the ROLLBACK Doc). Do
       not change or delete it unless the owner approves that change separately.
3. **Authorise.** Run ▶ `authorizePortalNow` once and accept the permission screens. Drive is used to notice a
   trashed tracker.
   - If it reports a Spreadsheet or Forms error, stop and report the line. Do not run what it suggests (see "Do not
     run" above).
   - Leave the deployment's access settings unchanged, even if its message states different ones.
4. **Read the forms.** Run ▶ `warmFormCache` once.
   - It reads the nine forms and changes none of them. It lists each form with its address and the fields it can
     fill in ahead.
   - It saves each form's address and fields in the portal's script properties (`PORTAL_FORM_URL_…` and
     `PORTAL_FORM_FIELDS_…`), so that pages load faster.
   - Training Decision Record should list a prefill for FILED BY, so the Medical Director's decision link arrives
     with their name filled in.
   - If any form says `could not read`, or it reports a Spreadsheet or Forms error, stop and report that line. Do
     not follow its advice.
5. **Deploy.** Deploy → **Manage deployments** → select the active web app → pencil (Edit) → Version: **New version**
   → Deploy.
   - Do **not** use "New deployment". It would create a different URL and break the QR codes.
6. **Open pages must reload.** The page and the server are in the same file, so they always ship together.
   - A browser tab opened before step 5 is still running the old page.
   - If someone approves or returns a skill from such a tab, the new server refuses with
     "Reload the page and try again. Nothing was written."
   - Reloading fixes it.
7. **Smoke test (2 minutes).** Open the usual portal link.
   - As yourself (Training Division): the desk lists trainees, and there is no "tracker is in the trash" message.
   - Ask the Medical Director to open it. The header reads "Clinical review", and "Decisions waiting for you" lists any open
     Medical Director items with due time, evidence and a "Record your decision" button.
   - A trainee or FTO account: their own screen opens.

**What approvals look like after this deploy.**
- Production's `05 SKILLS PROGRESS` has **0 rows** marked READY FOR VALIDATION.
- Under the documented rule (R8), the portal opens the sign-off gate only on READY FOR VALIDATION, or on a typed
  override reason.
  - 2.11.0 also opened it on counts. 2.12.0 does not.
  - Until the matrix marks skills ready, every skill approval in the portal asks for an override reason of at least
    8 letters or digits.
  - The reason is stored with `[THRESHOLD OVERRIDE]` in front of it.
- This is intended. It is also the most visible change for leads. The optional, governed way to mark skills ready is
  in "Optional steps" below.

**Portal rollback (under a minute).**
- Deploy → Manage deployments → Edit → Version: the number you wrote down in step 0 → Deploy. Same URL.
- If you also want the old code back in the editor, paste it from the ROLLBACK Doc.

## Tracker v20.8.0

1. **Paste.** Tracker spreadsheet → Extensions → Apps Script → `Code.gs` → select all → paste the whole of `Code.gs`
   from the commit above → Save. Reload the spreadsheet; the **SCEMS** menu should appear as before.
2. **Do not run** any of these:
   - `START_HERE`, `ELITE_ESTATE`, `installTriggers`, `repairAllTriggersNow`, `goLive`, `goLiveV19`
   - any function whose name starts with `apply`, `repair` or `freshStart`
   - any migration or backfill function.

   Why:
   - The triggers keep their names, and nothing needs reinstalling.
   - Delivery mode stays TEST. Changing it is a separate decision of yours.
   - The older `portal/PASTE.md` advice to run `goLive` and `installTriggers` "for Monday emails" does not apply to
     this release.
3. **Health check.** SCEMS menu → **What needs attention?** (that item is the health check; or run `healthCheckV20_2`). It only reports. The one
   exception: if this is the first time the new code runs, it writes the one liveness start row described in step 6,
   and saves one script property, `SCEMS_LIVENESS_STARTED_BUILD`.
   - The first line should read `SCEMS HEALTH CHECK — v20.8.0 build 615507e8 — read only, except one liveness
     start row and one script property (SCEMS_LIVENESS_STARTED_BUILD) per build`.
   - The delivery-mode line reads `*** DELIVERY MODE : TEST ***`. That has been the setting since 2026-08-13; this
     release did not change it.
   - Every editor-only action, this health check and the matrix preview included, also adds one `EDITOR-ONLY ACTION`
     row to `93 ACCESS LOG` naming the account that ran it.
   - **Expected, and not something to act on:** a `BLOCKER  Delivery is in TEST MODE` line followed by
     `run: goLive()`, with `1 blocker(s) first`. **Do not run `goLive`.** It switches every alert to real staff.
     Going live is a separate leadership decision and is not part of this release.
   - Likewise, if a weekly heartbeat email later says `run installTriggers()`, do not run it. Report that line
     instead. `installTriggers` deletes and recreates every trigger.
4. **Tracker web app, if there is one.** Look under Deploy → Manage deployments. If the tracker is also deployed as a
   web app: Edit → Version: New version → Deploy, so its page runs the new code. Same URL.
5. **Skills matrix preview, straight after the paste (required).** Run ▶ `previewSkillMatrixRebuildV20_8`. It only
   reads and reports counts (apart from the one liveness start row and property of step 3, if it is the first run).
   - Why: the tracker already rebuilds `05 SKILLS PROGRESS` and re-sorts `20 SKILL VALIDATION QUEUE` on every accepted
     skills submission, every RECORD tick and every new trainee name. v20.8 keeps that, with its own counting rules, so
     the first such event after the paste rebuilds the matrix the v20.8 way. The preview shows exactly what that will
     do.
   - Expected, from the 2026-12-02 export: 196 rows before and 253 after (57 added, 92 changed, 0 removed); holds 18 of
     18 and sign-offs 31 of 31 kept; the result line reads `ALL KEPT`.
   - If it does not read `ALL KEPT`, roll back the tracker (below) before anyone submits a skills form, and report the
     output.
6. **Next morning, after about 9 AM (required check).** Open the tracker workbook, go to the `18 SYSTEM LOG` tab and
   look at the rows written since the paste. Only look; change nothing.
   - **Why:** v20.8 runs a scheduled job only when the call really came from that job's own trigger. This was tested
     only against stand-ins for Google's services, so this check is the live proof.
   - **Good (keep the release):** a row whose event reads `SCHEDULED JOB COMPLETED` and whose detail starts
     `dailyChecks | by its trigger | build 615507e8`, timed shortly after 7 AM.
   - **Roll back the tracker (below) the same day if instead you see either of these** for `dailyChecks` around 7 AM:
     - a `CLOCK JOB CALL REFUSED` row whose detail says `matches no trigger of this project`, `is the trigger of`, or
       `could not be checked` (the real trigger was refused, so the job did not run); or
     - a `SCHEDULED JOB COMPLETED` row that says `run by hand, not by its trigger` (the job ran, but v20.8 did not
       recognise its own trigger; from the next day HOME would show a false BLOCKER).
     Report the row's time and detail. Do not "repair triggers"; that does not fix it.
   - **Not a reason to roll back:** a `CLOCK JOB CALL REFUSED` row whose detail says `no triggerUid`. That is a call
     from outside (for example a web page), refused as designed, and the job's own run is unaffected. Report its time.
   - Also expected, once (rarely twice; the earliest counts): an `INFO` row `SCHEDULED JOB LIVENESS STARTED` with `build 615507e8`, written the
     first time the new code ran (often when you opened the sheet or ran the health check in step 3).
   - The other scheduled jobs run less often (the heartbeat and the weekly jobs on Mondays, the snapshot on the 1st),
     so they will not have a row by the next morning. That is normal. Check `18 SYSTEM LOG` again after the first
     Monday (heartbeat and weekly jobs, `by its trigger`) and after the 1st of the month (`monthlySnapshot`), with the
     same good and bad rows as above.
   - If HOME or the health check later shows `BLOCKER : SCHEDULED JOB NOT COMPLETING`, report the line. Do not change
     the triggers.

**Tracker rollback (about a minute).**
- Open the ROLLBACK tracker Doc, copy everything, paste it over `Code.gs`, and Save.
- The triggers carry on by name.
- If you redeployed a tracker web app in step 4, also set it back to the version you wrote down in step 0.
- A matrix rebuilt by v20.8 stays as it is after a rollback; the old code rebuilds it its own way at the next skills
  submission.
- Records written by v20.8 while it ran (log rows, ledger rows, decisions, queue items) are ordinary records and stay.

**Pasting this same v20.8 code again after a rollback.** Right after the paste, run ▶ `restartLivenessAfterRollbackV20_8`
once from the Apps Script editor (choose it in the function list, then Run).
- It writes one `INFO` row, `SCHEDULED JOB LIVENESS STARTED … re-paste after rollback`, to `18 SYSTEM LOG`, sets
  the script property `SCEMS_LIVENESS_STARTED_BUILD`, rewrites the HOME status line (that line only) and adds one
  `EDITOR-ONLY ACTION` row to `93 ACCESS LOG`. It changes no trigger and sends nothing.
- If it answers `LIVENESS NOT RESTARTED`, `18 SYSTEM LOG` could not be written and nothing else changed. Make
  `18 SYSTEM LOG` writable and run it again.
- Without it, HOME and the health check would report the scheduled jobs as `NOT COMPLETING` until each one completes
  again (up to a month for the monthly snapshot), and that warning would be false.
- Run it only for that re-paste: it restarts the liveness count, so running it at any other time delays a real
  warning by up to one window.
- After a rollback to an earlier v20.8 build from one that completed no job, the re-pasted build's refused runs show
  on HOME only after a spreadsheet open, a form submission, or its first job completed by its trigger; the
  next-morning check in step 6 opens the workbook, so it still catches them.
- Rolling back from a later v20.8 build to this one needs no step. Once that later build has completed a scheduled
  job (by its own trigger, or run by hand by the owner), this build writes its own new start row the first time it
  runs after the rollback. If it completed none (every run refused), this build's earlier liveness count simply goes
  on; see the next paragraph.
- Pair every paste, rollback and re-paste with step 4: if the tracker is also deployed as a web app, set that
  deployment to the same version. A web app left on another v20.8 version still runs that version for anyone who
  calls it. From this build on it can no longer restart the liveness count, and a visitor can no longer make it
  rewrite the HOME status line once the build now pasted has completed a job (by its trigger, or run by hand by the
  owner) (after a step 6 rollback from a build whose runs were all refused, with the web app left on that build: once
  the build rolled back to has completed a job by its trigger). Until then, a visitor's refused call can still
  rewrite HOME from the pinned version's count; the next open of the spreadsheet or the next `dailyChecks` rewrites
  it. The owner's own calls through the pinned web app (any editor-only action) can rewrite HOME at any time, and
  after the new build has completed a job that count is a fresh one, which can hide the new build's BLOCKER until
  HOME is next refreshed by an open of the spreadsheet, a form submission, or a job the new build completes by its
  trigger (its refused runs then leave HOME alone).

**After a same-day rollback in step 6 (every scheduled run was refused).** The health check shows `BLOCKER` for each
job whose run fell while the refused build was live. For `dailyChecks` that starts early in the afternoon of the
rollback day and lasts until its trigger runs it again the next morning; the Monday jobs can show it for up to a week,
and `monthlySnapshot`, if the 1st fell in between, for up to a month. HOME shows it from its next refresh (an open of
the spreadsheet, or the next `dailyChecks`) until its first refresh after that run. Those jobs really did not run, so
this is expected. Report the line; do not roll back again and do not change the triggers.

## Optional steps (each one is a separate decision; none is needed for the release)

- **Decision queue header (governed).** Run ▶ `previewDecisionQueueHeaderV20_8`. It only reads: it shows whether the
  `12 DECISION QUEUE` labels are one column out of line, and the header-only change that would line them up. The
  correction itself is a separate approval.
- **Verified email on the Training Decision Record form (policy question Q8).**
  - Today the Medical Director key is matched by the typed FILED BY name, because the form collects no email.
  - Turning on "Collect email addresses" makes the match verified.
  - It also adds a column to the form's response tab. Do not turn it on until it has been tried on a copy of the
    form.

## What changes for people (expected effect)

- **The Medical Director:**
  - sees the decisions routed to the Medical Director, with due time, the 72-hour status, the evaluation that raised
    each one, and a prefilled Training Decision Record link;
  - sees urgent concerns that are open (an urgent concern stays open until it has a resolution);
  - still records each decision only through the form;
  - no longer has Training Division tools in the tracker menu (advance, close, change delivery mode, run backup).
    Those were open to them by mistake.
- **Supervisors:** see trainees on their own shift. A trainee's shift is taken from `01 TRAINEE MASTER`, or else from
  the assigned FTO's shift on `22 FTO ROSTER`. Trainees with no known shift are counted on the supervisor screen and
  named only to the Training Division.
- **Paramedic release to independent practice** needs two distinct people, each filing an "Approved"/"Released"
  Advancement-review in Phase 4:
  - the Division Chief of Training, and
  - the Medical Director on record.

  Advanced EMT and EMT are released by the Training Division alone (owner decision 2026-12-02).
- **Clinical disagreement:** a "Clinical disagreement : Medical Director review" item closes only on a Medical
  Director filing.
- **Skill approvals in the portal:** these need READY FOR VALIDATION, or a typed override reason (see above).
  - A double tap or a repeat sends one record and shows "Already saved".
  - A screen that went stale is refused, and nothing is written.
- **Problems are reported, not hidden:**
  - The portal says plainly when the tracker is unreadable or in the trash, instead of showing zeros.
  - Editor-only tools in both projects refuse anyone who is not the owner working in the editor. The tracker writes
    every editor-only grant and refusal to `93 ACCESS LOG`. The portal refuses without writing a log row (P57).
- **Tracker HOME tiles change after the first daily run.** Until the paste, the tiles show what the old v20.7.1 job
  last wrote; its daily run on 2026-12-03 left them at 10, 13 and 0, and they can change each day until the paste.
  Counted on the 2026-12-02 export, the new job gives:

  | Tile | On 2026-12-03 (v20.7.1) | After the first v20.8 daily run |
  | --- | --- | --- |
  | Active trainees | 10 | 4 |
  | Needs action | 13 | 5 |
  | Open decisions | 0 | 1 |

  - The new figures match an independent recount of the same data.
  - Cleared and closed trainees no longer count.
  - The change is expected. It is not lost data.
- **The skills matrix is rebuilt with v20.8's rules at the first skills event after the paste** (see tracker step 5).
  - Matrix rows whose evidence meets the catalogue minimums then read READY FOR VALIDATION, and the portal stops
    asking for an override for them.
  - Only ACCEPTED evidence counts.
  - No hold and no sign-off is lost.
  - The validation queue is re-sorted, as it is today. A RECORDED row that sits below the 1,986 blank checkbox rows
    moves up.
  - The `SOURCE QUEUE ROW` on `21 SKILL SIGN-OFF LOG` is the queue row number at the moment of the decision. It is not
    a stable reference: 65 of its 68 numbers already point at other rows. The REQUEST ID is the stable link.
- **No change to:** the forms, form IDs, URLs, QR codes, destinations, delivery mode (TEST), historical records or
  tabs.

## Interruption

- None planned.
- Each paste takes about a minute.
- The portal switches over when step 5 is deployed. Open pages need a reload.

## Approval request

Read [Before you start: owner decisions](#before-you-start-owner-decisions) first. To go ahead, the owner sends
the person supporting this release (the repair lead, or whoever the owner names) a reply that says, in the owner's
own words, that the owner approves:
1. **Portal:** paste `portal/SCEMS_PORTAL_ONE_FILE.gs` from commit `6ca45b9` (build `b7fd621a`) into
   "SCEMS Portal", and deploy it as a new version of the existing web-app deployment (same URL).
2. **Tracker:** paste `Code.gs` from commit `6ca45b9` (build `615507e8`) into the tracker
   spreadsheet's Apps Script project. If the tracker is also deployed as a web app, deploy the same code as a new
   version of that existing deployment (tracker step 4; same URL).
3. **Portal properties, only if portal step 2 found them empty:** set `PORTAL_MODE` to `LIVE`, and add the Medical
   Director's sign-in address to `PORTAL_MEDICAL_EMAILS`. The reply names each property to be set. Leave this item
   out if both are already set.

**Resources affected:** those two Apps Script projects only.
- No spreadsheet, form, trigger or deployment URL is created, deleted or re-pointed.
- Script properties:
  - The tracker's first run of the new code creates one script property, `SCEMS_LIVENESS_STARTED_BUILD`, and one
    `18 SYSTEM LOG` row, `SCHEDULED JOB LIVENESS STARTED`.
  - `warmFormCache` saves the portal's form-cache properties (`PORTAL_FORM_URL_…` and `PORTAL_FORM_FIELDS_…`).
  - Item 3, if approved.
  - No other property is created or changed. A value nobody remembers setting is reported, not changed.
- Each editor-only action (the health check, the matrix preview, a restart) adds one `EDITOR-ONLY ACTION` row to
  `93 ACCESS LOG`.
- Rollback: the two procedures above, with the version numbers and property values saved in step 0.
- You (the owner) do the paste. The repair environment cannot reach Apps Script.
- The optional steps are not part of this approval.
