# Decisions

This file lists the decisions taken during the restoration, with the date and a one-line reason. Owner decisions
come first. Then come the decisions the lead (the agent coordinating the repair) took on technical choices, in date
order. Open policy questions are in [OWNER-QUESTIONS.md](OWNER-QUESTIONS.md). Until a question there is answered,
the code keeps the conservative option.

## Owner decisions

| ID | Date | Decision | Reason |
| --- | --- | --- | --- |
| D-1 | 2026-12-02 | **Use the deployed line.** The repair is based on the code that was deployed (`a0d3996`). The working branch was fast-forwarded from `002ab23`; nothing was replaced. | The repair must start from the code that actually ran in production. |
| D-2 | 2026-12-02 | **Two keys for Paramedic only.** A Paramedic release needs both the Training Division key and the Medical Director key. An Advanced EMT is released on the Training Division key alone. Both projects use the level list `['Paramedic']`. | The owner's answer to policy question Q1, given with the Medical Director present. |
| D-3 | 2026-12-05 | **Professional field-training language.** Words people see use the direct language of established EMS field training programmes, not casual phrases. "Ready for the truck", "Ready to clear for the truck" and "Not ready for the truck yet" are not used; the lifecycle is worded along the lines of "released from field training" and "all field training requirements completed at a satisfactory level". Terms are being checked against published field training programmes before any text changes. | The owner's instruction. |
| D-4 | 2026-12-05 | **"Skills", not "skills matrix".** Words people see say "skills" (for example "skills progress", "skills signed off"), not "matrix" or "skill matrix". | The owner's instruction. |

Tests that asserted that an Advanced EMT needs two keys were changed to assert D-2. Each change is declared in the
test.

## Standing rules for the repair work

| Date | Rule | Reason |
| --- | --- | --- |
| 2026-12-02 | Production is read-only for the repair agents. Only the owner restores, pastes or changes anything there. Agents never take a file out of the Drive trash. | The owner approves every production change. |
| 2026-12-02 | Production records are referred to by tab, row and counts only. Tests, designs and staging use synthetic people. Since 2026-12-03, hashes of production values are kept in the private log only, never in a public document. | The repository is public (OPS-6). A short unkeyed hash of a name can be confirmed by anyone who guesses the name. |
| 2026-12-03 | Documents use role wording ("the Medical Director", "the Training Division", "the owner") and no gendered pronoun for any person. | Public repository; the same rule for real and synthetic people. |

## Lead decisions

All on 2026-12-03. Times are UTC and approximate; "by" means the decision was in the code merged at that time.

| When | Decision | Reason |
| --- | --- | --- |
| 09:40 | The TR11 residual ("rows written by a backfill before TR11 may hold unverified addresses") is staging-only. | Production `16 DECISIONS RAW` has no email column in any export, and no post-3b build ever ran in production. |
| 09:40 | `advanceTraineeNow` kept its canned reason for a blank rationale, as on the deployed line. **Superseded the same day by TR17** (`a66b908`), which removed every canned reason. | The text was shown in the prompt. Later, every decision was required to carry a typed reason (check 9). |
| 09:40 | PR3: a `12` row typed CANCELLED with a blank DECISION is listed with its status. | The tracker counts it and mails its breach. Production has 0 such rows. |
| 09:40 | PR3 wording: "overdue" means past due today; "breached" means due before today. | "Breached" is when the tracker's daily check mails it. |
| 09:40 | ACTIVE cells: the portal treats a cell as inactive when either the old or the new reading says so. | For an exact "N" or "No" this is the same as the new rule. On production, all 64 ACTIVE cells (23 on the FTO roster, 41 on the registry) read the same in every reading. |
| 09:40 | Gendered pronouns in comments, tests and design copy are fixed by one tree-wide wording pass at integration, then the suite and both `--check` runs again. | Branches fixing only their own lines would conflict, and wording must not change behaviour. |
| 09:40 | The commit messages already pushed are not rewritten: 8 of the 165 pushed messages (`a0d3996..54f36cc`) use a gendered pronoun, for the Medical Director or for synthetic people. Unpushed messages are reworded before the push, and the old-to-new hash map goes in [EVIDENCE.md](EVIDENCE.md). | Pushed history is published; no force-push. |
| 11:40 | TR23 exclusions for the names kept on the Training Decision Record: no EXAMPLE name, no test name outside TEST mode, no name on neither master nor archive, no VOID archive row. | The kept names must follow the same rules as the active list. |
| 11:40 | Round 3 review findings DEC-3, DEC-6 and DEC-8 (not confirmed by the skeptic) are not changed. | Not confirmed, or pre-existing. |
| 11:40 | Round 3 review finding RV3BTR3-OPS-2 (the health check advises `goLive`, and the heartbeat mail advises `installTriggers`) is handled in RELEASE.md tracker step 3: do not run either as part of the release. | The delivery mode is the leadership's decision (P1). |
| 11:40 | Review finding DEC-1 (the portal sync drops a kept name) is fixed on the portal side as PJ12, with a note on P66. | The fault was in the portal's sync. |
| 11:40 | RELEASE.md portal step 2 stops the deploy until the owner has seen the value of `PORTAL_OTHER_SPREADSHEET_IDS` (P68). | The production value is BLOCKED, and listing the old copy makes 3 archived trainees read as current. |
| by 12:00 | JI10 fails closed: another book's trainee master whose status column does not line up is left out, with a warning. Aliasing the old copy's labels was rejected. | Aliasing would also give 2 addresses on the old copy a sign-in they do not have today. |
| by 12:40 | PJ18: the portal's kept-name rule must equal the tracker's, step for step, with shared test vectors. | Two copies of one rule had drifted in 6 ways. |
| 11:40 | P3B-7 (a lost page-problem log row) goes to the tracker round 5; done as TR33. | Small, and in the same code as TR27. |
| 11:40 | DEFECTS statuses stay "Fixed, review pending" until each delta review reports. | A fix is not settled until it is reviewed. |
| 11:40 | The release-key parity run is made on the final commit. | Both projects must give the same answer on the final code. |
| 11:40 | RELEASE.md names roles, not people. | Public repository. |
| by 11:50 | TR21: the re-paste after a rollback to v20.7.1 is handled by an editor-only restart (`restartLivenessAfterRollbackV20_8`). A rollback between v20.8 builds is handled automatically. | v20.7.1 writes no row that would mark its return. |
| by 12:45 | TR27: the single writer checks the request it is handed (found again by REQUEST ID). No lock is nested. | `withScriptLockV20_1_` throws on nesting. This was the coordinator's second option. |
| by 14:10 | TR34: the sort behaviour and the production layout of tab 20 are not changed. | The one RECORDED row at row 2085 is a reconciliation preview item for the owner. |
| by 14:10 | TR35: with a blank REQUEST ID, a RECORD tick may use the row number only while trainee, SKILL ID and SKILL still match. | Failing closed would refuse every new row before it gets an ID. Production has 0 blank IDs. |
| by 13:45 | PJ20: when the kept names cannot be worked out, the portal leaves the Decision Record list as it was. The tracker rewrites it. | A deliberate difference, on the safe side. |
| by 13:45 | PJ26: the portal's sync applies the LIVE rule to drill names (EXAMPLE, ZZ TEST). | The portal cannot read the tracker's delivery mode, and the sync runs only in LIVE. |
| 13:48 | JI19(b): the JI14 rename text is kept for a book with a stray status column and an empty "Program status". | It works as written. Production's old copy has "Set Status" only, so it gets the plain rename advice. |
| 14:00 | JI20: the labels "Status" (employment), "Status:", "STATUS (old)" and "Program status (mirror)" beside a status column that lines up stay left out. No word list and no reading of cells. | Fail closed, with safe advice. |
| 14:00 | JI21 is approved as a declared change to one existing assertion (`test/portal-joint-ident.test.js:1550-1552`). | That assertion, from the unreleased JI18, pinned a sentence the review found untrue for the Division. |
| 14:20 | PJ27: cleaning a name drops the letter "Â", as the tracker has done since v20.7.1. Recorded as a residual with an owner note (P70), not changed. | The two syncs must offer the same spelling. A fix needs a joint rule change. Production has 0 such names. |
| by 15:15 | JI26: the author's rule for a mark before a whole-label bracket is kept over the lead's one-line alternative. The identity label rules get no further round; later label-shape cases become residuals. | Over 900,028 generated labels the author's rule turned 0 status labels into non-status; the one-liner turned at least one into non-status, which fails open. Production has 0 labels of these shapes. |
| by 15:29 | The HOME guard gets no further round after TR47; later guard corners become residuals. TR48 is recorded as a corrected residual, with no code change. | Every remaining case needs a later v20.8 paste over v20.8 with the web app left on another version, which cannot happen in this release. The suggested TR48 change failed TR42's own checks. |
| 15:30 | Release gates: only P68 (the owner has seen `PORTAL_OTHER_SPREADSHEET_IDS`) and the owner's approval block the paste. The delivery mode stays TEST and is not a gate. The twin, the trashed backups and the public repository are urgent owner actions, independent of the release. | One gate list, the same in RELEASE.md, OWNER-QUESTIONS.md and the README. |
| 15:30 | RELEASE.md gets a portal "Do not run" list, and step 0 copies every `PORTAL_*` script property into the private ROLLBACK Doc. A property value nobody remembers setting is reported, never changed or deleted without the owner's separate approval. | `authorizePortalNow` can advise `setUpStaging`, which would repoint the live portal and overwrite who has access; script properties are not part of a deployment version. |
| 15:30 | The demo's 72-hour figures must read the same in every browser time zone (portal item PJ36: the staging seed uses fixed Eastern-time instants). | In Eastern time, the portal's own zone, the demo showed no overdue item. |
| by 15:52 | TR47 and TR49 review: both findings are residuals (R-TR47b, R-TR49b), with no code change. The tracker build `615507e8` is frozen, and the HOME guard is closed. RELEASE.md's re-paste section gets one sentence for R-TR47b. | R-TR47b needs RELEASE step 6 to be skipped on a re-paste after a rollback to an earlier v20.8 build, and cannot occur in this release: the rollback target v20.7.1 writes no build-stamped rows. R-TR49b is message wording only; the real reason is printed in the same message. |
