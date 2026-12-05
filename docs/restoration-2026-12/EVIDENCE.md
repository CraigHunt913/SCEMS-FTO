# Evidence

This is an index of the evidence behind [ACCEPTANCE.md](ACCEPTANCE.md) and [DEFECTS.md](DEFECTS.md). Paths in
`code style` are in the repository, relative to its root. Everything else is described, because it is kept outside
the repository: the lead's logs, the review write-ups, and the production exports, which hold personal data and are
never committed.

## How to repeat the checks

Run these from the repository root at `6ca45b9`. They need Node; the walkthrough also needs Playwright.

1. `node tools/build-tracker.js --check` and `node tools/build-one-file.js --check`. Both must report up to date.
   They prove that `Code.gs` and `portal/SCEMS_PORTAL_ONE_FILE.gs` are built from the source files.
2. The suite: run each `test/*.test.js` file with Node. Each file prints its passed and failed counts and exits
   non-zero on a failure. The totals below add up each file's last summary line.
3. The walkthrough: `node staging/build-demo.js`, then `node staging/walkthrough.js --out <folder>`. In Chromium, it
   drives the portal on the staging server with the desktop 1366 x 900, iPad (gen 7) and iPhone 13 profiles, partly
   with extra test items. It then opens the one-file demo on the desktop and iPhone 13 profiles and checks the
   banner, the five roles and that no outside request is made. It takes screenshots, blocks every outside request,
   and ends with a one-line summary.
4. The demo on its own: `node staging/build-demo.js` writes `staging/dist/scems-staging-demo.html`. The `dist`
   folder is not committed.

## Results on the final commit

| Item | Result |
| --- | --- |
| Commit | `6ca45b9` |
| Tracker build | v20.8.0 build `615507e8` |
| Portal build | portal-2.12.0 build `b7fd621a` |
| Suite | `97 files, 10,417 assertions passed, 0 failed` (10,414 in the published tree, which lacks the sibling worktree three assertions need) |
| Walkthrough | `1,229 checks on desktop, iPad (gen 7) and iPhone 13 sizes, 0 failed, 0 console errors, 384 screenshots; 315 outside requests blocked` |
| Release-key parity | `91 shared vectors: tracker-release-keys 439 and portal-release-keys 547 assertions passed, 0 failed` |
| PII hash scan | `0 production identifiers new to the repository, on all 5 read-only exports. Ten strings already in the pushed tree appear in more files: 9 known synthetic false positives and 1 two-word label that the deployed v20.7.1 Code.gs already contains` |
| Pronoun pass | `80 wording replacements in 21 files (commit 6ca45b9); scan of lines added since a0d3996 finds only a header-row variable named he` |

## Phase 3c: independent re-verification of the released code (2026-12-05)

| Item | Result |
| --- | --- |
| Code verified | `6ca45b9` (tracker v20.8.0 build `615507e8`, portal-2.12.0 build `b7fd621a`); both build checks report up to date in each agent's own detached checkout |
| Agents | 19: six verifiers (checks -1 to 15), one critic, twelve refuters (one per PASS); all completed |
| Suite, re-run by the verifiers | 97 of 97 files exit 0, 10,414 assertions passed, 0 failed (published tree) |
| Portal data-source probes | 540 probes (12 identities x 15 book states x 3 modes), 1,620 refused write attempts, 0 failures |
| Walkthrough, re-run | 1,229 checks, 0 failed, 0 console errors; the check 13 refuter's own render run 228 checks, 0 failed |
| Production, read-only | Drive metadata (tracker not trashed, all 9 forms present); exports before and after the paste: 59 tabs, the paste added only HOME H3, one `18` row and one `93` row |
| Results | ACCEPTANCE.md; defects in DEFECTS.md section 3.9 |
| Kept outside the repository | The verifier, critic and refuter reports, reproduction scripts and logs are in the lead's scratch area (they read the private exports); the repository holds only the counts above |

## Release record (2026-12-05)

The owner carried out RELEASE.md step by step and sent screenshots; the lead checked each one and kept a timestamped
release log outside the repository (it quotes no names or addresses). Times are UTC.

| Time | Step | Seen |
| --- | --- | --- |
| 07:14 | Tracker restored from the Drive trash (it had been trashed again) | Drive metadata `trashed: false` |
| 07:41 | Portal `Code.gs` pasted | `portalPasteCheck`: portal-2.12.0, build `b7fd621a` |
| about 07:48 | Portal deployed as a new version of the existing deployment | Same link |
| 07:50 | Portal footer on the live link | `portal-2.12.0 build b7fd621a`; the Division desk loads |
| about 07:53 | Tracker `Code.gs` pasted | SCEMS menu present after reload |
| 07:58 | Tracker health check | `v20.8.0 build 615507e8`; delivery mode TEST (unchanged) |
| 08:00 | `previewSkillMatrixRebuildV20_8` (read only) | 196 to 253 rows; holds and sign-offs ALL KEPT |
| 08:02 | Tracker Manage deployments | No deployment |
| about 08:10 | `PORTAL_MEDICAL_EMAILS` updated by the owner | Value not recorded |
| 12:34 (07:34 Eastern) | First scheduled `dailyChecks` on the new build (RELEASE.md step 6) | `SCHEDULED JOB COMPLETED`, `dailyChecks \| by its trigger \| build 615507e8`; no refused call; HOME 4 / 5 / 1; mail still routed to the TEST inbox. Read-only export at 12:50 UTC, `tools/ops/daily_check.py` verdict OK |

## Fix rounds 9 and 9b (released by the owner on 2026-12-05; RELEASE-FIX.md "Release record")

| Item | Result |
| --- | --- |
| Code | `d7214da` on `claude/scems-tracker-restore-zi7ouh` (merges of `fix9/tracker`, `fix9/portal` and `fix9b/tracker`) |
| Tracker build | v20.8.1 build `a54952e9`; `node tools/build-tracker.js --check` up to date |
| Portal build | portal-2.12.1 build `193ea250`; `node tools/build-one-file.js --check` up to date |
| Agents | Round 9: 8 (an implementer, a reviewer, a fix-up and a verifier for each of the tracker and the portal). Integration check: 14 (checkers and refuters). Round 9b: 4 (implementer, reviewer, fix-up, verifier). All completed |
| Verdicts | Round 9: PASS (tracker), PASS (portal). Integration: two gaps confirmed (RF9-A, RF9-B), everything else held. Round 9b: reviewer ACCEPT with six findings, all fixed; verifier PASS |
| Suite | `99 files, 10,776 assertions passed, 0 failed` (last "N passed, M failed" line per file; one file prints only "ok") |
| Walkthrough | 1,271 checks, 0 failed, 0 console errors, 399 screenshots (the same checks as the round 9 merge) |
| Production, read-only | Over the 2026-12-05 13:13 UTC export, in memory, counts only: the integration check ran the round 9 tracker (no new warning; matrix preview ALL KEPT); the round 9b verifier ran the new tracker's health check, exception report, reconcile and daily run (with readable forms, identical to round 9) |
| Release document check | Two independent checkers compared RELEASE-FIX.md with the code at `d7214da` on the fake Apps Script runtime: every quoted message, menu item and function name matched; no new Google service or method in either piece (so no new permission screen); round 9b touches nothing the portal reads or writes; rollback to v20.8.0 raised no false liveness warning in two-build simulations; the new daily-run row sends no mail, and a Forms error inside the new check still lets `dailyChecks` complete. Their wording corrections (a fuller "run only these" rule, the 1,400-character health-check box, the exact ALL KEPT line, where output appears, the reload note) are in RELEASE-FIX.md |
| Production, read-only (release checks) | The skills forms' latest response tabs hold 16, 11, 3 and 0 responses and `91` holds 16, 11, 3 and 0 rows for those forms (counts only; no response IDs in the export). The only reject-input data-validation rule on tabs 17, 18, 19, 20, 21, 91 and 92 is `20` DECISION (Approve sign-off, Return for more evidence, Revoke sign-off); the tracker's single-row appends write only "Approve sign-off" or a blank there |
| Not tested (BLOCKED) | Sign-ins other than the owner's, real form submissions, real phones, the live Apps Script runtime, the run time of the new skills-form check on the live forms |
| Kept outside the repository | The reviewers' and verifiers' probes and reports (some read the private exports) |

## Integration history (`integrate/p3b-final`, first-parent order)

`integrate/p3b-final` is the local integration branch. Its history from `54f36cc` to `6ca45b9` was pushed to
`claude/scems-tracker-restore-zi7ouh` as one fast-forward.

The suite numbers are files, passed and failed. Walkthrough numbers are checks, failed and console errors.

| Merge | What it added | Suite | Walkthrough |
| --- | --- | --- | --- |
| `ca31963` | Tracker Phase 3b fixes TR1-TR12 | | |
| `a412892` | Portal Phase 3b fixes and the Division's decisions list | | |
| `9aa78f9` | Identity: rule K1 wherever a name picks a master row | | |
| `e3b1ecf` | Shared response-tab vectors (tracker side) | | |
| `a2916e0` | Tracker round 3, TR13-TR20 | | |
| `0bd2a6f` | Identity joint round, JI1-JI6 | | |
| `3a60130` | Portal joint round, PJ1-PJ10 | 95, 9,723, 0 | |
| `8554441` | JI7-JI9 | 95, 9,753, 0 | |
| `415fa85` | TR21-TR26 | 95, 9,805, 0 | |
| `fd64245` | JI10-JI11 | 95, 9,825, 0 | |
| `58dc4b0` | PJ11-PJ17 | 96, 9,873, 0 | 1,189, 0, 0 (on the branch) |
| `742b672` | PJ18 | 96, 9,949, 0 | |
| `b38eb4d` | TR27-TR33 (build `64a576f4`) | 96, 10,017, 0 | |
| `4603aec` | JI12-JI15 | 96, 10,047, 0 | 1,189, 0, 0 |
| `185f5a4` | JI16-JI19 | 96, 10,069, 0 | |
| `04b4315` | PJ19-PJ27 | 96, 10,166, 0 | 1,219, 0, 0 |
| `a9a0e42` | JI20-JI21 | 96, 10,200, 0 | |
| `e2da38e` | TR34-TR39 (build `beb95caf`) | 97, 10,281, 0 | 1,219, 0, 0 |
| `38ea2ef` | TR40 (build `93ef0ed5`) | 97, 10,289, 0 | 1,219, 0, 0 |
| `a5bd6f4` | JI22-JI25 | 97, 10,306, 0 | |
| `31e4adb` | TR41-TR46 (build `cb155e37`) | 97, 10,336, 0 | |
| `c6f2345` | PJ28-PJ31 | 97, 10,370, 0 | 1,227, 0, 0 |
| `b0c4885` | JI26-JI29 | 97, 10,395, 0 | |
| `b37d353` | TR47, TR49 (build `615507e8`) | 97, 10,404, 0 | |
| `873c9ac` | PJ32-PJ36 (portal build `b3d4a6f4`) | 97, 10,417, 0 | 1,229, 0, 0 |
| `6ca45b9` | Wording only (portal build `b7fd621a`) | 97, 10,417, 0 | 1,229, 0, 0 |

After `b37d353`: `873c9ac` merges PJ32-PJ36, and `6ca45b9` is the wording-only commit (no gendered pronouns for people in lines added since `a0d3996`; the staging demo time-zone note).

Each walkthrough run on an integration merge took 382 screenshots. The number of outside requests it blocked grew
from 289 to 316 as steps were added. The fixers' own hand-backs count their suites another way (for example, both builds of one test
counted), so their totals are not comparable with this table.

## Logs and reports kept outside the repository

- **Suite logs**, one per merge above: one line per test file with its passed and failed counts, then a summary
  line.
- **Walkthrough logs** for `4603aec`, `04b4315`, `e2da38e`, `38ea2ef` and `c6f2345`: one PASS or FAIL line per check, by device
  and role, then the summary. Each comes with its 382 screenshots.
- **Fixer hand-backs**, one per round: tracker rounds 4, 5, 6, 6b (TR40), 6c (TR41-TR46) and 6d (TR47-TR49); portal
  joint rounds (PJ1-PJ31); identity joint rounds (JI7-JI29). Each lists every item with its commit, the test that failed first, how many checks
  failed before the fix, the residuals and the production recounts.
- **Demo probe** (docs round): the demo built from `e2da38e` opened in Playwright; 0 outside requests, 0 console
  errors. Every label in the README walkthrough was read from it, apart from the 72-hour figures (see PJ36).

## Tests and fixtures in the repository

| Path | What it covers |
| --- | --- |
| `test/tracker-post3b-tr.test.js` | Tracker post-3b items, by section (TR2 to TR44, among them TR8, TR17, TR18, TR22 to TR24, TR27, TR31, TR32, TR34 to TR36, TR40, TR44) |
| `test/tracker-clock-refusal.test.js` | Clock-call refusal and liveness (TR1, TR13, TR21, TR26, TR28 to TR30, TR37 to TR39, TR42, TR43, TR47) |
| `test/tracker-queue-lock.test.js` | TR34, TR41, TR46, TR49: every tracker entry that sorts or rewrites tab 20 holds the lock and shows its alerts after the lock. The portal's own write to tab 20 is tested in `test/portal-safety.test.js` (PJ31) |
| `test/portal-safety.test.js` | Portal write safety, including PJ31: a sign-off finds its queue row again by REQUEST ID and says when the row was not closed |
| `test/tracker-access-doget.test.js` | The tracker's web page and its log row (TR33) |
| `test/tracker-web-surface.test.js` | Every public tracker function is classified (TRK-SEC, TR38) |
| `test/portal-owner-gate.test.js` | Editor-only portal tools refuse everyone but the owner in the editor (B-01) |
| `test/portal-division-decisions.test.js` | The Division's decisions list and the Decision Record link slot (PJ13, PJ14, PJ19, PJ21, PJ22, PJ24, PJ28) |
| `test/portal-add-trainee.test.js` | The portal's form-choice sync (PJ12, PJ18, PJ20, PJ25 to PJ27, PJ29) |
| `test/staging-rpc-marker.test.js` | The walkthrough's wait conditions (PJ11, PJ23, PJ30) |
| `test/portal-v5-report-screens.test.js` | Screen layout at 320 px and the scroll padding (PJ16, PJ17) |
| `test/portal-joint-ident.test.js` | Identity items JI1 to JI29 |
| `test/fixtures/decision-record-kept-vectors.json`, `test/tracker-decision-record-kept.js` | The names kept on the Decision Record: one set of worlds run against both projects (TR23, PJ18, PJ25 to PJ27) |
| `test/fixtures/release-key-vectors.json` | The release-key rule both projects must implement identically |
| `staging/walkthrough.js` | The walkthrough (1,227 checks on `c6f2345`) |
| `staging/build-demo.js` | Builds the one-file staging demo |

## Reviews

Each round had an independent review: one or two reviewers ("lenses"), each finding checked by a skeptic who tried to
disprove it. The write-ups are kept outside the repository. Newest first:

1. PJ32-PJ36 at `873c9ac`: workflow `wf_a827eb2d-a94`, sign-off lens and demo time-zone lens ACCEPT_WITH_FIXES.
   No high finding; the findings are recorded as residuals RP-24 to RP-31 in DEFECTS.md section 3.8 (the final fix
   round for them could not run; see ACCEPTANCE.md).
2. TR47 and TR49 at `b37d353`: workflow `wf_55c0965c-dcd`, ACCEPT_WITH_FIXES. No regression on the RELEASE path;
   both findings are recorded as residuals (R-TR47b and R-TR49b, RT-27 and RT-29 in DEFECTS.md section 3.8).
3. JI26-JI29 at `b0c4885`: workflow `wf_02e8306d-591`, ACCEPT, with two advice-text residuals (RI-23 and RI-24).
4. These documents (drafts): workflow `wf_3123761e-b8e`, accuracy, walkthrough and safety lenses
   ACCEPT_WITH_FIXES. The confirmed fixes are applied here; the demo follow-up is PJ36.
5. PJ28-PJ31 at `c6f2345`: workflow `wf_6e285be8-002`, page lens ACCEPT, PJ31 lens ACCEPT_WITH_FIXES (follow-ups
   PJ32 to PJ35; owner question P71).
6. TR41-TR46 at `31e4adb`: workflow `wf_f53dd73a-837`, locks lens and liveness lens ACCEPT_WITH_FIXES (follow-ups
   TR47 to TR49).
7. JI22-JI25 at `a5bd6f4`: workflow `wf_f037c050-f89`, ACCEPT_WITH_FIXES (follow-ups JI26 to JI29).
8. TR34-TR39 at `e2da38e`: workflow `wf_b2cb1678-b34`, locks lens and liveness lens ACCEPT_WITH_FIXES (follow-ups
   TR41 to TR46, PJ31).
9. TR40 at `38ea2ef`: workflow `wf_15bdd56b-b0a`, ACCEPT (nits TR44, TR45; owner question P69).
10. JI20-JI21 at `a9a0e42`: workflow `wf_8784c2c5-923`, ACCEPT_WITH_FIXES (follow-ups JI22 to JI25).
11. PJ19-PJ27 at `04b4315`: workflow `wf_56547ff8-d57`, page lens ACCEPT_WITH_FIXES, sync lens ACCEPT (follow-ups PJ28
    to PJ30).
12. JI16-JI19 at `185f5a4`: workflow `wf_bfeafa83-12c`, ACCEPT_WITH_FIXES (follow-ups JI20, JI21).
13. JI12-JI15 and PJ18 at `4603aec`: workflow `wf_0c5fd60e-1b9`, ACCEPT_WITH_FIXES for each part (follow-ups JI16 to
    JI19, PJ25 to PJ27).
14. TR27-TR33 at `51821ba`: workflow `wf_5070ba9d-6fd`, ACCEPT_WITH_FIXES from both lenses (follow-ups TR34 to TR39).
15. PJ11-PJ17 at `7bef41c`: workflow `wf_15b93ea2-7f1`, ACCEPT_WITH_FIXES from both lenses (follow-ups PJ19 to PJ24).
16. JI10-JI11 at `8c3123a`: workflow `wf_a6a73b6e-4b4`, ACCEPT_WITH_FIXES (follow-ups JI12 to JI15).
17. TR21-TR26 at `b5b4f20`: workflow `wf_3f53efbb-acf`, decisions lens REJECT (the TR24 regression), liveness lens
    ACCEPT_WITH_FIXES (follow-ups TR27 to TR33).
18. JI7-JI9 at `dcd13ea`: workflow `wf_3471f311-1a5`, ACCEPT (follow-up JI11).
19. PJ1-PJ10 at `cf4f638`: workflow `wf_27eb1f1a-ca2`, ACCEPT_WITH_FIXES from both lenses (follow-ups PJ13 to PJ17).
20. TR13-TR20 at `5c37e74`: workflow `wf_a0382c03-72d`, ACCEPT_WITH_FIXES from both lenses (follow-ups TR21 to TR26,
    PJ12).
21. JI1-JI6 at `a666688`: workflow `wf_7edc7785-4aa`, ACCEPT_WITH_FIXES from both lenses (follow-ups JI7 to JI9).
22. Identity follow-ups `a7ae695..58b2d9e`: workflow `wf_262fce21-936`, ACCEPT_WITH_FIXES from both lenses.
23. Portal post-3b `e53b389..15ce8f6`: workflow `wf_7355735b-0b8`, ACCEPT_WITH_FIXES from both lenses.
24. Tracker post-3b TR1-TR12 at `136a3a0`: workflow `wf_639af2ad-34e`, ACCEPT_WITH_FIXES from both lenses.
25. Identity post-3b `c91f0e0..a7ae695`: workflow `wf_e15d7699-5c8`, ACCEPT_WITH_FIXES from both lenses.

**Not yet reported:** none. The planned final independent re-verification of the acceptance table on the final
commit (Phase 3c) did not run: the repair agents hit the account's usage limit before it started (ACCEPTANCE.md).

**Round 8 reviews** (before Phase 3b; no workflow ids): portal cleanup ACCEPT_WITH_FIXES, re-review of `da83144`
ACCEPT; tracker cleanup ACCEPT_WITH_FIXES, re-reviews of `4649fe1`/`c48eb5b` and `1f2b466` ACCEPT; release keys
`78d1060` ACCEPT_WITH_FIXES, `df45622` ACCEPT; portal views ACCEPT_WITH_FIXES, `63676be` ACCEPT; portal writes
`6256126` and `79b25e7` ACCEPT_WITH_FIXES; tracker operations `6fd4a73`, `735aa53` and `7551055` ACCEPT_WITH_FIXES;
tracker access `8dec475` ACCEPT_WITH_FIXES, `eb34520` ACCEPT.

## Production exports and the counts used

All production reads were read-only spreadsheet exports, read with a script that prints counts only. No cell value
was printed or written to the repository.

**Exports** (kept outside the repository):
- production tracker, morning of 2026-12-02 (before the restore);
- production tracker, 2026-12-02 after the restore (identical to the morning export: 59 tabs, 0 cells differ);
- the old copy (the twin), 2026-12-02;
- production tracker and the twin, 2026-12-03 at 13:20 UTC.

**Counts used in the documents:**
- 2026-12-03: the production tracker's first revision since 2026-11-22 15:11 UTC came at 12:34 UTC. `18 SYSTEM LOG`
  went from 1,872 to 1,879 rows: 5 notices routed to the test inbox, ANALYTICS RECOMPUTED and HOME COUNTERS
  RECONCILED. No other tab changed its row count.
- 2026-12-03: the twin's revision at 12:10 UTC. Its `18 SYSTEM LOG` went from 1,145 to 1,150 rows: 3 notices to the
  test inbox (one a BREACH notice), analytics and HOME counters.
- `01 TRAINEE MASTER`: 12 rows, 4 active. It has a "Program status" column only; the twin's master has "Set Status"
  only.
- Trainee names in the portal's lists: 4 on each hub form, the Decision Record and the handover form; level forms
  EMT 3, Advanced EMT 0, Paramedic 1. The twin alone gives 9. With the twin listed the lists stay at 4 since JI10 (7
  before).
- `12 DECISION QUEUE`: 26 rows, 0 open, 0 clinical items.
- `16 DECISIONS RAW`: 9 filings (Approved 4, Released 3, Reviewed : No Action 2), all by the Division Chief of
  Training role; no email column.
- `17 TRAINEE ARCHIVE`: 6 rows, 0 VOID.
- `19 SKILL EVIDENCE LOG`: 358 rows, 107 without a PERSON ID. The twin's `19` has 171 rows with a response id, all
  also on production, with 0 shared EVENT IDs, written a median of 1.8 seconds after production's.
- `20 SKILL VALIDATION QUEUE`: 95 rows with a trainee (71 RECORDED, 24 CANCELLED, 0 OPEN), 0 blank and 0 duplicate
  REQUEST IDs; one RECORDED row alone at row 2085. The twin's `20` has 7 OPEN rows, on the twin only.
- `21 SKILL SIGN-OFF LOG`: 68 sign-offs; 1 of them was written by the portal.
- HOME tiles on the 2026-12-03 export: Active trainees 10, Needs action 13, Open decisions 0 (11, 13 and 0 on
  2026-12-02).
- ACTIVE cells: all 64 (23 on `22 FTO ROSTER`, 41 on `90 PERSON REGISTRY`) are plain Y or N, so they read the same
  in every reading.
- Identity checks on the 13:20 export: 4 active names, 0 found only in another book, 0 urgent concerns for a name on
  no master, 1 open urgent concern in the Medical Director's list (a name on the archive), Decide badge 0.
- One trainee name (three words) on `02` matches nothing on the master, archive or registry.
- 0 names with the letter "Â" on the master, the archive or `12`.
- OPS-2: 742 notices went to the test inbox between 2026-07-29 and 2026-11-22.
- The twin's form triggers: its `19` rows with a response id are all from August 2026; its `18 SYSTEM LOG` has a
  form-trigger row on 2026-10-25, seconds after production received the one handover-card response. Whether its
  triggers are still installed is BLOCKED (live editor only).

## PII hash scans

- The scan collects names and email addresses from the person columns of a production export and reports only how
  many of them appear in each scanned file. It never prints them.
- At `3a60130`, every production identifier found in the integration tree was already in the pushed `54f36cc` tree:
  0 new identifiers. The earlier matches are generic phrases and configuration names, classified in round 8c.
- The PJ18 review's own scan had one false positive (the phrase "employee id").
- Hashes of production values are not used in these documents; they stay in the private log (DECISIONS.md).
- Final scan on `6ca45b9`: `0 production identifiers new to the repository, on all 5 read-only exports. Ten strings already in the pushed tree appear in more files: 9 known synthetic false positives and 1 two-word label that the deployed v20.7.1 Code.gs already contains`.

## Commit message wording

8 of the 165 commit messages already pushed to `claude/scems-tracker-restore-zi7ouh` (`a0d3996..54f36cc`) use a
gendered pronoun: 6 use she or her, for the Medical Director or for synthetic people, and the other 2 use his, for
synthetic people. Method: each message body from `git log`, matched as whole words. They were not rewritten, because that history is published and is not force-pushed. Messages
not yet pushed were reworded before the push, with role wording. The old and new hashes:

Two unpushed messages used a pronoun for a person: the commits now pushed as `c91f0e0` (portal P11) and `0a2847d`
(portal PR3). They now use role wording. Rewording re-created 121 of the 184 unpushed commits with the same trees,
authors and dates, signed as before; the other 63 kept their hashes. Every commit hash in these documents is the
pushed one. Two pushed-range messages still contain these words only to name them, in describing the wording cleanup.
