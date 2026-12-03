# Acceptance checks

This file holds the acceptance results for the restoration: check -1 (reconciliation preview), check 0 (release
safety) and checks 1 to 15. The final table is for the code at `6ca45b9` (tracker v20.8.0 build
`615507e8`, portal-2.12.0 build `b7fd621a`). The earlier results are kept below as history.

## Result words

- **PASS (staging):** passed in the staging emulator, with stubs and synthetic data.
- **PASS (read-only):** passed against read-only production exports (counts only).
- **FAIL:** a defect or an open owner action stops the check. The evidence names it.
- **BLOCKED:** the check needs something the repair agents do not have: live Apps Script, a production role, or
  credentials. Nothing was tried on production.

A check can have parts with different results, for example "PASS (staging); live part BLOCKED".

## Environments

- **Staging:** Node with the staging emulator (`staging/`), which runs the real portal code over a synthetic workbook.
  Playwright drives it in Chromium on three profiles: desktop 1366 x 900, iPad (gen 7) and iPhone 13. The one-file
  demo is checked on the desktop and iPhone 13 profiles only. Safari and Firefox were not tried. All people and data
  are synthetic.
- **Stubs:** the test harnesses in `test/`, which run the real `Code.gs` and portal files with stubbed Google
  services. Suite on the final commit: `97 files, 10,417 assertions passed, 0 failed`.
- **Read-only production exports:** spreadsheet exports of the production tracker and of the old copy (the twin),
  taken on 2026-12-02 and at 13:20 UTC on 2026-12-03. They are used for counts only. See [EVIDENCE.md](EVIDENCE.md).
- **Live:** none. Nothing is deployed, and production is untouched except the owner's own restore.

## Results on the final commit

Code: `6ca45b9` on `claude/scems-tracker-restore-zi7ouh` (tracker v20.8.0 build `615507e8`, portal-2.12.0 build
`b7fd621a`). Suite: 97 files, 10,417 assertions passed, 0 failed. Walkthrough: 1,229 checks on desktop, iPad (gen 7) and iPhone 13 sizes, 0 failed, 0 console errors, 384 screenshots; 315 outside requests blocked.

**How these results were reached.** Phase 3b (independent verifiers, a critic and refuters) rated every check on
`54f36cc`. Every Phase 3b failure and refuter finding was then fixed in the post-3b rounds (DEFECTS.md sections 3.7
and 3.8), and every round was checked by an independent adversarial delta review whose findings a separate skeptic
tried to refute. The results below combine those reviews with the lead's own re-runs on the final commit (suite,
walkthrough, release-key parity, PII scan, read-only production counts). **The planned final independent
re-verification of the whole table on the final commit (Phase 3c) did not run: the repair agents hit the account's
usage limit on 2026-12-03, before it started. It is BLOCKED until the limit resets (2026-12-05 08:00 UTC).** No result
below was produced by weakening a test, simulating a role, or touching production.

| Check | Result | Environment | Evidence | Open parts |
| --- | --- | --- | --- | --- |
| -1 Reconciliation preview | PASS (stubs; read-only) | Stubs; read-only exports | `reconciliationPreviewV20_8()` against an independent recount; `test/tracker-post3b-tr.test.js` (TR8, TR19, TR22, TR31); the Phase 3b refuter's finding (the portal's count of waiting responses) fixed by ID-PR2 and ID-JI6 and reviewed | Running it on the live tracker: after the paste (owner action 13). Live: BLOCKED |
| 0 Release safety | PASS (stubs, simulated clock) | Stubs; staging | `test/tracker-clock-refusal.test.js` (170 assertions: liveness, rollback, refusals; TR13, TR21, TR26, TR28 to TR30, TR37 to TR39, TR42, TR43, TR47); no trigger, mail or destructive setup function runs on paste; staging sends no mail (captured); RELEASE.md steps 0 to 6 | Residuals RT-24 to RT-29 (DEFECTS.md 3.8), including R-TR47b; the paste itself: BLOCKED (live) |
| 1 App opens its data source | PASS (staging) | Staging; stubs | Walkthrough `book-trashed-*`, `book-no-master-*`, `book-not-tracker-*`, `book-unavailable-*`; an unreadable, trashed, unconfigured or wrong book is an error, never zeros (ID-PR1, ID-JI5) | The live Drive-trash screen: BLOCKED |
| 2 Authorisation in both projects | PASS (stubs) for the coded rules | Stubs | `test/tracker-web-surface.test.js` (34), `test/portal-owner-gate.test.js`; every grant and refusal on the RECORD path is logged (TR-A1, TR-A2) | Owner decisions P56 and P57 open (deployed behaviour kept); tracker web app deployment settings (owner action 10); live roles: BLOCKED |
| 3 Records correctly associated | PASS (stubs; read-only counts) | Stubs; read-only exports | Rule K1 everywhere (ID-I1 to ID-I3); `test/portal-joint-ident.test.js`; production: 4 active names, 0 found only in another book (twin not listed) | Production items the build cannot associate (owner action 21: 1 unmatched name, archive-only rows); P68 decides whether the old copy is read |
| 4 Writes reach their destination | PASS (stubs; staging) | Stubs; staging | `test/tracker-queue-lock.test.js` (TR34, TR41, TR46, TR49); `tracker-post3b-tr` (TR27, TR34, TR35, TR40, TR44); the portal's sign-off write in `test/portal-safety.test.js` (168: PJ31 to PJ35); walkthrough write steps | P71: the portal/tracker cross-project race is narrowed, not closed; residuals RP-21 to RP-27 (the portal's NOT-closed answers in that race); live: BLOCKED |
| 5 No lost or duplicate records | PASS (stubs) for new records | Stubs; read-only exports | Portal write locks (ID-I4); a duplicate REQUEST ID is refused before anything is written (TR36, PJ33); Settle tests (JI7 to JI9); production tab 20: 0 duplicate or blank REQUEST IDs | Historical duplicates already on `03` (P3B-4): a reconciliation preview is ready; no automatic correction (owner action 13) |
| 6 Skills match the evidence | PASS (stubs); **production FAIL until the approved rebuild** | Stubs; read-only exports | Matrix computed from `19` and `21` with catalog minimums and holds kept (TR-TN6); `previewSkillMatrixRebuildV20_8` on the production structure: 196 to 253 rows, holds 18 of 18, sign-offs 31 of 31 kept | The production matrix is stale and shows 0 READY rows until the governed rebuild (owner action 13) |
| 7 Urgent concerns | PASS (staging; stubs) | Staging; stubs | Rule U parity between the portal and the tracker; JI15 to JI18, JI21; walkthrough `md-urgent-cases-still-listed`, `md-sees-open-case`; the Division's Decide tab lists open urgent concerns on no master | Production holds one open urgent concern (2026-07-13) for the Division and the Medical Director to settle |
| 8 Medical Director workflow | PASS (staging) | Staging (3 devices) | Walkthrough `md-*` checks; demo `demo-md-*` checks; decision cards with due, overdue and breached wording; a clinical-disagreement item closes only by the Medical Director (TR-TN1) | The live "Record your decision" link and prefill: BLOCKED |
| 9 Decisions carry actor, time and evidence | PASS (stubs) | Stubs | `tracker-post3b-tr` (TR2, TR3, TR17, TR27, TR40, TR44); "Standard used" (ID-PR5); DECIDED BY PERSON ID | Owner question P69 (the editor-only "Record pending decisions" run records other deciders' drafts under the runner, with the typed name kept) |
| 10 Approval rules enforced | PASS (stubs; shared vectors) | Stubs | 91 shared release-key vectors run by both projects: `tracker-release-keys` 439 and `portal-release-keys` 547 assertions, 0 failed; D-2 (two keys for Paramedic only) tests; walkthrough `release-not-offered-without-both-keys` | Live: BLOCKED |
| 11 Dashboards reconcile | PASS (stubs) for the code | Stubs; read-only exports | TR-TN6 to TR-TN8, ID-I7, PT-U1 | Owner actions 15 (`10 TRAINING DIVISION DASH` formula edit) and 20 (shift supervisors) open |
| 12 Exports and printing | PASS (staging) | Staging | Walkthrough `report-opens-popup`, `report-no-sideways-scroll`, `report-print-button-at-least-44px`; report header and trash caution fixed (PT-U1, PT-U2) | Printing from a real browser: not tried |
| 13 Desktop and mobile | PASS (staging) | Staging, Chromium: desktop 1366 x 900, iPad (gen 7), iPhone 13 | Walkthrough: 1,229 checks on desktop, iPad (gen 7) and iPhone 13 sizes, 0 failed, 0 console errors, 384 screenshots; 315 outside requests blocked | Real phones and tablets: BLOCKED; Safari and Firefox not tried |
| 14 Production forms and history intact | PASS (read-only) | Read-only exports, 2026-12-03 13:20 UTC | Production tab 20: 95 rows (71 RECORDED, 24 CANCELLED, 0 OPEN); tab 21: 68 rows; `18 SYSTEM LOG`: 1,876 rows; nothing written by this work | Per-form response counts through the Forms API (owner action 2): BLOCKED |
| 15 Deployed URL serves the tested build | BLOCKED | Live | Nothing is deployed | Needs the approved paste and `portalPasteCheck` (owner action 18) |

**Release gates.** The code is ready for the owner's release decision, not released. Before the paste: the owner's
approval, and owner question P68 (`PORTAL_OTHER_SPREADSHEET_IDS`). After it: RELEASE.md steps 5 and 6, and owner
action 13 before the portal goes LIVE for skill approvals.

## History

### Phase 3 (independent verification of `6e95dc1`)

| Check | Result |
| --- | --- |
| -1 Reconciliation preview | PASS (read-only) |
| 0 Release safety | FAIL |
| 1 App opens its data source | PASS (staging) |
| 2 to 11 | FAIL |
| 12 Exports and printing | PASS (staging) |
| 13 Desktop and mobile | PASS (staging) |
| 14 Production forms and history intact | PASS (read-only) |
| 15 Deployed URL serves the tested build | BLOCKED |

The reasons and defect IDs are in [DEFECTS.md](DEFECTS.md) section 1. Round 8 and its cleanup fixed the defects
behind them.

### Phase 3b (independent verification of `54f36cc`)

A critic rated each check. Refuters then tried to break each check the critic rated PASS. The post-3b rounds
(DEFECTS.md sections 3.7 and 3.8) followed from both.

| Check | Critic | What the refuters and the critic found | Fixed by |
| --- | --- | --- | --- |
| -1 Reconciliation preview | PASS (staging) | Refuter: FAIL through the portal's count of waiting form responses | ID-PR2, ID-JI6 |
| 0 Release safety | PASS (staging) | Refuter: FAIL. A forged clock call could put a false "roll back" alarm on HOME; the first skills event after the paste rebuilds the matrix with no approval | TR-TR1; RELEASE.md step 5 and owner action 13 |
| 1 App opens its data source | PASS (staging) | Refuter: FAIL when the portal points at a book with no trainee master, or at another spreadsheet | ID-PR1, ID-JI5 |
| 2 Authorisation in both projects | FAIL | The RECORD checkbox path and editor-only grants were not logged | TR-A1, TR-A2; P56 and P57 open |
| 3 Records correctly associated | FAIL | Rule K1 was not applied everywhere | ID-I1 to ID-I3; owner action 21 open |
| 4 Writes reach their destination | PASS (staging) | Held. The recovery tools hid 9 lost responses | TR-TR4 |
| 5 No lost or duplicate records | FAIL | Three portal writes took no lock; historical duplicates on `03` | ID-I4; P3B-4 open |
| 6 Skills match the evidence | FAIL | Held skills showed as signed; the production matrix is stale | TR-TN6; owner action 13 open |
| 7 Urgent concerns | FAIL | Critic downgrade: the Training Division had no view of the 72-hour decision items | PT-PR3 |
| 8 Medical Director workflow | FAIL | A clinical-disagreement item could be closed by any role | TR-TN1 |
| 9 Decisions carry actor, time and evidence | PASS (staging) | Refuter: FAIL. A canned reason and a default decider; DECIDED BY copied from the typed cell; a blank "Standard used" | TR-TR2, TR-TR3, ID-PR5 |
| 10 Approval rules enforced | FAIL | The same clinical-disagreement closure | TR-TN1 |
| 11 Dashboards reconcile | FAIL | Skill views, the Settle list and the report header | TR-TN6 to TR-TN8, ID-I7, PT-U1; owner actions 15 and 20 open |
| 12 Exports and printing | FAIL | The report's "Skills signed" header and its missing trash caution | PT-U1, PT-U2 |
| 13 Desktop and mobile | PASS (staging) | Held. The walkthrough's sideways check could miss clipped content | PT-PR4, PT-PJ8 |
| 14 Production forms and history intact | PASS (read-only) | Held | |
| 15 Deployed URL serves the tested build | BLOCKED | Nothing deployed | |

Phase 3b has not been re-run as a whole since. The post-3b rounds were checked by the suite, the walkthrough and a
delta review of each round (DEFECTS.md section 3.8 and [EVIDENCE.md](EVIDENCE.md)).
