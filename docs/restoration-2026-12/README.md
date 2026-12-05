# SCEMS Field Training: the December 2026 restoration

This folder records the repair of the Field Training tracker (a Google Sheets workbook with its own Apps Script) and
its "Field Training" portal (a separate Apps Script web app). It is written for the owner and the Medical Director.

## Readiness

> **Released on 2026-12-05.** The owner pasted tracker v20.8.0 (build `615507e8`) and portal-2.12.0 (build
> `b7fd621a`), both from commit `6ca45b9`, following [RELEASE.md](RELEASE.md). The portal kept its link (a new version
> of the existing deployment). The owner's screenshots show the portal footer `portal-2.12.0 build b7fd621a`, the
> tracker health check on `v20.8.0 build 615507e8` and the matrix preview reading ALL KEPT. A read-only export taken
> after the paste shows the tracker's first-run row and no change to any record.
>
> - **Independent re-verification (Phase 3c), 2026-12-05:** run on the released code after the release. Checks 1, 2,
>   3, 5, 6, 11 and 12 **FAIL** and check 15 is BLOCKED for independent verification; the other eight pass in staging
>   ([ACCEPTANCE.md](ACCEPTANCE.md)). Nothing it found has changed or lost a record. The failures are code defects
>   that need an unusual situation (a renamed tab, a busy lock, a renamed trainee), wrong tracker screens, and
>   production views that wait for owner actions. Fixes are being made on the repair branch
>   ([DEFECTS.md](DEFECTS.md) section 3.9); each needs the owner's approval before it reaches production.
> - **Fix release, released by the owner on 2026-12-05:** tracker v20.8.1 (build `a54952e9`, pasted 16:17 UTC) and
>   portal-2.12.1 (build `193ea250`, live on the same link by 18:14 UTC), code at commit `d7214da`. The tracker paste
>   wrote only the expected liveness row, its health check shows the same lines as the morning check, and its matrix
>   preview reads ALL KEPT ([RELEASE-FIX.md](RELEASE-FIX.md) "Release record"). The first scheduled run on the new
>   tracker build is due at 7:34 AM Eastern on 2026-12-06. They fix the code defects behind the Phase 3c failures (DEFECTS.md section 3.9, fix
>   rounds 9 and 9b), each reproduced, fixed, independently reviewed and re-verified. On the repair branch: 99 test
>   files, 10,776 assertions passed, 0 failed; walkthrough 1,271 checks, 0 failed, 0 console errors, 399 screenshots (the same checks as the round 9 merge). The acceptance checks have not been re-rated on
>   this build, and checks 6 and 11 also wait for owner actions.
> - **Safe to use again since the fix release:** the Release tick box on the TRAINEES tab (P3C-T3), the TRAINEES
>   "Concerns" column (P3C-T2) and the portal's "fix a name everywhere" tool for a trainee (P3C-P3), which were to be
>   avoided between the two releases.
> - **Portal sign-in (P3C-ID1, inferred, high):** the portal runs as the owner's personal Google account. In that
>   set-up Google does not tell the portal who any other visitor is, so other people will most likely see the
>   portal's "Google is not telling this portal which account you are signed in with" screen. `PORTAL AUDIT` names
>   one account in 50 rows. The release did not cause this; it needs an owner decision
>   ([OWNER-QUESTIONS.md](OWNER-QUESTIONS.md) P72). The Medical Director's first visit will confirm it either way.
> - **Tested in:** the staging emulator in Node, with Playwright in Chromium on desktop (1366 x 900), iPad and
>   iPhone 13 profiles, using synthetic data; plus read-only exports of production, used for counts only.
> - **Suite:** `97 files, 10,414 assertions passed, 0 failed` in the published repository (10,417 when a sibling
>   worktree is present for three extra assertions).
> - **Walkthrough:** `1,229 checks on desktop, iPad (gen 7) and iPhone 13 sizes, 0 failed, 0 console errors, 384 screenshots; 315 outside requests blocked`.
> - **Not tested (BLOCKED):** sign-ins other than the owner's, real Google Forms submissions, real phones and tablets.
>   The first scheduled tracker run on the new build (RELEASE.md step 6) passed: `dailyChecks | by its trigger | build
>   615507e8` at 07:34 Eastern on 2026-12-05, with no refused call.

## The staging demo

- **Getting the file:** the demo file is not in the repository. The owner builds it from the repository root with
  `node staging/build-demo.js`, which needs Node and nothing else. It writes one self-contained file,
  `staging/dist/scems-staging-demo.html`. The owner sends that one file directly to the Medical Director, who opens
  it in a desktop browser.
- **It is not production.** It runs the real portal code over a synthetic workbook. Every person in it is made up.
- **It makes no network calls.** The page blocks every outside request. Form links are switched off.
- **The production addresses are unchanged.** They still serve portal-2.11.0 and tracker v20.7.1.
- **A banner at the top** says "STAGING — SYNTHETIC DATA — NOT CONNECTED TO PRODUCTION".

## What went wrong

The production workbook was moved to the Drive trash by hand after its last change on 2026-11-22 (OPS-1). Its
scheduled jobs and form intake stopped, and Drive would have deleted it for good around 2026-12-22. Nobody was
alerted, because outbound alerts had been in TEST mode since 2026-08-13; 742 alerts went to a test inbox between
2026-07-29 and 2026-11-22 (OPS-2). The portal seems to have kept showing the frozen data (OPS-7, inferred). An older copy of the tracker, the
"twin", still runs its own scheduled jobs (OPS-3), and the first restore brought back that copy instead of
production (OPS-4). The monthly backups are also in the Drive trash (OPS-5), and the repository is public (OPS-6).
Separately, the review found code defects in every workflow: access and permissions, saving and matching
submissions, skills and decisions, counts and dashboards, and screens. The most serious were that anyone signed in
could run the portal's editor tools (B-01), that a Paramedic could be cleared without the Medical Director (B-02),
and that the Medical Director had no review screen (B-09). Every item is in [DEFECTS.md](DEFECTS.md).

## What changed, and why

- **Opening the data.** The portal now checks that it is reading the real tracker, and that the tracker is not in the
  Drive trash. If something is wrong it shows a blocking screen that says how to fix it, instead of an empty desk.
  If Drive does not answer the trash check, the desk is shown with a note that it may be a frozen copy. Why: frozen
  data went unnoticed during the outage.
- **Access.** Editor-only tools refuse everyone except the owner in the editor. The tracker's web app no longer
  exposes its helpers. The tracker logs every editor-only grant and refusal; the portal's editor tools refuse without
  writing a log row (P57). Why: any signed-in visitor could run the editor tools.
- **Two-key release (D-2).** A Paramedic is cleared only when both the Training Division key and the Medical Director
  key are on file. An Advanced EMT needs the Training Division key only. The Medical Director key counts only when
  the filing's FILED BY matches the Medical Director on record. That match is still on a typed name, because the
  form collects no email, so it can be imitated until verified email is turned on (Q8, owner action 11). Why: the
  owner's decision, and the old check took the role the filer chose from a list (B-08).
- **Medical Director review.** A read-only screen lists the decisions waiting, each with its 72-hour clock and what
  raised it, and the open urgent concerns. The decision itself is recorded on the Training Decision Record form.
  Only a filing matched to the Medical Director on record can close a clinical-disagreement item; the same
  typed-name caveat applies until verified email is on (Q8, owner action 11). Why: there was no review path at all.
- **Training Division decisions.** The Division sees every open 72-hour item, including those waiting on the
  Medical Director (read only), and a person sheet that shows both keys. Why: the Division could not see what was
  waiting.
- **Matching people and records.** A name must have exactly one active row on the trainee master; otherwise the
  action is refused. Another listed workbook's trainee master is used only when its status column lines up; its
  other tabs are still shown (P68). Why: duplicate names and the old copy made the wrong person, or archived
  trainees, look current.
- **Skill sign-off queue.** The tracker records a decision for the request the decider saw, found again by its
  REQUEST ID under a lock, or not at all. The portal also finds the request again before it closes the queue row,
  and says plainly when it could not close it. The two projects cannot share one lock, so a very short window
  between the portal's read and its write remains: this narrows the race rather than closing it (owner question
  P71). Why: a re-sort of the queue could put a decision on another request.
- **Scheduled jobs.** The health check and HOME report, for each build, whether each job is finishing by its own
  trigger, and say when to roll back. Why: the jobs stopped and nothing said so.
- **Evidence and counts.** The portal counts skill evidence the same way the tracker does, and held skills show as
  held. One difference is left for the owner: two review-required matrix states, held in the tracker and counted as
  signed in the portal (P62); production has none. Why: the two projects disagreed on what was signed off.
- **Release safety.** Each build carries a stamp, so the owner can confirm which code is live. RELEASE.md covers the
  paste, the checks and the rollback. Why: four different builds had the same version string.

## Medical Director walkthrough (about 3 minutes)

Use the staging demo file (see "Getting the file" above). Labels are given as they appear on screen; some headings
are shown in capitals.

**Before you start (optional, clearer).** At the top of the page, open "Staging controls" and set "Clock" to
"Sandbox date 2026-08-19 14:00 ET". The synthetic data is dated August 2026, so with the real clock every item
reads as breached. The hours below are what you see in the first hour after setting the clock, on a computer set to a US time zone;
they count down from then. If the page stays open until the sandbox date passes midnight where you are, an overdue
item reads as breached; choose the sandbox clock again, or press "Reset sandbox", to start over.

1. **Choose your view.** In "View as", choose "Medical Director". The page heading reads "Clinical review", with a
   summary line such as "2 decisions waiting for you · 1 open urgent concern · 1 overdue".
2. **Decisions waiting, with the 72-hour clock.** Under "DECISIONS WAITING FOR YOU" there are two cards:
   - Theo Marsh, "Advancement review": "OVERDUE · 3 H PAST DUE", raised Sun Aug 16 2026, due Wed Aug 19 2026. The status is
     "AWAITING MEDICAL DIRECTOR".
   - Jamie Rivers, "Clinical disagreement : Medical Director review": "DUE · 45 H LEFT", raised Tue Aug 18 2026,
     due Fri Aug 21 2026.
3. **What raised each item.** On each card, "WHAT RAISED IT" shows the evaluation that raised it: for Jamie Rivers,
   "Clinical disagreement marked Yes"; for Theo Marsh, the shift evaluation plus the Training Division's own filing
   ("Decision: Released"), which is the first of the two keys.
4. **Where the decision is recorded.** Read the box "HOW YOUR DECISION IS RECORDED". Your decision is recorded on the
   Training Decision Record form, not on this page. The item closes when the tracker processes your form response;
   until then it stays on this list. In the demo, form links are switched off, so each card says "No button here".
   In production the card has a "Record your decision" button that opens the form (this link is not tested live:
   BLOCKED).
5. **Open urgent concerns.** Under "OPEN URGENT CONCERNS" there is one card, for Alex Bramble. Click it. The record
   screen's heading is "THE WHOLE RECORD", with the trainee's name and a count of submissions. Below "← BACK", the
   box "PART OF THE RECORD" says "You are seeing only the parts of this record your role covers."; here that is the
   urgent concern, and the count is for those parts only. Click "← BACK". The "READ ONLY" box explains that nothing
   on this screen records anything, and that a concern leaves the list only when a resolution is recorded on it.
6. **The Training Division's view of a Paramedic.** In "View as", choose "Training Division".
   - Under "DECISIONS DUE", the same two items show as "WAITING ON THE MEDICAL DIRECTOR", read only for the
     Division.
   - Under "WAITING ON AN AUTHORISATION", click Theo Marsh (PARAMEDIC). "TWO AUTHORISATIONS" shows "Division Chief of
     Training ON FILE" and "Medical Director NOT ON FILE", then "CANNOT BE CLEARED YET". The button "Clear Theo for
     the truck" is not offered until both authorisations are on file.
   - Click "← BACK" to return to the desk. Compare "READY FOR THE TRUCK": Priya Okafor (ADVANCED EMT) is clear on the
     Division key alone. Two keys are needed for a Paramedic only (D-2).
7. **The tracker in the Drive trash.** Open "Staging controls" and set "Tracker book" to "In the Drive trash". The
   page now reads "The tracker is in the Drive trash" and "Nothing is shown until this is fixed. An empty desk here
   would be wrong." Under "HOW TO FIX IT" it says to restore the file from the Drive trash, and that Drive deletes
   trashed files for good after about 30 days. This screen replaces the frozen data seen during the outage. Set
   "Tracker book" back to "Available"; the desk comes back.
8. **Start over.** Press "Reset sandbox" in "Staging controls" and choose OK. It rebuilds the synthetic data; your
   "View as" and "Clock" choices stay, and the sandbox clock starts again from 14:00 ET.

`staging/walkthrough.js` checks the same screens on every run, on the staging server, partly with extra test items
that this demo file does not have: for example `md-decision-hours-left`, `md-decision-recorded-on-the-form`,
`md-record-is-partial`, `division-decisions-md-items-read-only`, `person-sheet-shows-two-keys`,
`release-not-offered-without-both-keys` and `book-trashed-names-fix`. On this demo file itself it checks the banner,
the five roles and that no outside request is made, on the desktop and iPhone 13 profiles.

## Limits of the demo

- **Synthetic data only.** Names, dates and records are made up. Set the sandbox clock for realistic due times.
- **The clock runs.** The hours count down from the moment you set the clock. "Reset sandbox" restarts it.
- **Emulated services.** The demo runs the real portal code, but Google Sheets, Drive, Forms, mail, triggers and
  locks are emulated. It cannot read or change production.
- **No forms.** Form links are off, so no Training Decision Record opens. The live link and its filled-in trainee are
  BLOCKED until the release.
- **One browser.** What you change is kept in this browser only. Other people do not see it. "Reset sandbox"
  rebuilds the data.
- **Portal screens only.** The tracker spreadsheet itself (its menus, HOME and health check) is not in the demo. The
  test suite covers it.
- **Devices.** The portal screens were checked in Chromium with Playwright's desktop, iPad and iPhone 13 profiles,
  on the staging server; this demo file was checked on the desktop and iPhone 13 profiles. Not checked in Safari or
  Firefox, on real phones or tablets, or with a screen reader.

## The other files

- [RELEASE.md](RELEASE.md): how to release and how to roll back, step by step.
- [ACCEPTANCE.md](ACCEPTANCE.md): the acceptance checks, with results and history.
- [DEFECTS.md](DEFECTS.md): every defect and operational cause, by workflow; section 3.8 has the latest rounds and
  the residuals.
- [OWNER-QUESTIONS.md](OWNER-QUESTIONS.md): production actions for the owner, and open policy questions.
- [DECISIONS.md](DECISIONS.md): the owner's decisions and the lead's technical decisions.
- [EVIDENCE.md](EVIDENCE.md): test results, reviews, production counts and how to repeat the checks.
