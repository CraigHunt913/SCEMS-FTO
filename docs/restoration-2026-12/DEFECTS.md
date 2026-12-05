# Defect register: SCEMS Field Training tracker restoration

Prepared 2026-12-02 for the project owner and for audit. Updated 2026-12-03 to cover repair rounds 5 to 8, the
Phase 3 independent verification, the round 8b cleanup, the Phase 3b re-verification and the post-3b fix rounds.
Updated 2026-12-05 with the release and the Phase 3c re-verification (section 3.9).
Code described: branch `claude/scems-tracker-restore-zi7ouh` at commit `6ca45b9`, which integrates the post-3b tracker, portal,
identity and joint branches (tracker v20.8.0 build `615507e8`, portal portal-2.12.0 build `b7fd621a`).
**The owner released `6ca45b9` to production on 2026-12-05** (RELEASE.md). The section 3.9 fixes (fix rounds 9 and 9b) were released by the owner later on 2026-12-05 (RELEASE-FIX.md).

---

## 1. About this register

**Scope.** This register lists the defects recorded in the Phase 1 results, in the implementation and review result
files of the eight repair rounds that followed (an independent review ran after each round), and in the Phase 3
independent verification, in the round 8b cleanup and its reviews (section 3.6), and in the Phase 3b re-verification
and the post-3b fix rounds with their reviews (sections 3.7 and 3.8), and the Phase 3c findings on the released code (section 3.9), for the Field Training tracker
and its "Field Training" portal. The repair started from the code line that was actually deployed (commit `a0d3996`,
owner decision D-1 of 2026-12-02). The last versions seen writing to production were tracker v20.7.1 and
portal-2.11.0. Facts the lead checked directly (F1 to F13) and the owner's decisions are folded in where they apply.

| Round | Name in the working files | Branches |
| --- | --- | --- |
| Phase 1 | investigation (results A, B, C, D) | none (read-only) |
| Round 1 | Phase 2 | `fix/tracker`, `fix/portal`, `fix/ui` |
| Round 2 | Phase 2b | `fix2/*` |
| Round 3 | Phase 2c | `fix3/*` |
| Round 4 | Phase 2d | `fix4/*`; integrated as `integrate/p2d` (`5adf213`) |
| Round 5 | Phase 2e | `fix5/tracker`, `fix5/portal`, `fix5/ui`; integrated as `integrate/p2e` (`0dd9c77`, which also adds release-key vectors v4) |
| Round 6 | Phase 2f | `fix6/tracker`, `fix6/portal`, `fix6/ui`; integrated as `integrate/p2f` (`642c923`) |
| Round 7 | Phase 2g | `fix7/tracker`, `fix7/ui`; integrated as `integrate/p2g` (`6e95dc1`) |
| Phase 3 | independent verification of `6e95dc1`: the 15 acceptance checks, plus check 0 (release safety) and check -1 (reconciliation preview) | none (read-only; staging, stubs and read-only production exports) |
| Round 8 | Phase 2h: first fixes, then the "round 8b" follow-ups to each review | `fix8/tracker-access`, `fix8/tracker-ops`, `fix8/release-keys`, `fix8/portal-writes`, `fix8/portal-views`; integrated as `integrate/p2h` (`8f5ad76`) |
| Round 8b cleanup | cleanup after integration, each branch with an independent review (section 3.6) | `fix8/clean-tracker` (`e6d8817` to `1f2b466`, merged as `228edf6`) and `fix8/clean-portal` (`d750e6b`, `9880a56`, `da83144`); integrated as `integrate/p2h` (`54f36cc`) |
| Phase 3b | independent re-verification of `54f36cc`: six verifiers, a critic and refuters, over the same checks as Phase 3 (section 3.7) | none (read-only; staging, stubs and read-only production exports) |
| Post-3b rounds | fixes for the Phase 3b findings, each round with an independent review (sections 3.7 and 3.8) | `fix8/post3b` (tracker), `fix8/post3b-portal`, `fix8/post3b-ident`, `fix8/post3b-joint-ident`, `fix8/post3b-joint-portal`; integrated as `integrate/p3b-final` (`6ca45b9`) |

**How the IDs map.**

| ID | Meaning | Where it comes from |
| --- | --- | --- |
| OPS-n | An operational cause of the outage, not a code defect | Phase 1 result A, the briefing and the lead's facts F1 to F13 |
| A-Dnn | A data-integrity problem found in the production workbook | Phase 1 result A |
| A-Rnn | The repair requirement Phase 1 wrote for a data problem (cited where it drove a fix) | Phase 1 result A |
| B-nn | A backend defect in the tracker or the portal server | Phase 1 result B. Harness sections B-P1 to B-P10 (portal) and B-T1 to B-T8 (tracker) |
| C-Dn | An interface defect found in the staging emulator | Phase 1 result C, which numbers them D1 to D13 |
| AC-n | A failed (or BLOCKED) acceptance check n, or one of its harness checks (for example 6.a) | Phase 1 result D, the 15-check baseline. "Phase 3 check n" means the Phase 3 re-run of check n |
| TRK-SEC | The tracker's own web app exposed its functions | Found during round 1 |
| UI-GAP-n | Missing save and loading states on the page | Found during round 1 |
| REVr-Xn | Finding n of the independent review after round r (r = 1 to 7). X is T (tracker), P (portal server), U (page) or D (docs) | Review result files |
| REV8-Xn, REV8-XRn, REV8-XSn | Round 8 had five review streams. X is A (tracker access), O (tracker operations), K (release keys), W (portal writes) or V (portal views). Xn is finding n of the first review, XRn finding n of the re-review of the round-8b fix, and XSn finding n of a second re-review (operations only). REV8-AWn is finding n of a separate workflow review of stream A | Round 8 review files |
| P3-Dn | Defect n of the Phase 3 independent verification, numbered in the order of the Phase 3 critic's list (D1 to D17) | Phase 3 critic |
| P3-On | Another observation a Phase 3 verifier recorded that is not in the critic's defect list | Phase 3 verifier reports |
| CT-Tn, CT-Fn, CT-Rn | Tracker cleanup: item Tn of the cleanup list, and the fixes for finding Fn of its review and Rn of its re-review | Tracker cleanup result and review files |
| CP-Pn, CP-Fn | Portal cleanup: item Pn of the cleanup list, and the fix for finding Fn of its review | Portal cleanup result and review files |
| P3B-n | A Phase 3b finding that needs its own entry: a production state, an owner step or a defect no fix item covers | Phase 3b verifiers, critic and refuters (section 3.7) |
| TR-x | Tracker post-3b fix. x is the item's ID in the tracker result file, written without its inner hyphen: A1 to A3, R5, TN1 to TN9 (T-N1 to T-N9) and TR1 to TR49 | `fix8/post3b` result file and its three reviews |
| PT-x | Portal post-3b fix. x is the item's ID in the portal result files: P11, R1, R3, I6, S1 to S4, U1 to U4 (with U1a, U1b, U3a, U4a-d, I6R1a), PR3, PR4 and PJ1 to PJ36 | `fix8/post3b-portal` and `fix8/post3b-joint-portal` result files and their reviews |
| ID-x | Identity and locks post-3b fix. x is the item's ID in the identity result files, without its inner hyphen: I1 to I5, I7, I8, PR1, PR2, PR5, ID1 to ID3 (ID-1 to ID-3), L1 to L3, N1 to N4 and JI1 to JI29 | `fix8/post3b-ident` and `fix8/post3b-joint-ident` result files and their reviews |
| REL-V3, HYG-n | Grouped items: release-key edge cases settled by vectors v3, and public-repository hygiene | Reviews from rounds 3 and 4 |
| F1 to F13 | Facts the lead checked directly, with evidence | Lead's facts file |
| Q2 to Q8, Q10, P1 to P71 | Open policy questions (Q: the lead's decision log and contract; P: this register) | Section 4.2 |

When a review finding only reopened an existing defect, it appears inside that defect's entry rather than as an
entry of its own.

**Shared rules for round 8.** The lead set shared rules that the tracker and the portal must implement the same way:
U (urgent concern open or closed), S (trainee shift for supervisors), V (sign-off row identity), W (write
idempotency), G (evidence gate), K1 and K2 (release keys: duplicate trainee rows and the Medical Director on record),
B (build hash) and DECIDED BY PERSON ID. Each is summarised in plain words in the entry that depends on it. For the
cleanup the lead added five notes: what a word is for rule U, which registry rows count for DECIDED BY PERSON ID, a
write guard for a PROGRAM STATUS in doubt, how ACTIVE cells grant roles, and how an override is recognised
(section 3.6). For Phase 3b the lead added: rule K1 wherever a name picks a master row, FTO scope only through that
row, evidence ownership by PERSON ID, the portal lock on three more writes, and a stricter ACTIVE cell reading
(section 3.7).

**Environments.**
- *Production, read-only.* The investigation used xlsx exports of the live workbook plus Drive metadata and revision
  history. A second export was taken after the restore on 2026-12-02 (F2). The exports hold personnel data. This
  register refers to records by tab, row number, counts and the 8-hex hashes the working files use. Repair agents
  made no production writes.
- *Staging emulator.* A local emulation of Apps Script runs the unmodified portal server code and page. Spreadsheets,
  properties, cache and locks are emulated, and mail is captured, never sent. Playwright drives it at desktop, iPad
  and iPhone 13 sizes. All people in it are synthetic, and any attempt to open a production file is recorded as a
  "tripwire".
- *Stub tests.* The repository suite (`test/*.test.js`) evaluates the real `.gs` files against stand-ins for
  Google's services.
- *Live Apps Script: BLOCKED.* `script.google.com` cannot be reached from the repair environment. The repair team
  could therefore not observe the deployed code, installed triggers, script properties, the executions log,
  web-app deployment settings, live sign-in identity or real form structure. No result in this register proves
  live Google behaviour.

**Evidence words.** VERIFIED means seen directly. INFERRED means reasoned from code or data. BLOCKED means it could
not be reached from the repair environment.

**Status values.**
- *Fixed and verified in staging.* A regression test failed before the fix and passes after it on the integrated
  build, and an independent reviewer confirmed it. Where a screen is involved, the staging walkthrough also passes.
  This is not proof of live behaviour.
- *Fixed, live behaviour BLOCKED.* As above, but whether the fix is correct depends on a Google behaviour the
  emulator cannot reproduce, such as sign-in identity, trigger events, Drive trash state, lock contention or real
  forms.
- *Fixed, review pending.* A regression test fails before the fix and passes after it on the integrated build, but no
  independent review of that fix is recorded yet.
- *Fixed and verified in staging; delta review running.* A fix for a finding that an independent review confirmed.
  Its regression test fails before the fix and passes after it on the integrated build. The independent review of
  this last change (the delta review) has not reported yet. Used for the round 4 fixes that have landed: the
  tracker's TR-TR21 to TR-TR26, marked "(stubs and simulated clock)" because they were tested only there, and
  identity's ID-JI7 to ID-JI9. When the delta review reports, the entry becomes "Fixed and verified in staging" or
  takes the review's follow-ups.
- *Fix in progress (round 4).* An independent review confirmed the defect, and its fix is being made in round 4. The
  entry gives the commit and test when the fix lands.
- *Residual.* The main defect is fixed as above, but a reviewer recorded a remaining case. The remaining case is
  not fixed unless the entry says so.
- *Not fixed*, with the reason.
- *Policy question.* The conservative option is implemented until someone answers.
- *Production action required.* A human step on the live system.

**State of the integrated build at `6ca45b9`.**
- 97 of 97 test files pass: 10,417 assertions, 0 failed. Earlier points on the same branch:
  - `3a60130` passed 95 of 95 files (9,723 assertions, 0 failed).
  - `8554441`, with the round 4 identity fixes, passed 95 of 95 (9,753 assertions, 0 failed).
  - `415fa85`, with the round 4 tracker fixes, passed 95 of 95 (9,805 assertions, 0 failed).
  - Every later merge, with its suite and walkthrough, is listed in EVIDENCE.md, "Integration history".
- `node tools/build-tracker.js --check` and `node tools/build-one-file.js --check` report both builds up to date:
  tracker `615507e8` and portal `b7fd621a`. These hashes belong to `6ca45b9`. If the final
  commit changes, read the hashes again from that commit.
- Staging walkthrough at `6ca45b9`: 1,229 checks on desktop, iPad and iPhone 13 sizes, 0 failed, 0
  console errors, 384 screenshots; 315 requests to outside hosts were blocked by the harness,
  so no real Google service was reached.
- On the branches before integration (fixers' runs):
  - Tracker `fix8/post3b`: 79 of 79 test files at `5c37e74`, and 79 of 79 (7,705 assertions, 0 failed) at
    `b5b4f20` (build `4de2e08e`).
  - Portal `fix8/post3b-portal`: 80 files, 8,148 assertions, and a walkthrough of 859 checks, 0 failed.
  - Identity `fix8/post3b-ident`: 85 files, 9,339 assertions, and a walkthrough of 1,060 checks, 0 failed.
  - Joint identity: 95 files, 11,807 assertions counting both portal builds, and a walkthrough of 1,135 checks, 0
    failed; after JI9, 1,135 checks, 0 failed and 0 console errors.
  - Joint portal: 94 files, 9,544 assertions, and a walkthrough of 1,150 checks, 0 failed.
- Release keys: the vectors file (`test/fixtures/release-key-vectors.json`, v5, 91 vectors) is unchanged since
  `54f36cc`. At `3a60130` and `8554441` the tracker and portal release-key tests print 439 and 547 assertions passed,
  as at `54f36cc`. No new cross-project parity run is recorded for the post-3b builds. The last one was at
  `54f36cc`: 36,546 evaluations, 0 errors and 0 differences.
- The previous integration, `54f36cc`, passed 75 of 75 test files (7,279 assertions) with tracker build `c891508e`,
  portal build `4fb98e47` and a walkthrough of 784 checks, 0 failed. Phase 3b verified it. Earlier states are
  described in the version of this register dated 2026-12-03 for `54f36cc`.
- Both version strings are unchanged (tracker v20.8.0, portal-2.12.0). Only the build hashes tell the builds apart
  (P3-D16). These hashes are all out of date:
  - `c891508e` and `4fb98e47` (`54f36cc`);
  - `a7fd1620`, the portal hash the Phase 3 critic recorded, which belongs to `6e95dc1`;
  - `4ba78e1b` (`136a3a0`) and `22d56561` (`5c37e74`), from the tracker branch.

**Phase 3 independent verification of `6e95dc1`.** Six verifiers and a critic re-ran the 15 acceptance checks, plus
check 0 (release safety: does deploying this build harm the restored book?) and check -1 (reconciliation preview).
They used stubs, the staging emulator and the read-only exports; nothing was live. The critic's ratings:

| Check | Phase 3 result | Main reason (defect IDs) |
| --- | --- | --- |
| -1 Reconciliation preview | PASS | Every preview count matched an independent recount; the previews write nothing |
| 0 Release safety | FAIL | FR30 rows could widen the evaluation tab from 35 to 92 columns (P3-D4); a truncation alert reached a real person in TEST mode (P3-D7); deploying the portal before the matrix rebuild opens the gate on 36 rows (P3-D3); the registry title escalation (P3-D1) |
| 1 App opens its data source | PASS (staging) | |
| 2 Authorisation in both projects | FAIL | The Medical Director and the Chiefs reach Division actions (P3-D1); editor-only refusals missing from `93 ACCESS LOG` (P3-D13) |
| 3 Records correctly associated | FAIL | Wrong-row sign-off (P3-D2); the 3 archived trainees and the 1 unmatched name could not be reached (F12) |
| 4 Writes reach their destination | FAIL | FR30 classified as an evaluation (P3-D4) |
| 5 No lost or duplicate records | FAIL | Replays duplicated reflections, coaching notes and acknowledgements (P3-D8) |
| 6 Skills match the evidence | FAIL | 45 count mismatches, 57 missing rows, 36 inconsistent readiness cells; the gate opens on stale counts (AC-6, P3-D3) |
| 7 Urgent concerns | FAIL | Three different "open" rules (P3-D9); TEST-mode leak (P3-D7) |
| 8 Medical Director workflow | FAIL | The MD key rests on a typed name and a self-chosen role (P3-D6); no in-portal MD decision (B-09) |
| 9 Decisions carry actor, time and evidence | FAIL | No identity tier; PERSON ID held an email; wrong row (AC-9, P3-D2) |
| 10 Approval rules enforced | FAIL | Duplicate master name fails open (P3-D5); 10.t2 (P3-D6) |
| 11 Dashboards reconcile | FAIL | HOME counted a cleared trainee (P3-D15); supervisors saw 0 trainees (P3-D10) |
| 12 Exports and printing | PASS (staging) | |
| 13 Desktop and mobile | PASS (staging) | Cosmetic notes only (P3-O5) |
| 14 Production forms and history intact | PASS (read-only) | All 9 forms exist; at risk: the backups in the trash (OPS-5) |
| 15 Deployed URL serves the tested build | BLOCKED | Live not reachable; the version string is the same for four builds (P3-D16) |

The verifier for checks 8 and 9 rated both PASS. The critic re-ran that verifier's scripts, rated both FAIL for the
reasons above, and recorded that a verifier PASS on either counts as downgraded. This register follows the critic.
Round 8 then addressed the critic's 17 defects; the P3-Dn entries in section 3 say how, and what is left. The round 8b
cleanup addressed three of the verifiers' other observations (P3-O1 to P3-O3).

**Phase 3b re-verification of `54f36cc`.** Six verifiers, a critic and refuters re-ran the same checks on `54f36cc`
(section 3.7 gives the ratings). The post-3b rounds then addressed what they found. Neither Phase 3 nor Phase 3b has
been re-run on `6ca45b9`.

**Owner decisions already taken.**
- D-1: base the repair on the deployed line.
- D-2 ("Just paramedics"): the two-key release (Division Chief of Training plus Medical Director) applies to
  Paramedic only. Advanced EMT and EMT are released on the Training Division key alone.

---

## 2. Operational causes of the outage

These are not code defects, but they are why the system stopped and why nobody was alerted.

#### OPS-1: The production workbook was moved to the Drive trash (A-D01)
Severity: Critical · Workflow: everything (scheduled jobs, intake, portal) · **Status: Restored (VERIFIED); daily job seen running on 2026-12-03; Production action required (confirm the other jobs)**
- **What happened:** the production workbook (`1YL-9Er9…`, "SCEMS Field Training Tracker Master") was trashed by hand; its last revision is 2026-11-22 15:11 UTC, and no code in any branch calls `setTrashed`.
- **Jobs stopped (VERIFIED):** the daily jobs last ran 2026-11-22 07:34 local (12:34 UTC) and the Monday batch on 2026-11-16; `18 SYSTEM LOG` has no rows from 2026-11-23 to 2026-12-02.
- **Effect:** alerts, the HOME and analytics refresh, and form intake all stopped. Drive permanently deletes a trashed file, with its bound script and triggers, about 30 days after trashing (around 2026-12-22).
- **Restore (VERIFIED, F1):** a human operator restored the workbook on 2026-12-02. Drive metadata at about 19:39 UTC showed it no longer trashed; earlier checks that day showed it trashed. The first attempt restored the wrong file (OPS-4). Agents did not untrash anything.
- **Data after the restore (VERIFIED, F2):** a read-only export after the restore matches the morning export cell for cell: 59 tabs, same order, 0 cells differ.
- **Jobs running again (VERIFIED, counts only):** on 2026-12-03 the daily job ran at 12:34 UTC, still on v20.7.1 and in TEST mode. The workbook got its first revision since 2026-11-22, and `18 SYSTEM LOG` went from 1,872 to 1,879 rows: 5 notices routed to the test inbox, ANALYTICS RECOMPUTED and HOME COUNTERS RECONCILED. Still open: the runs in Executions, the Monday batch on 2026-12-07 and `monthlySnapshot` on 2027-01-01 (section 4.1, action 1). The last submission in the workbook is from 2026-11-11; responses held in the forms after that date, and what the final 15:11 UTC revision changed, are BLOCKED.

#### OPS-2: Outbound alerts in TEST delivery mode since 2026-08-13 (A-D02)
Severity: High · Workflow: alerts, digests, status cards · **Status: Policy question; Production action required**
- **Observed:** every alert since 2026-08-13 was logged "MAIL ROUTED TO TEST INBOX"; the last real "MAIL SENT" was on 2026-08-06.
- **Count:** 742 alerts went to the test inbox between 2026-07-29 and 2026-11-22: 10 urgent-concern alerts, 100 "Open Urgent Concerns Past 7 Days" reminders, 12 "Decision Required (72h)" notices and 1 Paramedic-release ACTION REQUIRED.
- **Background:** GO LIVE was logged three times between 2026-07-31 and 2026-08-03. With no stored flag, the code defaults to TEST. The portal is a separate matter: its own audit shows it switched to LIVE (OPS-7).
- **Repair (visibility only):** the health check and the HOME status line now show the mode (A-R10). The code reports the mode and never changes it. Leadership decides whether to go LIVE.
- **Exception found in Phase 3:** one alert path ignored TEST mode and could reach a real person (P3-D7, fixed in round 8).

#### OPS-3: A twin workbook runs its own scheduled jobs
Severity: not rated · Workflow: estate, intake, alerts · **Status: Production action required (owner decision)**
- **Observed (VERIFIED, F4):** an older copy (`1q7On…`, "SCEMS_Field_Training_Tracker_Master") has its own scheduled jobs. Its `18 SYSTEM LOG` has 1,142 dated rows up to 2026-11-22 07:10 local, with daily ANALYTICS RECOMPUTED and HOME COUNTERS RECONCILED rows and 3 MAIL ROUTED TO TEST INBOX rows per day: 258 test-inbox mails since 2026-10-01. Its revision history shows daily job edits (about 11:10 and 12:10 UTC) up to 2026-11-22. It has no form data after 2026-08-13.
- **Trash state (VERIFIED):** it was trashed until the first restore attempt took it out of the trash (OPS-4). On 2026-12-03 it was still not trashed, last modified 2026-11-22 (Phase 3 check 14).
- **Link to production:** the shift-evaluation form was linked to it until it was relinked to production on 2026-08-14 (log entry "EVAL FORM RELINKED"). The tracker code names the twin only in health warnings.
- **Risk:** its data is stale, and now that it is out of the trash its jobs may run alongside production (INFERRED). While TEST mode holds, its mail goes to the test inbox; what it would send in LIVE mode, and what its resumed jobs write, are unassessed (BLOCKED: no Apps Script access; no Phase 3 verifier assessed it).
- **Decision needed:** the owner decides whether to re-trash it or disable its triggers (section 4.1, action 4).

#### OPS-4: The first restore brought back the wrong workbook
Severity: not rated · Workflow: estate · **Status: Resolved by the second restore (VERIFIED); recorded for audit**
- **Observed (VERIFIED, F3):** the first "restore" took the twin (`1q7On…`) out of the trash; the production workbook stayed in the trash until a second restore. Drive metadata before and after shows both changes.
- **Why it matters:** the two files have near-identical names. Anyone restoring or relinking by name can pick the wrong one. The consequence here is OPS-3: the twin is live again.

#### OPS-5: The monthly backups are in the Drive trash
Severity: not rated · Workflow: backup and recovery · **Status: Production action required**
- **Observed (VERIFIED, F5):** the monthly backup files for 2026-09-01, 2026-10-01 and 2026-11-01 are in the Drive trash. Their folder is not trashed. Drive deletes trashed files after about 30 days, so the oldest is at risk first.
- **Also:** no December backup is evidenced (Phase 3 check 14), and no full backup package after 2026-08-18 (A-D19). The backup jobs were never exercised in staging: `monthlySnapshot` fails there because outside fetches are blocked (BLOCKED).
- **Next step:** the owner restores the three files from the trash and confirms the next monthly backup runs (section 4.1, action 16). Agents must not untrash them.

#### OPS-6: The source repository is public
Severity: not rated · Workflow: public repository, personnel data · **Status: Production action required; Policy question**
- **Observed (VERIFIED, F7):** the GitHub repository is public. The tracker's routing configuration still holds staff names and email addresses (left unchanged by instruction, HYG-3). Names removed from tests, designs and documents in rounds 4 and 5 remain in the git history.
- **Next step:** the owner decides whether to make the repository private, and how to handle the history (section 4.1, action 19).

#### OPS-7: The portal kept serving frozen data while the tracker's jobs had stopped
Severity: not rated · Workflow: every portal screen · **Status: INFERRED; live behaviour BLOCKED; portal code fixed in round 1 (B-03)**
- **Observed (VERIFIED, F6):** the deployed portal (portal-2.11.0) ran against production: `PORTAL AUDIT` shows "MODE PRODUCTION -> LIVE" on 2026-08-20 and 2026-08-29, and rows stamped portal-2.11.0. The newest version stamp, portal-2.11.0, is on rows from 2026-09-04 to 2026-09-11 (Phase 3 check 15).
- **Owner's report (F13):** the portal still showed every trainee during the outage.
- **Explanation (INFERRED, F13):** Apps Script can open a trashed file by its id. So the portal kept reading the trashed workbook's frozen data, with no warning, while the tracker's own jobs had stopped and there were no revisions after 2026-11-22 15:11 UTC. Whether the live portal did this is BLOCKED.
- **Repair:** the repaired portal checks the Drive trash and shows a blocking screen (B-03). It does not yet do so for any second workbook it merges (P3-D11).

---

## 3. Defects by workflow

### 3.1 Access and permissions

#### B-01: Editor-only portal tools could be run by any signed-in visitor
Severity: Critical · Workflow: portal server-side authorisation · **Status: Fixed, live behaviour BLOCKED**
- **Observed:** a visitor with no role could call the portal's editor-only tools, among them the mode switch, link replacement, retargeting, role switching and the undo, rename and retire tools. Phase 1's static scan listed about 45 public functions with no role check and no mode gate; the fix gates all 73 public functions the page does not call. Chained together, the tools made the visitor Training Division on LIVE production, able to write a permanent sign-off.
- **Reproduced:** B harness sections B-P2 and B-P3 (stubs), plus a static scan. The manifest declares that the app runs as the deploying user and that anyone may access it; the live deployment is BLOCKED.
- **Root cause:** Apps Script exposes every top-level function without a trailing underscore. None of these checked the caller, and the app runs as the owner.
- **Repair:** round 1, `eaf6925` "fix(portal): editor tools refuse anyone but the owner in the editor (B-01)". `requireOwnerRunV1_()` is the first statement of all 73 tools; the 24 web actions still check the role on the server.
- **Verification:** `test/portal-owner-gate.test.js` calls all 73 tools as Division, no-role and unnamed visitors and checks that the escalation chain is refused. It had 10 failures before the fix and passes after; the round-1 reviewer confirmed this with a static reachability scan.

#### TRK-SEC: The tracker's own web app exposed its functions to visitors
Severity: High (round-1 review) · Workflow: tracker authorisation · **Status: Fixed, live behaviour BLOCKED**
- **Observed:** any page the tracker's `doGet` serves exposes its public functions. An unnamed visitor resolved to the owner, so every role gate passed, and about 50 destructive runners had no gate at all.
- **Round-1 review (REV1-T1):** 69 more side-effect functions were still open: send mail to any address in LIVE mode, append rows to RAW tabs, close decision-queue items under a role the caller chose, and read any tab.
- **Root cause:** `identityV20_2_` fell through to the owner's identity, and internal helpers were public.
- **Repair:** round 1, `830a5c2`: identity tiers apply only in the spreadsheet UI or a genuine trigger. Round 2, `6fdcf7c` "every public function is a verified entry point": helpers made private, clock jobs check the trigger id, form and edit handlers require a genuine event, and all 163 public functions are classified.
- **Verification:** `test/tracker-web-surface.test.js` fails on any unclassified function; it failed before and passes after. The round-2 reviewer fuzzed all 163 functions as an unnamed visitor: 0 leaks, against 23 leaking functions on the base.
- **Round 8 (page file):** the tracker `doGet` served a blank page when its page file was missing. Round 8, `8dec475`, and round 8b, `2918511` (review finding REV8-A5): it now says whether the page file is missing, empty or could not be loaded, and logs the problem at most once every 10 minutes. Verified by `test/tracker-access-doget.test.js` (21/21; 9 checks fail on `8dec475`); the re-review accepted it. Information from the re-review: an anonymous visitor's load can now write one log row when the file cannot be read; the workflow review (REV8-AW4) noted that this relaxed an existing assertion without saying so.
- **Still open:** role-gated flows still run for a signed-in visitor whose role permits them (see P3-D1 for the Division title). The HTML the tracker `doGet` serves is not in the repository (BLOCKED; also listed by the Phase 3 critic). Retiring this web app is a policy question.

#### REV2-T3: A scheduled job that refused its own trigger did so silently
Severity: Low · Workflow: scheduled jobs · **Status: Fixed, live behaviour BLOCKED**
- **Observed:** since TRK-SEC, a clock job runs only if the live event's trigger id matches its trigger. If that match fails live, every run is refused, and the only trace was a WARN row that nothing reads.
- **Repair:** round 3, `51c8973` "a scheduled job that refuses its own trigger is reported": an ERROR "CLOCK JOB REFUSED" row, a health-check BLOCKER and a HOME status line that leads with it. No mail is sent.
- **Verification:** `test/tracker-clock-refusal.test.js` had 10 of 20 checks failing before and passes 20/20 after; the reviewer verified it. Whether the live event carries a matching trigger id is BLOCKED, hence the check the morning after deploy (section 4.1, action 9).
- **Round 5 (advice):** the messages told the operator to recreate the triggers, which would not help if the new code itself refuses them. Round 5, `cb5d9a3`: the CLOCK JOB REFUSED row, the HOME line and the health check now say "Roll back to the previous Code.gs (see the release notes) and report it". `tracker-clock-refusal` passes 20/20; the round-5 reviewer verified it. The release notes must therefore give the rollback steps (section 4.1, action 9).

#### B-11: An unset portal mode unlocked writes against any target
Severity: High · Workflow: portal configuration · **Status: Fixed and verified in staging**
- **Observed:** with `PORTAL_MODE` deleted, the mode defaulted to STAGING. That unlocked writes and staging-only tools (role switching, overwriting the row-5 email cells) against whatever book was configured, production included.
- **Reproduced:** B harness section B-P8.
- **Root cause:** `modeV1_` fell back to STAGING, and `isPracticeV1_` trusted the mode alone.
- **Repair:** round 1, `b351d9e` "unset mode is read only; STAGING never touches production forms". An unset mode is read-only PRODUCTION, STAGING writes only to the remembered sandbox, and `goLive` refuses an unset mode or a sandbox target.
- **Verification:** `test/portal-safety.test.js` sections B-11 and B-11 (2b) failed before and pass after; B-P8 passes, and the reviewer verified it.

#### REV1-P7: The page offered write buttons the server would refuse
Severity: Low · Workflow: portal page and mode · **Status: Fixed and verified in staging**
- **Observed:** after B-11, STAGING pointed away from the sandbox is read-only, but the page decided from the mode name and still showed Decide and the tools. `goReadOnly` still spoke of the "practice spreadsheet".
- **Repair:** round 2, `8153158`: the server sends `mayWrite`, and `goReadOnly` checks the sandbox. Round 2, `42fad03`: the page's `canWrite()` uses `mayWrite`, and its read-only hints say the server is not accepting writes.
- **Verification:** `portal-safety` B-11 (2b) and `test/portal-ui-maywrite.test.js` (11 of 29 checks failed on the old page) pass, as does the walkthrough step `staging-not-on-sandbox`; the reviewer verified it.

#### C-D1: Staging actions rewrote the production forms' dropdown lists
Severity: High · Workflow: Division add trainee/FTO, release, close and retire in STAGING · **Status: Fixed and verified in staging**
- **Observed:** in the sandbox, Add trainee, Add FTO and release opened all 8 production Google Forms (24 tripwires per device pass). The code would then have replaced the forms' Trainee and FTO lists with invented names; that write is INFERRED from code, because the forms are unreachable.
- **Reproduced:** staging walkthrough checks `add-trainee-does-not-reach-production-forms` and `add-fto-does-not-reach-production-forms`.
- **Root cause:** `syncRegisteredFormChoicesV1_` had no mode guard.
- **Repair:** round 1, `b351d9e`: the form refresh runs only in LIVE mode against a non-sandbox book.
- **Verification:** in `portal-safety` D1, `FormApp.openById` was called 32 times on the base and 0 times after. The integrated walkthrough has 0 tripwires, and the reviewer verified it.

#### P3-D1: A registry title made the Medical Director and the Chiefs Training Division
Severity: High (Phase 3) · Workflow: tracker authorisation · **Status: Fixed and verified in staging; live identity BLOCKED; Policy questions P21 to P24**
- **Observed:** any `90 PERSON REGISTRY` row whose ROLE text contained "chief", "director" or "leader" got the Training Division role, and ACTIVE was not checked. In production the Medical Director's and two Chiefs' configured addresses sit on LEADER rows with such titles. So the Medical Director could advance, close, change the delivery mode (go LIVE), run a backup and protect record tabs, and the Chiefs got every Division action. Pre-existing: the deployed line has the same code.
- **Reproduced:** Phase 3 check 2, critic script `c2-md-control`: with ROLE "Medical Director", CHANGE DELIVERY MODE (to LIVE), ADVANCE, CLOSE and RUN BACKUP were granted; with a blank ROLE, all were refused.
- **Root cause:** `resolveAuthorizedActorV20_1_` matched the free-text title with a broad pattern.
- **Repair:** round 8, `d8ee909` (`registryTitleIsDivisionV20_8_`). Round 8b, `639511a` (review findings REV8-A1 to REV8-A4): only an active LEADER row titled "Division Chief of Training", after normalisation, is Training Division; ACTIVE "N" or "No" in any case is inactive; the title normaliser also strips U+00C2 and U+2060.
- **Verification:** `test/tracker-access-roles.test.js` 30/30 (11 checks fail on the round-8 commit `8dec475`). The Phase 3 scripts re-run on the fixed branch: the Medical Director's CHANGE DELIVERY MODE, ADVANCE, CLOSE and BACKUP are refused (mode unchanged) and WORK QUEUE is still granted (P3-D12); `c2-tracker` refuses 1,718 of 1,718 calls that must be refused, with 0 of 486 menu differences. On the production registry (hashed, booleans only) only the Medical Director's and the Assistant Chief's configured addresses lose Training Division. The re-review (ACCEPT) found all 7 review findings resolved.
- **Review findings and how they ended:** REV8-A1 (medium; also REV8-AW1, which counted 108 newly granted cases): the first fix also granted Division to the title "Training Division", on any row type and on inactive rows; fixed in `639511a` (0 cases). REV8-A2/REV8-AW2 (low): row TYPE not checked; fixed. REV8-A3 (low): only "N" read as inactive; fixed ("N" or "No"). REV8-A4/REV8-AW3 (low): the title normaliser missed U+00C2 and U+2060 and held literal invisible characters in the source; fixed. REV8-A5: see TRK-SEC. REV8-A6: see P3-D16. REV8-A7 (process): an edit in a file another stream owned; accepted at integration.
- **Information (re-review):** the ACTIVE change also removes the FTO and TRAINEE roles from registry rows marked "No". Production ACTIVE holds only Y and N, so nothing changes today.
- **Round 8b cleanup:** ACTIVE cells are now read after removing invisible characters, so "N" with one inside is inactive, and the tracker's `22 FTO ROSTER` reader also reads "No" as inactive (CT-T9, `a539466`; the portal's roster reader, CP-P8b). Verified by the cleanup reviews; no production ACTIVE cell changes reading.
- **Policy questions:** which titles mean Training Division (P21); which ACTIVE values mean inactive (P22, P51); a zero-width character as the only separator inside a title, which now fails closed (P23); the Chief's address on two registry rows, LEADER and FTO (P24).

#### P3-D12: Maintenance runners labelled WORK QUEUE are open to the Medical Director
Severity: Low (Phase 3: policy) · Workflow: tracker authorisation · **Status: Policy question P25; Not fixed by design**
- **Observed:** the WORK QUEUE action is granted to the Medical Director. Besides real queue work, the same label gates 19 workbook restructuring and recovery runners (for example the matrix rebuild, header renames, sheet repairs and lost-submission recovery). So the Medical Director can run them even after P3-D1 was fixed.
- **Reproduced:** Phase 3 check 2; after round 8 the critic script still shows WORK QUEUE granted to the Medical Director.
- **Round 8:** item A5 listed the 19 runners for the owner and changed nothing.

#### P3-D13: Editor-only refusals were not logged on 93 ACCESS LOG
Severity: Low (Phase 3) · Workflow: tracker audit of access · **Status: Fixed and verified in staging; live trigger events BLOCKED**
- **Observed:** editor-only refusals were logged only to `18 SYSTEM LOG`. Rule R2 of the access matrix requires every grant and denial on `93 ACCESS LOG`.
- **Repair:** round 8, `ad4731d` (`accessLogRowV20_8_`).
- **Verification:** `test/tracker-access-log.test.js` 13/13 (it failed before the fix). In the re-run Phase 3 script, 1,500 of 1,500 editor, clock and event refusals carry exactly one `93` row; a spreadsheet menu click that is allowed writes none. The review and re-review accepted it.

#### P3-D17: An unnamed portal visitor was told writes were allowed
Severity: Nit (Phase 3) · Workflow: portal page state · **Status: Fixed and verified in staging**
- **Observed:** for an unnamed visitor, the portal returned no error and `mayWrite` true even while the book was trashed, unreadable or not configured. No write was accepted and the page showed the "not named" screen, so the effect was cosmetic.
- **Repair:** round 8, `105f45f` (item V5): `mayWrite` is false whenever there is an error or the viewer has no named role, and the first page load always starts read-only until the role is known.
- **Verification:** `test/portal-views-round8.test.js` (124 checks; it fails on the base) and the walkthrough step `maywrite-no-role` on 3 device sizes. The review and re-review accepted it.

#### HYG-1: Real personnel names in the public repository
Severity: Medium (reviews) · Workflow: public repository · **Status: Fixed at HEAD except the residue in HYG-2 and the production code in HYG-3; verified by hash-only re-scans, not by a regression test**
- **Observed:** real staff and trainee names (full, abbreviated, or initial plus surname), email handles derived from names, and one real employee ID appeared in tests, refile fixtures, page placeholders, design mock-ups, the portal README and `REVIEW.html`.
- **Found by:** hash-only scans against the production export, which print no names: REV1-U1, REV3-P2, REV3-T3, REV4-P5 (portal README), REV4-D1 (the employee ID), REV4-D2 (mock-up padding) and REV4-D3 (the REVIEW.html literal), plus lead follow-ups.
- **Repair:** round 2 `52c6665`, `706c4ac`; round 3 `6d886ef`, `a270852`; round 4 `53b9d78`, `6ef38bc`, `fa4abfb`, `accb276`; lead `72a8c3d` (portal README, employee ID) and `5adf213` (REVIEW.html quotes the fallback as "<name redacted>"; mock-up padding no longer reveals name lengths).
- **Verification:** re-scans after each round: portal files 198 occurrences to 0, docs 35 to 0, tracker tests 68 real matches to 0 on the scanners used. The round-4 reviewers found residue those scanners miss (HYG-2). Suite pass counts did not change.
- **Outside the repository (REV4-D4):** scratch text dumps of the base design files, with real names unmasked, were left in the working area; their clean-up is not recorded in the sources.

#### HYG-2: Hygiene residue found in round 4 (REV4-T1, REV4-P2)
Severity: Medium · Workflow: public repository · **Status: Fixed in the test fixtures and test files; Not fixed in production configuration and deployment documents (HYG-3)**
- **Observed:** two given-name tokens of a cited person remained in the SKILL_STANDARD citation in both refile fixtures. A real production email local part remained in `test/portal-unprocessed.test.js`, where it also made a negative assertion vacuous.
- **Repair:** round 5, `712956c`: the fixtures cite a synthetic role phrase instead. Round 5, `cc6aeff`: the test uses the local part of its own synthetic address, so the negative check can fail again.
- **Verification:** `tracker-refile` 26/26 and `portal-unprocessed` pass; the round-5 reviewers confirmed both by hash-only scans. Each later round's fixer and reviewer re-ran the hash-only scan over added lines and found only the known status-word false positives.
- **Not fixed:** the same citation tokens remain once in `tracker/99_config.gs` and once in `Code.gs` (production configuration, out of scope). The round-5 portal fixer found production local parts in deployment documents it did not own (`portal/PASTE.md`, `portal/FIX-BLANK-SCREEN.md`, `DEPLOY.md`, `STEP-BY-STEP.md`, `portal/README.md`); no later repair of these is recorded. Both fall under HYG-3 and OPS-6.

#### HYG-3: Personnel names in production source code and in git history
Severity: not rated · Workflow: public repository, decision attribution · **Status: Policy question; Production action required**
- **Observed:** production routing configuration was left unchanged by instruction and still holds personnel names (identity map 10, CONFIG 7, supervisor map 12), plus 2 prose mentions.
- **Decider fallback:** in four menu flows, an empty session email makes the decider fall back to a named person, so a record could be credited to someone who did not decide.
- **Git history:** names removed at HEAD remain in earlier commits of the public repository, which is public (OPS-6, F7).
- **Deployment documents:** see HYG-2 for production address local parts in deployment documents.

### 3.2 Submission persistence and association

#### B-04: A hub form submission could be lost without trace on a lock timeout
Severity: High · Workflow: intake (Urgent Concern, Shift Evaluation, Reflection, Decision Record) · **Status: Fixed, live behaviour BLOCKED**
- **Observed:** a submission that could not get the script lock within 30 seconds left no ledger row, RAW row, alert or log entry, and reconciliation reported nothing missing. Production's `18 SYSTEM LOG` shows 36 lock-timeout failures in August 2026; how many submissions were lost can only be counted from the executions log (BLOCKED).
- **Reproduced:** B harness section B-T1.
- **Root cause:** the lock was taken before any durable write, and the error was rethrown on the false belief that installable triggers retry. Reconciliation ignored the hub forms.
- **Repair:** round 1, `3895fb6`: FAILED ledger row, ERROR log, TCO mail and an immediate urgent alert; reconciliation scans the hub response tabs. Round 2, `715689b` (REV1-T5): each loss counted once, and the response-tab scan is the race-free record. Round 3, `bbd11da` (REV2-T4): a mirrored but unrouted row stays counted.
- **Verification:** `test/tracker-ingestion.test.js` failed before each fix and passes after; B-T1 passes; the reviewers verified each round. Real lock contention cannot be emulated. Not changed: a concurrent duplicate delivery can still raise the alarm and repeat the urgent alert. Accepted and documented in code: the lock-busy ledger append is unlocked and can collide with the lock holder's write; the response-tab scan, the ERROR log and the TCO mail still record the loss (REV1-T5).

#### B-16: Delivered handover cards looked lost, and a replay would re-send them
Severity: Low · Workflow: handover card, reconciliation · **Status: Fixed and verified in staging**
- **Observed:** reconciliation listed every delivered handover card as missing and offered a replay that would email the card again.
- **Reproduced:** B harness section B-T8.
- **Root cause:** the handover handler wrote no ledger row and had no duplicate guard.
- **Repair:** round 1, `f18d5d4`: the handler writes its own ledger row with the response ID, and a replay is skipped. Round 2, `7439744`: older responses pair one-to-one with access-log rows (REV1-T7).
- **Verification:** `tracker-persistence` B-16 failed before and passes after; the reviewers verified it. A pre-v20.8 card with no access-log row is still listed, with a caution, by design. Since round 2, the Phase 1 harness check B-T8 passes vacuously in its default no-identity context, because reconciliation is now editor-only; run as the owner, it still lists that by-design case (REV2-T5).

#### P3-D8: A repeated portal reflection, coaching note or acknowledgement wrote a second row
Severity: Medium (Phase 3) · Workflow: trainee reflection, FTO coaching, acknowledgements · **Status: Fixed and verified in staging; Residual (P35, P36); true concurrency BLOCKED**
- **Observed:** a second identical call wrote a second row: a reflection (`03 SELF-REFLECTION RAW`, 2 rows to 3), a coaching note (`PORTAL COACHING`, 3 to 4; the trainee sees it twice) and an acknowledgement (1 to 2). The page stopped a double tap within one page, but not a second tab, a second device or a retry.
- **Reproduced:** Phase 3 check 5 (critic script `replay.js`). The other 14 portal writes refused the repeat or did nothing.
- **Root cause:** these routes appended rows with no request id and no repeat check on the server.
- **Repair:** round 8, `6256126` (shared rule W): each of the three writes carries a write id from the page, one per intended submission, reused while the content is unchanged and new after a success, and runs under the portal lock. A repeat is recognised by the write id (remembered for 6 hours) or by the same account, trainee and text within 15 minutes. The answer is "Already saved" and no row is added. Round 8b, `79b25e7` (REV8-W4): the coaching repeat check reads the coaching tab itself instead of depending on the audit row, and the lock wrapper flushes writes before it releases the lock.
- **Verification:** `test/portal-writes-idempotency.test.js` 36/36 and `test/portal-ui-writes-expect.test.js` 36/36, both failing on the base. The Phase 3 replay script on the fixed branch: the second call answers "Already saved" and adds no row on all three routes. The re-review resolved REV8-W4. Since the round 8b cleanup, walkthrough steps also check "Already saved" from a second tab for all three routes (CP-P5).
- **Residual (not fixed):** a write id reused with different content still answers "Already saved", and the key is cut to 240 characters (REV8-W7, carried in the re-review; optional). The same finding acknowledged again by the same account within 15 minutes counts as a repeat even if the note differs (P36). Real concurrency cannot be emulated (BLOCKED). The page can still re-file an edited coaching note (REV7-U1, section 3.5).

#### AC-6.a-c: Failed writes were reported as success
Severity: not rated (acceptance harness 6.a-6.c) · Workflow: portal sign-off, audit, advance · **Status: Fixed and verified in staging**
- **Observed:** approval said "matrix SIGNED OFF" when the matrix write failed, a failed audit write was swallowed, and advance reported success when the assignment-history write failed.
- **Repair:** round 1, `f8aef58` "a failed required write is never reported as success". Approval writes the permanent log first, then the queue, then the matrix, and reports the real outcome; advance writes history first; an audit failure says the change was made and must not be repeated.
- **Verification:** `portal-safety` 6.a-6.c had 9 failures before and pass after. The reviewer confirmed it with a corrected acceptance harness; the unmodified harness had passed for the wrong reason (REV1-P4).

#### C-D2: Add trainee/FTO said the forms were refreshed when they were not
Severity: Medium · Workflow: Division add trainee/FTO · **Status: Fixed and verified in staging**
- **Observed:** the page said the new person was "on the existing forms" even though no form had been refreshed.
- **Repair:** round 1, `b351d9e` and `fdc66b4`: the message is built from the real refresh outcome and names `refreshDropdowns` when a LIVE refresh fails.
- **Verification:** `portal-safety` D1/D2 (STAGING, LIVE, and LIVE with unreadable forms) passes, and the reviewer verified it. A live form refresh is BLOCKED.

#### C-D10: A blank self-reflection was accepted
Severity: Low · Workflow: trainee reflection · **Status: Fixed and verified in staging**
- **Observed:** Submit with all three boxes empty filed a record and cleared the reminder.
- **Repair:** round 1, `ea440e1`: the server refuses with "Write something in at least one box. Nothing was filed." Round 1, `3b3c15b`: Submit stays disabled until there is text.
- **Verification:** `portal-clinical` D10, `portal-ui-journeys` D10 and the walkthrough `blank-reflection-*` checks pass; the reviewers verified it.

#### A-D08: The skill evidence shift date was one day early
Severity: High · Workflow: skills evidence · **Status: Fixed and verified in staging (new data); Production action required (history)**
- **Observed (VERIFIED in the snapshot):** all 251 v20.x evidence rows store the previous day. This flows into `05 SKILLS PROGRESS` LAST DATE (12 rows) and the queue's "Ready since" (44 rows), and distorts the distinct-dates thresholds.
- **Root cause:** a date-only answer was parsed as UTC midnight, which is 8 PM the previous day in Eastern time.
- **Repair:** round 1, `f18d5d4`: `parseDateSafeV20_1_` reads a date-only answer as the local day. The new read-only `skillShiftDateReportV20_8()` lists the affected rows; nothing is corrected automatically.
- **Verification:** `tracker-persistence` A-D08 is behavioural: a shift date of 2026-08-06 is stored as 6 August. It failed before and passes after; the reviewers verified it.
- **History:** any correction is appended as superseding rows, with human approval.

#### B-14: Evidence for a closed or archived trainee was accepted
Severity: Medium · Workflow: skills validation, identity · **Status: Fixed and verified in staging**
- **Observed:** a trainee in the person registry but not on `01 TRAINEE MASTER` was treated as valid with no record, so the level, scope and closed checks were skipped. Production has 0 such cases; the risk was latent.
- **Reproduced:** B harness section B-T7.
- **Repair:** round 1, `f18d5d4`: such a trainee is rejected as "not on 01 TRAINEE MASTER (closed or archived?)".
- **Verification:** `tracker-persistence` B-14 failed before and passes after; the reviewer verified it.

#### A-D16: Records were joined by display name; the person registry has gaps
Severity: Medium · Workflow: record association · **Status: Fixed and verified in staging (joins); Not fixed (registry gaps)**
- **Observed:** every join used free-text names. 184 record rows belong only to names not on the master, one name (3 records) matches nobody, 2 master trainees have no registry row, and registry FTO emails are filled for only 3 of 24.
- **Repair:** round 1, `f18d5d4` and `78a2de8`, and round 2, `d1bc477` (REV1-T4): names are normalised, or the PERSON ID is used, at matrix rebuild, sign-off joins, queue refresh and in readers. The master is read in full, and the portal's joins are normalised too.
- **Verification:** `tracker-persistence` A-R09 and the `portal-clinical` Names section pass; the reviewers verified them.
- **Coverage after the restore (VERIFIED, F12, counts only):** 14 distinct trainee names appear across the form and RAW tabs. 10 are on `01 TRAINEE MASTER` (3 active, 7 cleared or closed), 3 are archived (in `17 TRAINEE ARCHIVE` and the registry, as designed), and 1 name (three words, first seen 2026-07-08 on `02 FTO SHIFT EVAL RAW`) matches nothing. It is likely a spelling variant; it needs human review and was not merged. The master has 12 rows: 4 active, 6 cleared, 2 closed.
- **Phase 3 (check 3):** the 12 master trainees were reachable in the portal; the 3 archived trainees and the unmatched name were not. Round 8, `105f45f` (item V6), added a read-only "Archived" list to the Division Menu, read from `17 TRAINEE ARCHIVE`: one entry per person, newest row first (4 people from 6 rows; 3 are not on the master). `test/portal-views-round8.test.js` and the walkthrough step `archive-list` cover it. The unmatched name is still reachable only through the sheets.
- **Names with invisible characters:** see REV5-T1 (tracker joins) and P3-D14 (portal joins).
- **Why the rest is not fixed:** no repair was recorded in rounds 1-8 for the registry gaps or for decision-queue closures recording a role instead of a person (A-R09). New sign-off rows now record a PERSON ID where one can be found (AC-9).

#### REV5-T1 / REV6-T1 / REV7-T1: Invisible characters in a trainee name split the tracker's joins
Severity: Low (latent) · Workflow: record association (tracker) · **Status: Fixed and verified in staging for the joins changed in rounds 6 to 8b; Residual (three joins listed by the cleanup; P41)**
- **Observed:** the tracker's name key deleted U+200B to U+200D and U+FEFF, but its name cleaner turned U+FEFF into a space, so code that cleaned a name before keying it built a different key (REV5-T1). Round 6 made the cleaner strip the same characters (`c6f229e`). That broke joins that compared the cleaned master name with a raw cell after a plain trim (REV6-T1, a regression). Round 7, `c6f03cc`, made those joins compare the normalised name on both sides.
- **Verification:** `test/tracker-name-joins.test.js` 90/90 (added in round 7); the round-6 and round-7 reviewers verified the fixes. Latent: 0 of 27,046 text cells in the production snapshot contain U+FEFF.
- **Round 8:** `7551055` (REV8-OR5): a name that cleans to nothing matches no row in the joins the operations stream owns. Similar joins in files owned by other streams were listed for their owners and not changed (blank-name guards in the governance, presentation, admin and decision files; the backfill cleanup and stranded-decision tools; the registry path of `resolveTraineeV20_1_`).
- **Round 8b cleanup:** the joins listed for other owners were fixed: blank names in four functions (CT-T1), the trainee lookup (CT-T3) and the backfill cleanup and stranded-decision tools (CT-T2, CT-T10).
- **REV7-T1 (low): fixed in the round 8b cleanup.** The daily checks' phase lookup and pattern flags used raw text; since `e6d8817` they use the normalised name and skip names that clean to nothing (CT-T7, verified by the cleanup review).
- **Residual:** the cleanup fixer listed three joins it did not change: two supervisor-digest lookups on raw cells, the queue closure when a trainee is closed (no case folding), and the identity report's archive conflicts (section 3.6). The tracker's form choices hold cleaned names while the status engine's sheet formula compares exact text (INFERRED). Name normalisation in both projects still keeps U+2060, U+00AD, U+200E, U+200F and U+180E (P41).

#### P3-D14: The portal's name matching kept invisible characters the tracker removes
Severity: Low (Phase 3) · Workflow: record association (portal) · **Status: Fixed and verified in staging (REV8-VR3 fixed in the round 8b cleanup); Policy questions P41, P49**
- **Observed:** the portal's `normNameV1_` did not strip U+200B to U+200D, U+FEFF or U+00C2. A RAW row whose trainee cell held such a character counted for the trainee in the tracker but was missing from the portal record, with no report. 0 production cells are affected today.
- **Reproduced:** Phase 3 check 3 (the zero-width variant was not shown by the portal while the tracker's key matched); the round-5 parity probes on the portal's name matching.
- **Repair:** round 8, `105f45f` (item V4): `normNameV1_` matches the tracker's normaliser. Round 8b, `63676be` (REV8-V1, medium: a name of only invisible characters joined every blank row): a name that normalises to nothing is no name and joins nothing (`sameNameV1_`). Commit `8f5ad76` adjusts one release-key test where this meets the release-key stream's own blank-name fix (section 1).
- **Verification:** `test/portal-views-round8.test.js` 124/124, `test/portal-views-round8b.test.js` 216/216 (121 checks fail on the round-8 commit) and `test/portal-ui-views-round8b.test.js` 12/12; the release-key test now asserts that `normNameV1_` and the release normaliser agree. The re-review accepted (ACCEPT).
- **REV8-VR3 (low): fixed in the round 8b cleanup.** Name joins in `portal/91_Record.gs`, which the writes stream owned, had no blank-name guard. Since `d750e6b` a name that cleans to nothing joins nothing there either (CP-P1, verified by the cleanup review).
- **Residual:** five invisible characters survive both projects' name normalisers (P41).

#### A-D10: The combined Skills Quick Log produced no accepted evidence
Severity: Medium · Workflow: skills intake · **Status: Production action required**
- **Observed:** the answers of 12 responses exist only in `Form Responses 19`. The 4 responses after the form was rebuilt produced 53 rows, all rejected, and 0 accepted evidence rows trace back to this form. No evidence of any kind has been written since 2026-08-20, while evaluations continued until 2026-11-11.
- **Repair:** the portal's unprocessed scan now sees these tabs (A-D18). The sources do not break down why the 53 rows were rejected; A-D09 covers the main rejection causes across v20.x evidence.
- **Still open:** whether the form-bound triggers are installed live is BLOCKED. Phase 3 found the combined tab misclassified as an evaluation tab (P3-D4).
- **Superseded claim (A-D22):** an older finding that the combined form was "never ingested" is historical; in the current data all 16 responses are in the ledger.

#### P3-D4: The combined Skills Quick Log tab was read as an evaluation tab
Severity: Important (Phase 3) · Workflow: skills intake, reconciliation · **Status: Fixed and verified in staging; Residual (P33, P34); Production action required (1 response)**
- **Observed:** production's combined Skills Quick Log tab (Form Responses 30) has 92 columns, "FTO name" in column 2, an Attestation column and no "Skill" column, so the tracker classified it as an evaluation tab. If the form link could not be resolved, a skills submission was appended to `02 FTO SHIFT EVAL RAW` as an evaluation: the tab widened from 35 to 92 columns, the ledger said eval/PROCESSED, and no evidence was written. If the link resolved, reconciliation kept reporting FR30 rows as missing evaluations and pointed the operator at an evaluation backfill.
- **Reproduced:** Phase 3 checks 0 (scenario A4) and 4 (critic scripts `t-fr30.js` and `t-fr30-backfill-linked.js`).
- **Root cause:** `classifySheetEventV20_1_` treated a tab as skills only when it had both "Skill" and "Attestation" columns, and the RAW append took whatever width arrived.
- **Repair:** round 8, `6fd4a73` (item O1): every Skills Quick Log shape is recognised from its headers (`skillsResponseHeadersV20_8_`); a row with more answers than the RAW header is refused, its ledger row set to FAILED and an ERROR logged (`rawRowWithinHeaderV20_8_`); a read-only count of FR30 responses with no evidence is added to section 7 of the reconciliation preview. Round 8b, `735aa53` (REV8-O1, medium: refused rows were dropped silently): a refused evaluation, reflection or urgent row still raises its alerts and queue items, read by question title, with an ACTION REQUIRED notice naming the response tab and row. `7551055` (REV8-OR3): the titles accept the production spellings, and only the form's own questions are read.
- **Verification:** `test/tracker-ops-ingestion.test.js` 38/38 (22 fail on the base), `test/tracker-ops-followups.test.js` 77/77 and `test/tracker-ops-rereview.test.js` 169/169. On the production export (read-only), every legitimate form fits its RAW header, so the guard refuses nothing today. FR30 holds 16 responses: 15 have evidence rows (some only rejected ones) and 1 has none. Phase 3 had counted 7 with none; the round-8 count explains that 6 of those only looked empty from FR30's own columns. The first review and both re-reviews accepted with fixes; on this path the second re-review left only the width-guard question (P33) open.
- **Not fixed:** a refused Training Decision Record row is not applied, because applying it would stamp and close an earlier decision; it needs a human (fixer, by design). The alert bodies for a refused row still say the full entry is on the RAW tab, which is untrue (fixer, out of scope). The width guard counts trailing answers, not the tab's question titles, so a form whose questions moved, with blank trailing answers, can still be mirrored by position (P33). A later replay of a refused row sends its alerts and queue items again (P34).
- **Production action:** the 1 response with a blank trainee and FTO needs Training Division review; a replay would not produce correct evidence for it (section 4.1, action 21).

#### A-D18: The unprocessed-submission scan could not see the combined-form tabs
Severity: Medium · Workflow: Division inbox · **Status: Fixed and verified in staging**
- **Observed:** the portal scan required an "Email Address" column, so Form Responses 19, 26-29 and 30 were invisible to it.
- **Repair:** round 1, `ea440e1`, dropped the requirement. The round-1 review (REV1-P3) found this also pulled in hub tabs, which would have shown 113 production hub responses as waiting. Round 2, `95d4607`, limits the change to skills-shaped tabs.
- **Verification:** `portal-unprocessed` A-R13 and A-R13 (2b) had 4 failures before and pass after; the reviewer verified it. The stale response tabs stay, because Form Responses 19 holds the only copy of 12 responses' answers.

#### A-D07: Duplicate rows on 03 SELF-REFLECTION RAW
Severity: Medium · Workflow: reflection counts, analytics · **Status: Production action required**
- **Observed:** 16 exact duplicate rows; 44 rows hold 28 distinct responses.
- **Repair (report-only):** round 1, `2a77c04`: `reconciliationPreviewV20_8()` lists them, and no row is deleted. They are to be settled through the human-approved PORTAL SETTLEMENTS flow (A-R07).
- **Phase 3 (check -1, PASS):** the preview's counts match an independent recount: 16 groups, 32 rows, 16 extra on `03`; also 2 extra rows on `16 DECISIONS RAW`, 1 on `17 TRAINEE ARCHIVE` and 43 on `19 SKILL EVIDENCE LOG` (41 groups). The preview wrote nothing.
- **Related (acceptance check 5):** `02 FTO SHIFT EVAL RAW` has 4 extra same-trainee, same-shift-date rows that need a human to judge.

#### A-D11: Cross-pipeline duplicate skill evidence
Severity: Medium · Workflow: skills evidence counts · **Status: Production action required**
- **Observed:** two EMT responses of 2026-08-06 were ingested twice: by v19 (27 accepted rows) and again by a v20.1 replay (27 rejected rows).
- **Repair (report-only):** the reconciliation preview lists cross-pipeline duplicates; settling them needs human approval.

#### A-D21: Duplicate rows on 17 TRAINEE ARCHIVE
Severity: Low · Workflow: archive · **Status: Production action required**
- **Observed:** 6 rows cover 4 trainees, because 2 trainees were archived twice.
- **Repair (report-only):** the reconciliation preview lists them; settling them needs human approval.

#### A-D12: Gaps in evidence provenance and assignment
Severity: Medium · Workflow: audit trail · **Status: Not fixed**
- **Observed:** 107 of 358 evidence rows have no source response or form ID. ASSIGNMENT ID is empty on all 358 rows, and `92 ASSIGNMENT HISTORY` has no data rows.
- **Why not fixed:** no repair was recorded in rounds 1-8.

#### A-D17: The ingestion ledger is not one row per response
Severity: Low · Workflow: reconciliation · **Status: Not fixed**
- **Observed:** content keys and response-ID keys both exist for the same responses. 13 evaluation responses were processed twice through a clone form, and 108 of 166 rows have no RESPONSE ID.
- **Why not fixed:** no repair was recorded in rounds 1-8. Ledger matching on response identity (A-R07) was done for handovers only (B-16).

#### A-D19: No monthly backup or snapshot is evidenced after 2026-08-18
Severity: Medium · Workflow: backup · **Status: Production action required**
- **Observed:** there is no FULL BACKUP PACKAGE after 2026-08-18, and no 1st-of-month job entry after 2026-08-01.
- **Next step:** verify that the monthly trigger runs and logs success or failure (A-R15). The Drive backup cannot be tested from here (BLOCKED).
- **Since the restore (VERIFIED, F5):** the three monthly backup files that do exist are in the Drive trash (OPS-5).

### 3.3 Skills, evaluations, concerns, clinical review and decisions

#### B-02: A Paramedic could be cleared for independent duty without the Medical Director
Severity: Critical · Workflow: release to independent practice · **Status: Fixed and verified in staging (rule B' with vectors v5); Production action required (one Advanced EMT clearance)**
- **Observed:** the portal cleared a synthetic Phase-4 Paramedic on one Training Division account, with no decision record. In production (counts only), an Advanced EMT in Phase 4 shows "Cleared to Independent Practice" with only a Division Chief "Released" row, and there are 0 Medical Director rows anywhere.
- **Reproduced:** B harness section B-P6 and acceptance check 10.a.
- **Root cause:** release checked only the Division role and clearance; it never checked the level or `16 DECISIONS RAW`.
- **Repair:** round 1, `3453450` (two-key check); round 2, `990f707` (only "Approved"/"Released" counts, rule B, REV1-P1); round 3, `2fb3ab1` (rule B' and D-2: Paramedic only, newest filing per role (REV2-P1), Phase 4 stamp required (REV2-P2), window opens at the first open review (REV2-P3), and an unreadable queue is named as a wider window (REV2-P6)); round 4, `f50a220` and `498136c` (Phase 4 reading; date-only text as the local day; REV3-P1, REV3-P4), and `d625ef0` (tests the round-3 review found missing, REV3-P5). Rounds 5 and 6: the v3 and v4 edge cases (REL-V3). Round 8: duplicate master names (P3-D5) and the Medical Director on record (P3-D6).
- **Verification:** `test/portal-release-keys.test.js`: when it was added in round 3 (20 vectors), 19 checks failed on the round-2 code; in round 4 it covered all 32 vectors, and 12 checks failed on the round-3 code. `portal-safety` B-02 and `portal-lifecycle` pass. At `8f5ad76` the test runs all 91 vectors of v5 and passes 547 of 547. Three-way parity (tracker, modular portal, one-file portal): 0 disagreements over the 91 vectors and 18,000 random scenarios. Out-of-spec inputs still left open are listed under REV5-T4 and P41.
- **Production:** the Advanced EMT cleared in production needs human review; nothing was corrected automatically. Acceptance check 8 also found one AWAITING SECOND SIGNATURE event that was never finished.

#### B-08: The tracker's two-key check could be spoofed and could fail open
Severity: High · Workflow: release to independent practice (tracker) · **Status: Fixed and verified in staging (rule B' with vectors v5); Not fixed (identity by typed name until verified email, Q8); Production action required**
- **Observed:** one person filing the Decision Record twice, as Division Chief and as Medical Director, closed the release. A double space in the master name, or a trainee below master row 44, skipped the check entirely.
- **Reproduced:** B harness sections B-T3 a, b and c.
- **Root cause:** both roles came from a dropdown the filer chose; names were compared as raw text, only rows 5-44 were read, and a lookup miss returned "not needed".
- **Repair:** round 1, `a9affd2` (fail closed, normalised names, distinct filers); round 2, `90b40ae` (rule B); round 3, `c5603dd` (rule B', D-2; REV2-T1); round 4, `2a99aa3` (amended rules R1-R4; REV3-T1, REV3-T2 with REV3-P3, REV3-T4, REV3-T5). Round 5, `686f28b` (v3, REL-V3). Round 8, `78d1060` and `df45622` (rules K1 and K2: P3-D5, P3-D6).
- **Verification:** in round 4, `tracker-release-keys` had 131 assertions, including end-to-end runs of the decision-mail path; run against the round-3 code it had 10 failures and then a crash. The round-4 reviewer confirmed every listed mutant is caught, closing the test gaps the round-3 review found (REV3-T6). At `8f5ad76` it passes 439 of 439 over the 91 v5 vectors.
- **Not fixed (identity):** since round 8 the Medical Director key counts only when FILED BY matches the Medical Director on the person registry (P3-D6), and the self-chosen "Medical Director" role alone no longer counts. But the production form collects no verified email, so the match is on the typed name, and anyone who can submit the form can type it (REV1-T6, REV8-K5). Turn on verified email collection on the form (Q8). The Division key is still taken from the typed name and the chosen role (Q10).

#### REL-V3: Release-key edge cases settled by vectors v3 and v4
Severity: Medium/Low (round-3 to round-5 findings, parity probes) · Workflow: release to independent practice · **Status: Fixed and verified in staging; Residual (REV5-T4, P41)**
- **Observed (phase and names):** "P4", "Phase 04", a leading zero-width space or a stray "Â" (REV4-T5) was read differently by the two projects or failed open. A non-standard Phase 4 passed the portal's release gate but needed only one key (REV4-P1), and a decision stamped "4" could never count as a key (REV4-T3).
- **Observed (dates and level):** an impossible text date ("2026-10-00") rolled over, and bare numbers or "11/10" were read as dates, opening the window early (REV4-T4, REV4-P3, REV4-P4). "AEMT" was treated as unreadable.
- **Settled rule:** `test/fixtures/release-key-vectors.json` v3, commit `5adf213`: 45 vectors and rules R1-R7, including R6 (readable dates), wider name normalisation, and R7 (the portal refuses a release when its release screen reads Phase 4 but R1 does not). v4, in the round-5 integration `0dd9c77`: 49 vectors; V46-V49 pin padded date text and the queue-closure reading. Round 8 extended the file to v5 (P3-D5, P3-D6); V01 to V49 are unchanged.
- **Repair:** round 5, tracker `686f28b` (R1 levels and phase reading, R3, R6, Normalise) and `4a95c81` (a phase-stamp mismatch now says what to correct, REV4-T3); portal `aaa02b2` (the same rules) and `e47b3c5` (R7, REV4-P1). The round-5 portal review found a high-severity difference (REV5-P1): the portal trimmed date text before reading it and the tracker did not, so a Paramedic could be released on one key by the tracker's count. Round 6, `ae8e7a4`: dates are read as written, never trimmed (V46, V47). Round 6, `1956f90`: the R7 caution and refusal are worded by level, because one-key levels never need the Medical Director (REV5-P2).
- **Verification:** round 5: `tracker-release-keys` 205/205 and `portal-release-keys` 241/241 on v3. The round-5 parity run found 109 mismatches over 5,600 random scenarios, 20 of them gate differences, all from the trimmed dates (REV5-P1). After round 6: 0 disagreements over 49 vectors and 5,600 scenarios. After round 8: 0 over 91 vectors and 18,000 scenarios. Production phase, level and date cells are all in standard form (review counts), so nothing changes there today.
- **Left open (messages only, fail closed):** a filing skipped for an unreadable TIMESTAMP is reported as absent rather than unreadable (REV6-P1), and the "padded date" hint uses a plain trim, so invisible characters around a date are not pointed out (REV6-P2). No repair is recorded.

#### REV5-T4 / REV5-P3: Release-key edge cases left as rule v3 states them
Severity: Low (rule-level, round-5 reviews) · Workflow: release to independent practice · **Status: Policy question P41, P46**
- **Observed:** (a) a Raised cell holding only a time is read by Sheets as a date in 1899, so the window opens in 1899 and every filing counts. (b) A filing with an unreadable `16` TIMESTAMP is dropped, so if a role's newest filing is "Reviewed : No Action" with an unreadable TIMESTAMP, an older "Approved" counts. (c) Two filings whose FILED BY differs only by U+2060 or U+00AD, which normalisation keeps, count as two different people, so one person can supply both keys. (d) A queue DECISION cell holding only U+200B is non-blank under the raw trim.
- **Why not fixed:** both reviewers found the code consistent with rule v3 as written, and asked for a rule decision. No repair is recorded in rounds 6 to 8; (c) is part of P41.

#### REV4-T2: Fixing a bad Raised date does not reopen the release check
Severity: Low · Workflow: release, 72-hour queue · **Status: Fixed and verified in staging (the blocker is named); by design a new filing is still needed**
- **Observed:** when an open Advancement row's Raised cell cannot be read, the item is marked "AWAITING DIVISION CHIEF OF TRAINING" even with both keys on file. After column A is corrected nothing re-checks the release, so the item keeps drawing 72-hour breach alarms until someone files again.
- **Repair:** round 5, `c31cb10`: the item is marked "AWAITING RAISED DATE (column A)", and the mail, sent to the Division Chief of Training only, says that a new filing is needed after column A is fixed.
- **Verification:** `tracker-release-keys` (round 5, 205/205); the round-5 reviewer verified it.
- **Production:** 0 open Advancement rows; all 26 Raised cells are dates.

#### REV5-T3 / REV6-T2: The reason given for a blank phase stamp was incomplete
Severity: Low · Workflow: release (tracker reasons) · **Status: Fixed and verified in staging; Policy question Q5**
- **Observed:** the reason given when a filing's PHASE AT DECISION is blank left out two causes: a trainee whose CURRENT PHASE is blank (REV5-T3), and a filing that was copied but whose routing step never ran (REV6-T2).
- **Repair:** round 6, `1de5fb5`; round 7, `3c5223f`.
- **Verification:** `tracker-release-keys` 223/0 (round 6) and 224/0 (round 7); the reviewers verified both. A wording nit (REV7-T2) is not recorded as fixed.
- **Related (REV6-T3):** a blank CURRENT PHASE on a two-key level gives a one-key decision in the tracker; the portal's own Phase 4 gate still refuses the release. Production has no blank CURRENT PHASE. This is owner question Q5.

#### P3-D5: A duplicate trainee name on the master could skip the second key
Severity: Medium (Phase 3) · Workflow: release to independent practice · **Status: Fixed and verified in staging (REV8-KR1 held by the round 8b write guard); Policy questions P30, P41**
- **Observed:** when `01 TRAINEE MASTER` held two rows with the same name, such as an old cleared EMT row above an active Paramedic row, both projects read the first row. The two-key rule then said "not required", and a single Division filing closed the Paramedic's Advancement review. This fails open on a required approval. It is latent: production has 0 duplicate master names.
- **Reproduced:** Phase 3 check 10 (critic vectors X19 and X20).
- **Root cause:** the tracker's `traineeRecordV19_` and the portal's lookup took the first name match.
- **Repair:** round 8, `78d1060` (shared rule K1): with duplicate names, the release uses the single active row. If not exactly one row is active, two keys are required and no filing counts. Rows that disagree on LEVEL are read as an unrecognised level, so two keys are needed in Phase 4 (V58). Round 8b, `df45622`: "active" uses each project's existing active-trainee definition (REV8-K4); the portal's release clears only the row the keys were read from (REV8-K1); a trainee name that is blank or only invisible characters matches nothing.
- **Verification:** vectors v5 (K1: V50 to V60 and V83; round 8b: V84 to V91). `tracker-release-keys` 439/439 and `portal-release-keys` 547/547 at `8f5ad76`; parity 0 over 91 vectors and 18,000 scenarios; the critic's suite passes 687 of 687 with X19 and X20. The reviewer's end-to-end runs: 49 wrong-row releases before REV8-K1 was fixed, 0 after, over 23,360 release attempts; 0 releases that needed two keys and had fewer. The re-review accepted (ACCEPT).
- **REV8-KR1 (low): fixed in the round 8b cleanup, by a write guard.** Under the shared definition, a status of "Closed" with an invisible character inside reads as active. When every other row of the name is truly closed, such a row became the one active row, and its release could go through; no key was bypassed. The lead first asked for the status to be cleaned before it decides, then withdrew that because it changed vectors V60 and V84. Instead, release, close and advance now refuse and write nothing when any master row of the name has a status in doubt; the reason names the row and says to retype it. Tracker `a539466` (CT-T8b, CT-T8c) and portal `d750e6b` (CP-P8a, with its order corrected in `da83144`, CP-F8). Key computation still reads the status as written, and vectors V01 to V91 are unchanged. Verified by both cleanup reviews; the portal's order fix awaits the re-review of `da83144`.
- **Still open:** a status of "Inactive" reads as active (P30). "Closed" with U+200E, U+200F or U+180E inside is not in doubt, so its release goes ahead (P41).

#### P3-D6: The Medical Director key came from a role the filer chose
Severity: Medium (Phase 3) · Workflow: release to independent practice · **Status: Fixed and verified in staging (MD on record); Not fixed (match by typed name until verified email, Q8); Policy questions Q8, Q10, P31, P32, P42**
- **Observed:** the Medical Director key came from the ROLE the filer picked on the Decision Record form. A row labelled "Medical Director" by someone else, with a different FILED BY, finished the Paramedic two-key release (baseline check 10.t2). Pre-existing.
- **Reproduced:** Phase 3 checks 8 and 10 (adapted Phase 1 harness check 10.t2).
- **Repair:** round 8, `78d1060` (shared rule K2): the key counts only when the filer is the Medical Director on record, that is an active `90 PERSON REGISTRY` row whose ROLE reads "medical director". The filing is matched by a verified email column when the form has one, otherwise by the normalised FILED BY, ignoring one leading "Dr" or "Dr.". Otherwise it is not a key, and the reason says "Medical Director filing could not be matched to the Medical Director on record". Round 8b, `df45622`: header spelling variants are read the same way in both projects (REV8-K3); the FILED BY prefill is offered only to the Medical Director on record (REV8-K2, B-09); the tracker's alert says why a filing is not a key (REV8-K6); a FILED BY that is only a title, such as "Dr.", counts as blank (P32).
- **Verification:** vectors V61 to V82 and V84 to V91; the suites and parity figures as for P3-D5; reviewer screen probes 32/32. Production export (counts only): 1 active Medical Director registry row with an email, and 0 Medical Director filings.
- **Not fixed (REV8-K5):** the production Decision Record form collects no verified email, so K2 matches on the typed name, and anyone who can submit the form can type it (Q8). The Division key is unchanged and only measured: 0 of the 9 production Division filings' FILED BY matches the registry's Division Chief of Training row (Q10).
- **Information (re-review):** K2 needs a readable name column on the registry even when the email decides; without one, no Medical Director key counts (fails closed, in both projects). The portal reads extra header names on `16 DECISIONS RAW` that the tracker does not, so the portal can see a release as satisfied while the tracker does not close the queue row (P31; production uses the standard headers). The title-only rule also applies to the Division key (vector V90), although rule K said the Division key would not change this round (P32).

#### REV3-T7: Under D-2, a one-key Phase-4 item closes on any role's filing
Severity: Low · Workflow: release (tracker queue) · **Status: Policy question (owner question Q6)**
- **Observed:** an Advanced EMT's Phase-4 Advancement item closes on any role's filing, including the Medical Director alone, and an "Approved" gets the "update Current Phase" instruction. The portal still requires a Division user to release.

#### REV3-P6: An Advanced EMT is released without any filing on 16 DECISIONS RAW
Severity: Low · Workflow: release (portal) · **Status: Policy question**
- **Observed:** when one key is enough, the portal checks for no filing at all; the Training Division user pressing release is the key. This matches normative vector V10. Should a Division Chief filing be required?

#### B-09: The Medical Director had no review path in the portal
Severity: High · Workflow: clinical review · **Status: Fixed and verified in staging (read-only path); Policy question (decision action)**
- **Observed:** the Medical Director's screen showed only open urgent concerns. "Clinical disagreement : Medical Director review" items on `12 DECISION QUEUE`, and the evaluation that raised them, never appeared, and the empty screen implied an authority the portal gave no way to use. Production: 0 of 9 decisions are by the Medical Director.
- **Reproduced:** B harness section B-P7 and acceptance check 8.d.
- **Root cause:** the portal never read the decision queue, and the Medical Director could open urgent-concern records only.
- **Repair:** round 1, `70c76c3`: the server sends the routed items, read-only, with due date, hours left, the evidence that raised each one, and a prefilled Training Decision Record link. Round 1, `3b3c15b`: the page adds "Decisions waiting for you". Rounds 3 and 4: Advanced EMT items are no longer routed (D-2), and the closure rule is pinned (`d625ef0`).
- **Verification:** `portal-clinical` B-09, `portal-ui-medical` (39 checks, 27 failed on the base) and the walkthrough `md-decisions-*` checks on 3 devices pass; the reviewers verified them.
- **Round 8:** `78d1060` adds a "Release authorisations not complete" evidence line that carries the release-key reason. Round 8b, `df45622` (REV8-K2): the prefilled Decision Record link fills FILED BY only for the Medical Director on record (exactly one active registry row, whose email equals the signed-in viewer's); a deputy, an unknown viewer or a look-alike address gets no prefill. Verified by `portal-release-keys` and reviewer screen probes (32/32). The prefill needs the form's field id, so `warmFormCache` must run once after deploy (section 4.1, action 8).
- **Not built, by design:** an in-portal Medical Director decision action, so B-P7's second check and acceptance check 8.e still fail (Phase 3 check 8 again).

#### B-10: A clinical-disagreement item could be closed by any role, and the breach notice skipped the Medical Director
Severity: High · Workflow: clinical disagreement, 72-hour deadline · **Status: Fixed and verified in staging; Policy question Q2**
- **Observed:** a filing made as "FTO" closed the item. The owner was hard-coded to the Division Chief, and the 72-hour breach mail went only to the TCO and supervisors.
- **Reproduced:** B harness sections B-T4 and B-T5.
- **Repair:** round 1, `a9affd2`: the item closes only on a Medical Director filing; other filings are logged and mailed to the Medical Director. The Medical Director owns these items and receives the breach mail.
- **Verification:** `tracker-decisions` B-10 failed before and passes after; the reviewers verified it. B-T5 fails only in TEST mode, because the mail is rerouted. The role is still chosen by the filer (see B-08).
- **Not changed:** Phase 1 noted that a breach is detected only once the due date has passed at midnight, so up to about 4 days after the item is raised; no change to this is recorded.
- **Bypass found in Phase 3:** an editor-only cleanup tool closed these items without a Medical Director filing (P3-O2). Fixed in the round 8b cleanup: it now never closes a Medical Director item (CT-T10, CT-F2).

#### C-D8: An urgent concern with a blank Trainee never reached the Medical Director
Severity: Medium · Workflow: clinical review list · **Status: Fixed and verified in staging**
- **Observed:** with a production-shaped fixture the screen showed "2 open cases" while 3 were open; the blank-trainee concern was dropped without notice.
- **Repair:** round 1, `70c76c3`: the row is kept and labelled. Page commit `3b3c15b` shows it as a card that does not open a record.
- **Verification:** `portal-clinical` D8, `portal-ui-medical` and the walkthrough `md-prodshape-unnamed-*` checks pass; the reviewer verified it. Whether the live form allows a blank trainee is BLOCKED.

#### C-D9: Release was offered without showing conflicting flags
Severity: Medium · Workflow: Division release ("Ready for the truck") · **Status: Fixed and verified in staging; Policy question**
- **Observed:** a Phase-4 trainee flagged "Never evaluated" and with an open urgent concern was offered for release, and the release screen showed neither flag. A typed Division reason was still required.
- **Repair:** round 1, `3453450`, `e357727` and `3b3c15b`: cautions and missing keys are shown on the cards, the person sheet and the release screen; the criteria are unchanged. Round 2, `42fad03` (REV1-U5): the desk headline no longer counts held releases as ready.
- **Verification:** `portal-safety` D9, `portal-ui-release` (47 checks) and the walkthrough `ready-card-*` and `desk-hero-*` checks pass; the reviewers verified them. Policy question: should either caution block a release?

#### B-05: The portal's matrix sync overwrote holds the tracker had set
Severity: High · Workflow: skills status · **Status: Fixed and verified in staging**
- **Observed:** skills marked NEEDS REVIEW (latest outcome unsafe), MORE EVIDENCE REQUIRED or REVALIDATION REQUIRED became READY FOR VALIDATION on invented thresholds. Production's portal audit shows 2 such sync runs.
- **Reproduced:** B harness section B-P10.
- **Repair:** round 1, `ea440e1`: the sync only recounts, and readiness is left to the tracker.
- **Verification:** `portal-clinical` B-05 and B-P10 pass; the reviewer verified it. Three `portal-history` assertions that encoded the defect were inverted, and this was disclosed. Phase 3 confirmed that the sync changed 0 READINESS cells on the production matrix. Its counting stayed wrong until the round 8b cleanup made it count as the tracker does (P3-O1).

#### REV1-P2: The evidence gate approved skills the tracker had put on hold
Severity: High · Workflow: skill sign-off · **Status: Fixed and verified in staging; Policy question**
- **Observed:** once the catalog minimums of 1/1/1/1 applied, approve and accept passed held skills without the override marker; 3 of the 18 such production rows would have passed.
- **Repair:** round 2, `9083e09`: every hold state needs the existing `[THRESHOLD OVERRIDE]` marker. Round 3, `06aa505` (REV2-P5): plain SIGNED OFF is not treated as a hold.
- **Verification:** `portal-clinical` "B-05/B-12 (2b)" failed before and passes after; the reviewers verified it, with mutants caught.
- **Superseded in round 8:** the gate now opens only on READY FOR VALIDATION or the override marker, and plain SIGNED OFF also needs the marker (P3-D3, rule G). Re-approving a signed-off skill is policy question P27.

#### AC-10.b: The evidence gate failed open for a skill with no matrix row
Severity: not rated · Workflow: skill sign-off · **Status: Fixed and verified in staging**
- **Observed:** a permanent sign-off could be written for a skill with no matrix row and no override marker.
- **Repair:** round 1, `ea440e1`: approval needs evidence that meets the catalog minimums, or the marker, and read errors are no longer swallowed.
- **Verification:** `portal-clinical` 10.b and acceptance harness 10.b pass; the reviewer verified it.

#### B-06: A portal sign-off dropped the typed reason from the permanent record
Severity: High · Workflow: skill sign-off audit trail · **Status: Fixed and verified in staging; Production action required (one historical row)**
- **Observed:** the `21 SKILL SIGN-OFF LOG` row had "Reason given" blank, and queue rows the portal added had blank Ready since, Evidence so far and Last evidence. In production, the only portal-written sign-off has a blank reason.
- **Reproduced:** B harness section B-P4 and acceptance check 9.b.
- **Root cause:** the portal's writers matched raw header text, and the tracker had renamed those headers.
- **Repair:** round 1, `ea440e1`: headers are mapped through the alias table.
- **Verification:** `portal-clinical` B-06 and B-P4 pass; the reviewer verified it. The production row was not backfilled; that needs a human decision.

#### B-07 / C-D13: No lock around the sign-off read-check-write
Severity: Medium / Low · Workflow: skill sign-off, concurrency · **Status: Fixed, live behaviour BLOCKED; Policy question**
- **Observed:** two interleaved approvals could write two permanent sign-off rows for one request.
- **Reproduced:** B harness section B-P5 (simulated interleaving); C-D13 was inferred from code.
- **Repair:** round 1, `ea440e1`: a script lock wraps every record-changing portal action, and a REQUEST ID already on the log is refused. Round 2, `945ab68`: a code comment corrected to say this is stricter than the tracker (REV1-P5).
- **Verification:** `portal-clinical` B-07/D13 and B-P5 pass; the reviewer verified it. Real concurrency cannot be emulated.
- **Related:** the lock did not stop a decision landing on the wrong row after the queue was re-sorted (P3-D2).

#### P3-D2: A sign-off could be written to the wrong trainee and skill
Severity: High (Phase 3) · Workflow: skill sign-off · **Status: Fixed and verified in staging; Residual (nits); Policy question P28**
- **Observed:** the portal skipped its stale-row check whenever the live queue row had no REQUEST ID, and nothing compared the trainee or the skill. Approve or Return pressed on a desk read taken before the tracker re-sorted `20 SKILL VALIDATION QUEUE` wrote a permanent sign-off for another trainee and skill, with the reason typed for the intended one. On production headers it also stamped the intended REQUEST ID onto the wrong row, so the intended request was then refused for good.
- **Reproduced:** Phase 3 checks 3, 5 and 9 (critic scripts `wrongrow2.js`, and `wrongrow2p.js` with production queue headers: "RESULT: WRONG RECORD").
- **Root cause:** the decision was keyed on a sheet row number plus an optional request id. The tracker's queue refresh appends rows without a REQUEST ID and then sorts by trainee, so rows move.
- **Repair:** round 8, `6256126` (shared rule V): the page sends what it showed (trainee, skill, request id, requested date). The server refuses when the live row differs: "This request has changed since you opened it. Nothing was written." A page that sends nothing gets "Reload the page and try again. Nothing was written." It also refuses when the page showed a REQUEST ID and the live row has none, which is stricter than the rule requires (P28). Round 8b, `79b25e7` (REV8-W3): the SKILL ID is sent and compared too.
- **Verification:** `test/portal-writes-signoff.test.js` 82/82 and `test/portal-ui-writes-expect.test.js` 36/36 (both fail on the base); `test/portal-writes-gate-state.test.js` section F3. The Phase 3 scripts on the fixed branch: Approve and Return refuse the moved row, nothing is written, and the intended request can be decided after a reload. The re-review resolved REV8-W3.
- **Residual (nits, re-review):** a card whose queue row has neither a SKILL ID nor a REQUEST ID falls back to the name, so a same-name row with another SKILL ID moved under it is still decided; production has 1,986 such legacy rows, none OPEN. The server still accepts a request without a skill id, as an older page sends. The round 8b cleanup left both as they are, as instructed.
- **Round 8b cleanup:** the walkthrough now moves queue rows under an open decision screen and checks the rule V refusal text and that nothing is written (CP-P5, verified). The page also sends which kind of approval it means, so a plain approval on a skill that is no longer ready gets the rule V refusal (CP-F1, re-review ACCEPT).

#### P3-D3: The approval gate opened on stale matrix counts
Severity: High (Phase 3) · Workflow: skill sign-off · **Status: Fixed and verified in staging; reason-check residuals fixed in the round 8b cleanup (CP-P6b to CP-P6e verified; CP-F1 to CP-F3 re-review ACCEPT); Production action required (governed rebuild, deploy order); Policy questions P26, P27, P44**
- **Observed:** a NOT STARTED or IN PROGRESS matrix row whose stale counts met the catalog minimums of 1/1/1/1 opened the approval gate with no READY FOR VALIDATION and no `[THRESHOLD OVERRIDE]`. 36 production rows were affected until the tracker's matrix rebuild runs, and 0 after it. So the portal must not go LIVE before that rebuild.
- **Reproduced:** Phase 3 checks 0 and 6 (critic script `gate-after-rebuild.js` on the export; `gate-repro-synthetic`). The critic refined a verifier's "regression" label: portal-2.11.0 also opened on counts, and the 2.12.0 effect comes from the catalog minimums (B-12) meeting stale counts (AC-6).
- **Root cause:** `portalEvidenceGateV1_` opened whenever the matrix counts met the minimums.
- **Repair:** round 8, `6256126` (shared rule G): the gate opens only when the matrix READINESS reads READY FOR VALIDATION or the reason carries `[THRESHOLD OVERRIDE]`; counts never open it. A plain SIGNED OFF row also needs the marker, as in the tracker (this reverses REV2-P5; P27). Round 8b, `79b25e7`: the page shows the server's gate state instead of "Ready to accept" on counts (REV8-W1, medium); a reason needs at least 8 characters of the person's own words, not counting the marker or invisible characters (REV8-W2, medium); the gate uses the row with the exact SKILL ID first (REV8-W5); a test assertion was strengthened (REV8-W6).
- **Verification:** `test/portal-writes-gate-state.test.js` 107/107 (88 fail before the fix), `test/portal-ui-writes-gate.test.js` 70/70 (52 fail before), `portal-clinical` 126/126, and a browser probe of the gate (38/38). On the production export: 0 unsupported openings before the rebuild (36 on the base) and 0 after. The re-review resolved REV8-W1 to REV8-W6.
- **Consequence:** production has 0 READY FOR VALIDATION rows, so every portal approval needs a typed override until the governed matrix rebuild runs (P26). The 31 SIGNED OFF rows need the override to be approved again (P27).
- **Residuals from the round-8 re-review, and how the round 8b cleanup ended them:**
  - Look-alike markers counted as the person's own words, so an override could carry nothing but markers (low). The first cleanup fix made the brackets optional, which turned the bare words into the marker, a High defect (CP-F1). The final rule: the marker is recognised only in brackets (square or full-width), in any case and spacing; the bare words are ordinary words; a reason of markers only is refused. Fixed in `da83144`; re-review ACCEPT.
  - One letter plus punctuation, emoji, digits or combining marks passed the minimum (low), and a real sentence in Arabic, Hebrew, Devanagari or Thai was refused (low, a regression). Now the minimum is 8 letters or decimal digits in any script (CP-P6b, verified; CP-F2, re-review ACCEPT).
  - The marker typed mid-sentence was stored where typed (nit). Now the stored override reason starts with the one canonical marker, and only bracketed markers are removed from the text (CP-F1, re-review ACCEPT).
  - One desk card contradicted itself for a READY row whose SIGN-OFF reads SIGNED OFF (nit): fixed (CP-P6c, verified).
  - "SIGNED-OFF" read as not signed, and with two matrix rows for one skill the first won (nit): any non-blank SIGN-OFF, or a signed twin row, now counts as signed (CP-P6d, verified), except EXPIRED, the tracker's revalidation state (CP-F3, re-review ACCEPT).
  - A gate refusal did not reload a stale screen (nit): it now does, and the typed reason is discarded (CP-P6e, verified).

#### REV3-U1: A stale screen could advance a trainee twice (interface C)
Severity: Low (round-3 review) · Workflow: Division advance, release, close · **Status: Fixed and verified in staging**
- **Observed:** after a failed refresh, a sheet still offered "Advance to Phase 2", and pressing it advanced the trainee again (Phase 2 → 3 → 4 was reproduced). A stale release could clear a trainee whose status had changed.
- **Repair:** round 4, server `671ae0e`: refuses when the phase or status the screen showed is out of date, with "…Nothing was written." Round 4, page `c27c825` and `43176ab`: always sends the shown value and holds writes while out of date.
- **Verification:** `portal-lifecycle` "Stale screens" (8 of 17 failed before) and `portal-ui-stale` "Interface addition C" (18 of 36 failed before) pass; the walkthrough `stale-advance` checks pass with the round-4 server. The page and server must ship together, in one portal build: since round 4 a kept, out-of-date person sheet is stopped from a second advance, release or close only by the server side of interface C (REV4-U5).

#### P3-D9: Three different rules decided whether an urgent concern is open
Severity: Medium (Phase 3) · Workflow: urgent concerns, escalation, release cautions · **Status: Fixed and verified in staging (both projects; REV8-VR1 fixed in the round 8b cleanup); Policy questions P39, P40, P50**
- **Observed:** a concern resolved by text only stayed open on the Medical Director's screen and in the release caution. One closed by DATE CLOSED or a STATUS of "Closed" or "Resolved" kept being escalated daily. One with a STATUS of "Complete" or "No action" left the Medical Director's screen but stayed open on HOME.
- **Reproduced:** Phase 3 check 7 (critic script `urgent-rules.js`, 9 synthetic rows).
- **Root cause:** tracker HOME treated a closed STATUS or a DATE CLOSED as resolved; the 7-day sweep and the deployment preflight tested a column by position, so a no-break space counted as a resolution; the portal ignored RESOLUTION (TCO).
- **Repair:** shared rule U: a concern is resolved only when RESOLUTION (TCO), or its alias RESOLUTION, is non-blank after normalisation; otherwise it is open. When it looks closed (a DATE CLOSED, or a STATUS that begins with a closing word and has no negation) it carries the note "Marked closed, but no resolution is recorded"; the note never changes open or closed. Tracker: round 8 `6fd4a73` (item O4); round 8b `735aa53` (negations, REV8-O7) and `7551055` (the lead's word list, REV8-OR1). Portal: round 8 `105f45f` (item V1); round 8b `63676be` (the lead's word list, H7; "could not be read" only when the concerns really could not be read, REV8-V4).
- **Verification:** `test/tracker-ops-alerts.test.js` 69/69, `tracker-ops-followups` 77/77, `tracker-ops-rereview` 169/169; `test/portal-views-round8.test.js` 124/124 and `test/portal-views-round8b.test.js` 216/216 (a 65-row table of the lead's cases); the urgent-rules harness shows HOME and the sweep following rule U; walkthrough steps `prod-urgent-fixture` and `md-default-sandbox-reads-resolution-column`. The portal re-review accepted (ACCEPT); the tracker's second re-review accepted with fixes that do not concern rule U's open/closed result.
- **REV8-VR1 (nit): fixed in the round 8b cleanup.** The two projects split STATUS into words differently (underscore, apostrophe-joined words, "n't" before a hyphen), so the informational note differed in 84 of 4,865 generated cases; open or closed always agreed. The lead then defined a word for both projects: a run of letters, digits and apostrophes in any script. Tracker `e6d8817` (CT-U) and portal `d750e6b` and `9880a56` (CP-P4) implement it. The cleanup reviews found 0 differences between the projects in 222,818 cases, and 0 between the tracker and a reference written from the contract text in 120,028 cases. A quoted 'not' is one word, so it is not a negation (P50).
- **Production:** urgent concern row 201 has no resolution, so it stays open (A-D03).

#### A-D03: An urgent concern has been open for more than four months
Severity: High · Workflow: urgent concerns · **Status: Production action required**
- **Observed:** `04 URGENT CONCERNS RAW` row 201, filed 2026-07-13, has STATUS, RESOLUTION and DATE CLOSED blank. Its daily reminder went only to the test inbox, and HOME showed 0 open decisions.
- **Repair (code only):** round 1, `2a77c04`: a concern counts as open until it has a resolution, a close date or a closed status. Round 8 replaced this with shared rule U: only a recorded resolution closes a concern (P3-D9).
- **Next step:** the Division Chief of Training reviews it by hand. Nothing is closed automatically.

#### A-D05: Decision-queue closures are not backed by decision records
Severity: High · Workflow: advancement and NRT decisions, audit trail · **Status: Production action required**
- **Observed:** all 26 rows on `12 DECISION QUEUE` are CLOSED, but 22 have no matching same-day record on `16 DECISIONS RAW`, and 3 of the other 4 show a different decision. The decided-on dates on rows 10-26 rise by exactly 1 day per row, and DECIDED BY holds a role, not a person, on all 26 rows.
- **Repair (report-only):** the reconciliation preview lists closed items with no matching decision. Its section 5 lists 21; Phase 3 did not recount that section.
- **Next step:** human review (A-R11).

#### A-D06: Duplicate and unattributable rows on 16 DECISIONS RAW
Severity: Medium · Workflow: decisions, two-key release · **Status: Production action required**
- **Observed:** rows 7-8 repeat rows 5-6, and row 8 lacks PHASE AT DECISION. 4 of 9 decisions have no queue item, and FILED BY holds free text that matches no registry or roster person.
- **Repair:** the preview lists the duplicates. Under rule B', a row with a blank PHASE AT DECISION is not a release key; there is 1 such production row.
- **Values (VERIFIED, F11, counts only):** DECISION is "Approved" 4, "Released" 3 and "Reviewed : No Action" 2; ROLE is "Division Chief of Training" on all 9 rows; ITEM TYPE is Advancement review 7 and NRT outcome 2. None of the 9 FILED BY values (3 distinct) matches the registry's active Division Chief of Training row (Q10).
- **Next step:** settle the duplicates and turn on verified email collection (B-08, Q8).

#### A-D09: Most skill evidence was rejected for a reason that no longer applies
Severity: High · Workflow: skill sign-off pipeline · **Status: Not fixed; Production action required**
- **Observed:** only 24 of 251 v20.x rows were accepted. 163 were rejected because the catalog row was "not APPROVED", yet all 38 catalog rows are now approved; 64 more were rejected for a missing narrative, and 23 for FTO scope.
- **Repair:** the reconciliation preview lists the rows whose catalog row is now approved.
- **Why not fixed:** the approved re-validation path that would append new validation events (A-R08) was not built in rounds 1-8. Re-validation needs Training Division approval, with the criteria unchanged.

#### A-D14: Queue rows marked RECORDED with no sign-off record
Severity: Medium · Workflow: skill sign-off audit · **Status: Production action required**
- **Observed:** 22 queue rows marked RECORDED have no `21 SKILL SIGN-OFF LOG` row (set by portal-1.3.0). One REQUEST ID appears twice in the log, and 17 older sign-offs have no SKILL ID.
- **Repair:** portal sign-offs now write the log before the queue (AC-6.a-c), and the preview lists RECORDED rows with no sign-off. Phase 3 recounted 22 such rows (check -1, PASS).
- **Next step:** human review. Nothing is fixed automatically.

#### P3-O1: The portal's "Sync matrix from evidence" cannot clear stale counts
Severity: Low (Phase 3 verifier) · Workflow: skills status · **Status: Fixed and verified in staging in the round 8b cleanup (CP-P9, CP-P10; LAST DATE fix CP-F4 re-review ACCEPT); Policy questions P52, P53**
- **Observed:** on the production matrix the sync recounts 2 rows and leaves 45 rows whose counts no ACCEPTED evidence supports, while reporting success. `evidenceAcceptedV1_` counts LEGACY IMPORT and blank results as accepted, unlike the tracker, and treats every row as accepted when the "VALIDATION RESULT" header is missing; the tracker renamed that header in v20.4. The round-8 operations fixer asked the portal owner to fail closed.
- **Round 8:** no stream changed it.
- **Repair (round 8b cleanup):** portal `d750e6b` (P9) and `9880a56` (P10): the sync now counts exactly what the tracker's matrix rebuild counts. Only a VALIDATION RESULT of "ACCEPTED", as written, counts, and only successful rows at stage P or I. If any column the count reads is missing, the sync refuses and writes nothing. A row whose counts no ACCEPTED row supports is left as it is and reported, never reported as success. `da83144` makes LAST DATE match the tracker for dates before 1970 (CP-F4).
- **Verification:** `test/portal-clean-evidence-count.test.js` (17 of 29 checks fail on `8f5ad76`; 26 of 57 on `d750e6b`), including a parity check that runs the tracker's own function. The cleanup review found 0 differences in counts and stage over 48,000 fuzzed rows, and the sync refused with every book unchanged in 42 of 42 runs with a column missing.
- **Still by design:** the sync does not clear counts that no ACCEPTED row supports; it reports them. The tracker's governed rebuild is the route that corrects them (AC-6). On production, counts that rested on blank or LEGACY IMPORT rows now move to the tracker's values when a Division user runs the sync (P53).

#### P3-O2: An editor-only cleanup closes Medical Director items without a Medical Director filing
Severity: Low (Phase 3 verifier; pre-existing) · Workflow: clinical disagreement · **Status: Fixed and verified in staging in the round 8b cleanup (CT-T10, CT-T2, CT-F2 to CT-F4)**
- **Observed:** the editor-only backfill cleanup (`applyBackfillCleanupV20_1`, confirmation word "CLEAN BACKFILL") closes open "Clinical disagreement : Medical Director review" items on `12 DECISION QUEUE` with no Medical Director filing. It writes "Closed : trainee released" by "System" for any open item whose trainee is closed on the master, also when only the name on tab 12 is misspelt. The round-8 operations re-review added that it would also close a re-enrolled trainee's open items.
- **Round 8:** no repair was recorded.
- **Repair (round 8b cleanup):** tracker `8824c64` (T10): Medical Director items are always left open; "trainee released" needs the name on the master with every row inactive; a name on no master row is listed and left open; an item already closed by STATUS is not closed again. `e6d8817` (T2): a re-enrolled trainee is not closed. `4649fe1`: the Medical Director test is a superset of the portal's Medical Director list (F2); apply closes a row only if every cell still reads as planned (F3), and lists every row it closed (F4).
- **Verification:** `test/tracker-cleanup-round8b.test.js` sections "T10" (11 checks fail on `a539466`) and "F2" (15 of 17 fail on `8824c64`). The cleanup re-review (ACCEPT) found that over 300,000 generated rows, every item the portal routes to the Medical Director is left open. On the production export (counts only) the queue has 26 items, all closed, so the cleanup would close 0.
- **Still advised:** run the preview first, and have a person review what it lists (section 4.1, action 23).

#### AC-9: Decisions do not carry a verified actor
Severity: not rated (acceptance check 9; Phase 3 check 9 FAIL) · Workflow: decision audit trail · **Status: Fixed and verified in staging for new sign-off rows (PERSON ID; one rule in both projects since the round 8b cleanup); Not fixed (identity tier, queue closures, history); Policy questions P22, P29**
- **Observed:** portal sign-offs carry no identity-tier stamp, and the queue's DECIDED BY holds typed names on 49 rows and emails on 45 (Phase 3 check 9). On `21 SKILL SIGN-OFF LOG`, DECIDED BY PERSON ID is filled on 31 of 68 rows (A-D14), and both projects wrote the signed-in email into that column.
- **Repair:** round 8, portal `6256126` (item P4) and tracker `df45622` (fixer item F7, added at the lead's request): a new sign-off row records the registry PERSON ID when exactly one active registry row has the actor's email, otherwise the email. Only new rows change. The identity tier is recorded only in the `PORTAL AUDIT` detail; no column was added.
- **Verification:** `test/portal-writes-signoff.test.js` 82/82 (fails on the base) and the tracker's `tracker-release-keys` sections for F7. In production one email is on two active registry rows (a LEADER and an FTO row); that person gets the email, not a guessed PERSON ID (P24).
- **REV8-KR5 (info): fixed in the round 8b cleanup.** At `8f5ad76` the two projects read the rule differently: the tracker took the one active row with the email; the portal took "exactly one distinct PERSON ID", and the projects read ACTIVE differently. They differed only for duplicate rows sharing an ID or rows with a blank ID. The lead's contract note sets one rule for both projects: ACTIVE "N" or "No" (any case, invisible characters removed) is inactive, and the PERSON ID is used only when exactly one active row has the email and its PERSON ID is non-blank. Tracker `e6d8817` (CT-T5 / CT-T8a) and portal `d750e6b` (CP-P3) implement it against a shared 26-case table. The portal cleanup review found both projects agree on 1,500 of 1,500 random registries.
- **Why the rest is not fixed:** decision-queue closures still record a role or a typed name (A-D16, A-R09), and no historical row was changed. See also B-08 and P3-D6 for who filed a decision.

#### A-D20: Fill-handle dates in 15 SKILL CATALOG
Severity: Low · Workflow: skill catalog governance · **Status: Not fixed**
- **Observed:** EFFECTIVE DATE rises by exactly 1 day per row across all 38 rows.
- **Why not fixed:** no repair requirement or repair was recorded.

### 3.4 Calculations, queues, dashboards and reports

#### B-03: An unreadable tracker was shown as zeros
Severity: Critical · Workflow: every portal screen · **Status: Fixed, live behaviour BLOCKED**
- **Observed:** with the book unopenable, Division saw zeros, the Medical Director saw no open concerns, and an FTO was told "not on the roster". Nothing checked the Drive trash, so a trashed book that still opens would show frozen data as current (INFERRED).
- **Reproduced:** B harness section B-P1 and acceptance checks 1.c and 1.d.
- **Root cause:** a failure to open the book was swallowed and treated like a missing tab.
- **Repair:** round 1, `061a504` and `3b3c15b`: typed errors and a blocking "tracker is in the Drive trash" screen that says how to fix it. Later rounds: a warning instead of failing open when Drive cannot answer (REV1-P6, `58ce1ca`), shown to every role (REV2-P4, `1557c32`), as a note rather than a red error (REV3-U6, `867872a`).
- **Verification:** `portal-safety` B-03, `portal-ui-book-error` (30 checks), `portal-ui-notices` (33 checks), the walkthrough book-state checks on 3 devices, B-P1 and acceptance 1.c pass; the reviewers verified them. Phase 3 check 1 passed again in staging.
- **Related:** what this meant during the outage is OPS-7. A second book listed for merging had no such check until round 8 (P3-D11).

#### AC-11: Dashboards counted cleared and closed trainees
Severity: not rated (acceptance check 11) · Workflow: HOME, analytics, alerts · **Status: Fixed and verified in staging; recorded figures BLOCKED**
- **Observed:** the master has 4 active trainees, but HOME showed 11, the dashboard 12 and analytics "Delayed 9". 7 of 8 HOME overdue items were for cleared or closed people, and HOME showed 2 decisions due while 0 were open.
- **Root cause:** each consumer decided "active" for itself, and the HOME panel was not refreshed daily.
- **Repair:** round 1, `2a77c04` (one definition of "active"); round 2, `a5bfa79` (REV1-T3: one closure rule, filtered reminders); round 3, `f0eb456` (REV2-T6: readers go past row 44).
- **Verification:** `tracker-dashboards` and `tracker-view-rows` (9 of 10 checks failed before) pass; the reviewers verified them.
- **Not reproduced:** the figures recorded on 11-22 do not follow from this code or from v20.7.1 on the snapshot; the cause is BLOCKED.
- **Phase 3 (check 11, FAIL):** the restored book still shows the figures frozen on 2026-11-22 (HOME tiles 11, 13, 0 and 0; dashboard 12 active) against 4 active trainees (F12). After one daily run of this build on the export, HOME reads 4, 6 and 1, and the analytics check finds 0 mismatches; the 6 includes a cleared trainee (P3-D15). Supervisors saw no trainees (P3-D10). No verifier checked filter controls against source counts.
- **Not fixed:** the status engine's column-N SKILLS READY formula is written for rows 5-44 only, so engine rows past 44 get no count until a human approves extending the template (round 2 left it, because that round made no sheet-formula changes).

#### AC-11.dash: The 10 TRAINING DIVISION DASH formulas count every engine row
Severity: not rated · Workflow: Division dashboard · **Status: Production action required; Policy question**
- **Observed:** the template formulas (Active trainees, BY LEVEL) count cleared and closed people. No code writes them, so the round-1 repair could not change them.
- **Next step:** approve the formula edit, and optionally re-run `installRosterBoard`.

#### A-D04 / B-13: The 12 DECISION QUEUE header is one column off
Severity: High / Medium · Workflow: decision queue, health check · **Status: Fixed and verified in staging (code); Production action required (live header)**
- **Observed:** in the live header, column E is blank and every label from "Due" onward sits one column to the right of its data; STATUS sits over an empty column J.
- **Reproduced:** B harness section B-T2 and the snapshot.
- **Root cause:** an earlier repair inserted "OWNER" instead of filling the blank cell.
- **Repair:** round 1, `f18d5d4`: the repair now fills the blank cell, the health check flags the live shape, and readers use fixed positions. A read-only preview and a token-gated header-only repair are provided; the repair has not been run.
- **Verification:** `tracker-persistence` B-13/A-D04 and B-T2 pass; the reviewer verified them.

#### B-15 / A-D13: The 20 SKILL VALIDATION QUEUE is padded to 2,085 rows
Severity: Low / Medium · Workflow: skill sign-off queue · **Status: Fixed and verified in staging for a clean or new queue; on the live shape appends still land below row 2085; Production action required / Policy question**
- **Observed:** 95 rows are real and 1,986 hold only an unticked checkbox; new requests land below the padding.
- **Reproduced:** B harness section B-T6 and the snapshot.
- **Root cause:** a migration armed checkboxes down to the last row of the sheet.
- **Repair:** round 1, `f18d5d4`: appends go after the last real row, and checkboxes are armed only on written rows. Round 2, `3e9f794` (REV1-T2): the preview reports the real live shape (rows 99-2084). Appends stay below the stray row at 2085, because reusing the gap could not be shown safe without live Sheets.
- **Verification:** `tracker-persistence` B-15, including the production shape, passes; the reviewers verified it.

#### A-D15: A header rename clashed with the header guard
Severity: Medium · Workflow: queue maintenance · **Status: Fixed and verified in staging**
- **Observed:** renaming the column to "Ready since" made the guard refuse the sheet: 26 BLOCKERs between 08-24 and 08-28.
- **Repair:** round 1, `f18d5d4`: the guard accepts the display alias, and a genuinely different header is still refused.
- **Verification:** `tracker-persistence` A-R12 passes; the reviewer verified it.

#### B-12: Progress bars and gates used invented thresholds
Severity: Medium · Workflow: skills progress display, approval gate · **Status: Fixed and verified in staging**
- **Observed:** bars showed 3/2/2/2 targets, while the production catalog requires 1/1/1/1 for all 38 skills, so every production bar was wrong.
- **Reproduced:** B harness section B-P9.
- **Repair:** round 1, `ea440e1`: the minimum comes from the matrix, else from `15 SKILL CATALOG`, else none is shown.
- **Verification:** `portal-clinical` B-12 and B-P9 pass; the reviewer verified them. See REV1-P2 for how this interacted with the approval gate.

#### AC-6: Skill-matrix counts are not supported by the evidence
Severity: not rated (acceptance check 6; Phase 3 check 6 FAIL) · Workflow: skills progress · **Status: Fixed and verified in staging (cause and preview); Production action required (governed rebuild); Not fixed (portal-side causes)**
- **Observed:** 45 of 196 matrix rows show counts that no accepted evidence supports and that contradict their own readiness. Phase 3 recounted independently: 45 rows with wrong counts, 57 expected rows missing (EMT 19, Paramedic 38), 36 readiness cells inconsistent with the catalog minimums and 35 NOT STARTED rows with counts. A rebuild in the emulator gives 253 rows with none of these problems.
- **Root cause (round 8, item O6):** the matrix is rebuilt only by an accepted skills submission, a sign-off decision, an edit to master column A, or the menu. The last skills evidence arrived on 2026-08-20 (A-D10), so nothing rebuilt it since. The portal no longer writes readiness (B-05). Its sync counted by its own rule until the round 8b cleanup; it now counts as the tracker's rebuild does and leaves unsupported counts for that rebuild (P3-O1).
- **Repair:** round 8, `6fd4a73`: a read-only `previewSkillMatrixRebuildV20_8` and a daily drift check. On the export the preview reads: add 57, change 92, leave 104, remove 0; all 18 holds and all 31 sign-offs kept (29 gain a SIGNED DATE). Round 8b, `735aa53`: the drift check writes one log row and a health-check line instead of a daily mail (REV8-O4); the preview names the sign-off log correctly (REV8-O3) and lists holds on duplicate rows (REV8-O6). `7551055` (REV8-OR4): the headline no longer says "ALL KEPT" when a duplicate row holds a hold or sign-off.
- **Verification:** `test/tracker-ops-matrix.test.js` 30/30 (it fails on the base), `tracker-ops-followups` 77/77 and `tracker-ops-rereview` 169/169; the reviews accepted the preview once the fixes listed were made.
- **Not fixed:** the production rebuild is a governed step that needs the owner's approval and a backup; it has not run (section 4.1, action 13). It must run before the portal goes LIVE, or every approval needs an override (P3-D3, P26). Adding a trainee through the portal builds no matrix rows, and a LEVEL typed after the name never builds them in the tracker (INFERRED); both were passed to their owners and are not recorded as changed.

#### C-D11: The supervisor "hot tonight" count counted findings, not people
Severity: Low · Workflow: supervisor screen · **Status: Fixed and verified in staging**
- **Observed:** the header said "2 hot tonight" while one trainee was flagged.
- **Repair:** round 1, `ea440e1`: it counts trainees whose urgency is due or soon.
- **Verification:** `portal-clinical` D11 passes; the reviewer verified it.

#### A-R10: TEST delivery mode was not visible
Severity: High (A-D02) · Workflow: health check, HOME · **Status: Fixed and verified in staging**
- **Observed:** the health check listed TEST mode as one BLOCKER among many, and HOME showed nothing.
- **Repair:** round 1, `2a77c04`: the health check's first line is the delivery mode. Round 2, `3c47b1d` (REV1-T8): the HOME status line reads "DELIVERY : TEST MODE (test inbox only)".
- **Verification:** `tracker-dashboards` A-R10 passes; the reviewers verified it. The mode itself is OPS-2. One alert ignored the mode until round 8 (P3-D7).

#### P3-D7: In TEST mode, one alert still reached a real person
Severity: Medium (Phase 3) · Workflow: alerts in TEST mode · **Status: Fixed and verified in staging**
- **Observed:** the bulk-mail truncation notice was sent straight to the configured training officer address, bypassing the test-inbox routing. When the daily mail quota reached its reserve, a real person was mailed, with a list of trainees, while every other alert went to the test inbox. Pre-existing; it has never fired in production (0 BULK MAIL TRUNCATED rows).
- **Reproduced:** Phase 3 checks 0 (scenario B1: the status cards and the supervisor digest each sent 1 mail to a non-test address) and 7.
- **Root cause:** `reportBulkTruncationV20_2_` called the mail service directly instead of the shared `sendMail_`.
- **Repair:** round 8, `6fd4a73` (item O2): the notice goes through `sendMail_`.
- **Verification:** `test/tracker-ops-alerts.test.js` section R10; the release harness on the hashed production structure sends the notice to the test inbox only. The review accepted it.

#### P3-D10: Supervisors saw no trainees, and the digest put everyone under UNASSIGNED
Severity: Medium (Phase 3) · Workflow: supervisor screen, Monday digest · **Status: Fixed and verified in staging; Production action required (control tab M5:N8); Policy questions P37, P38**
- **Observed:** production `01 TRAINEE MASTER` has no SHIFT column; `22 FTO ROSTER` has one, and it puts 1 active trainee on each of shifts A to D. Every shift-mapped portal supervisor saw 0 trainees, and the tracker digest filed all 4 active trainees under UNASSIGNED.
- **Reproduced:** Phase 3 check 11.
- **Root cause:** the portal took the shift only from a master SHIFT column; the tracker digest took it from an FTO list on the control tab (F5:G29) that nobody maintains.
- **Repair:** shared rule S: the trainee's shift is the master SHIFT, else the assigned FTO's SHIFT on `22 FTO ROSTER`, else unknown. Supervisors see only a count of trainees with no recorded shift; the Training Division sees their names. Tracker: round 8 `6fd4a73` (item O5); round 8b `735aa53` (duplicate names read from the single active row, REV8-O2; shift labels compared without case or spacing differences and escaped in the mail, REV8-O5) and `7551055` (re-enrolled trainees kept, REV8-OR2). Portal: round 8 `105f45f` (item V2); round 8b `63676be` (a SHIFT of only invisible characters is unknown, REV8-V2; a supervisor whose own shift cannot be read no longer sees "All shifts" with every name, REV8-V3).
- **Verification:** `tracker-ops-alerts` 69/69 (a shift supervisor is told how many trainees have no recorded shift, never who), `tracker-ops-followups` and `tracker-ops-rereview`; `portal-views-round8`, `portal-views-round8b` and `portal-ui-views-round8b`; walkthrough step `shift-rule-s`. On the production export, supervisors A to D each see 1 trainee. The re-reviews accepted.
- **Production:** the control tab's supervisor cells (M5:N8) are blank, so the tracker sends the digest to the Training Division copy only: "4 on a shift with no supervisor". Fill them, or decide that the digest uses the configured shift map (P38).
- **Change to note:** a supervisor whose shift cannot be read now sees nobody and is told to have the supervisor list fixed (fails closed; P37).

#### P3-D11: A second workbook was merged without any trash or read check
Severity: Medium, conditional on `PORTAL_OTHER_SPREADSHEET_IDS` being set (production value BLOCKED) · Workflow: portal data sources · **Status: Fixed and verified in staging (REV8-VR2 fixed in the round 8b cleanup)**
- **Observed:** books listed in `PORTAL_OTHER_SPREADSHEET_IDS` were opened with no Drive trash check, and every failure was swallowed. A trashed second book was merged into trainee records as if current; an unreadable one silently dropped its rows.
- **Repair:** round 8, `105f45f` (item V3): the same trash and read checks as the main book. A trashed or unopenable book is left out, and every role's screen gets a warning that names the book by its place in the list, never by file id; a tab that fails to read is reported. Round 8b, `63676be`: the merge tool reports each book it cannot bring across (REV8-V5), and the record, person and report screens carry the warnings (REV8-V6).
- **Verification:** walkthrough step `other-book` on 3 device sizes; `portal-views-round8` and `portal-views-round8b`. The re-review accepted (ACCEPT).
- **REV8-VR2 (nit): fixed in the round 8b cleanup.** The report printed each warning under the label "Not in this report:", which read oddly for a caution. Since `d750e6b` the "could not confirm" caution is printed under "Note:" (CP-P7b, verified).

#### P3-D15: HOME counted an audit flag for a cleared trainee
Severity: Low (Phase 3) · Workflow: HOME, daily checks · **Status: Fixed and verified in staging**
- **Observed:** HOME NEEDS ACTION (cell D7) and the daily "Audit Flags Standing" count included a standing flag for a trainee cleared to independent practice: 6 against an expected 5 on the production shape.
- **Repair:** round 8, `6fd4a73` (item O3): flags are kept only for active trainees; a name not on the master is kept, so no flag is hidden for want of a match. Round 8b, `735aa53` (REV8-O2): a flag is dropped only when no master row of that name is active.
- **Verification:** `tracker-ops-alerts` and `tracker-ops-followups`; the release harness on the production shape gives D7 6 to 5.

#### REV8-OS1: With two active rows of one name, a status card can go to the wrong person
Severity: Medium (round-8 operations second re-review; latent, pre-existing) · Workflow: trainee status cards · **Status: Fixed and verified in staging in the round 8b cleanup (CT-T6)**
- **Observed:** `traineeStatusCards` looks up the trainee's email by normalised name, and the last active row wins. With two active master rows of the same name, one person's card goes to the other person's address. Production has 0 duplicate master names.
- **Round 8:** found in the last re-review of the operations stream; no repair at `8f5ad76`.
- **Repair (round 8b cleanup):** tracker `e6d8817` (T6): a name with more than one active master row gets no card and is listed, with the reason, on a Training Division copy. A re-enrolled trainee gets exactly one card, from the view row that sits on the active master row.
- **Verification:** `test/tracker-cleanup-round8b.test.js` section "T6" (6 checks fail on `8f5ad76`); verified by the tracker cleanup review.

#### P3-O4: The Division's PDF report shows "Skills signed 0 / 0" before Phase 4
Severity: Minor (Phase 3 verifier; pre-existing) · Workflow: Division PDF trainee report · **Status: Not fixed**
- **Observed:** the report header shows "Skills signed 0 / 0" for every trainee not in Phase 4 (and for cleared or closed trainees), while the same report's skills matrix lists signed-off skills.
- **Why not fixed:** no repair is recorded in round 8 or in the round 8b cleanup.

#### REV2-T2: Operator messages named functions staff cannot run
Severity: Low · Workflow: operator instructions · **Status: Fixed and verified in staging**
- **Observed:** messages told staff to run private functions, which do not appear in the editor's Run list.
- **Repair:** round 3, `99b5f22`: the messages name public functions.
- **Verification:** `tracker-operator-messages` (6 of 11 checks failed before) passes; the reviewer verified it.

#### AC-15: The version string cannot identify the deployed build
Severity: not rated (acceptance check 15; Phase 3 check 15 BLOCKED) · Workflow: deployment verification · **Status: Fixed in code by build hashes (P3-D16); Production action required**
- **Observed:** `Code.gs` changed twice after v20.7.1 (`3a663c0`, `f41d7f4`) with no version bump, so the version string cannot identify the deployed tracker build. The portal's /exec URL is unknown, and the live check is BLOCKED.
- **For this release:** the versions were held at v20.8.0 and portal-2.12.0 through every repair round. Since round 8 both projects print a build hash (P3-D16). After the paste, compare both hashes with the ones built from the final commit (section 4.1, action 18).

#### P3-D16: The tracker had no build hash
Severity: Low (Phase 3) · Workflow: deployment verification · **Status: Fixed and verified in staging (check-only build mode added in the round 8b cleanup)**
- **Observed:** the tracker reported v20.8.0 for at least 4 materially different integration builds (`5adf213`, `0dd9c77`, `642c923`, `6e95dc1`) and had no build hash, so a paste could not be tied to the tested commit from inside Apps Script. An earlier staging demo file is also labelled portal-2.12.0 but is not this build.
- **Repair:** round 8, `590e8e6` (shared rule B): `tools/build-tracker.js` stamps `SCEMS_BUILD`, the first 8 hex characters of a sha256 of the source, the same method as the portal's `PORTAL_BUILD`. The version report and the health checks print "v20.8.0 build <hash>". Round 8b, `eb34520` (REV8-A6): the test runs the real build tool on a temporary copy instead of checking itself.
- **Verification:** `test/tracker-access-build.test.js` 15/15 (a deliberate mutation fails 2 checks). At `8f5ad76` a rebuild of both bundles gives identical files. The access workflow review warned that git merges `Code.gs` without a conflict and can leave a stale stamp (REV8-AW5); only a rebuild catches it.
- **Round 8b cleanup:** `tools/build-tracker.js --check` now exists and writes nothing (P3-O3: CT-T11, CT-F5, CT-F6, CT-R2, CT-R3). It catches the stale stamp that REV8-AW5 warned about. At `54f36cc` it exits 0 (build `c891508e`), and the portal one-file check reports its build `4fb98e47` up to date. The hash the Phase 3 critic recorded (`a7fd1620`) belongs to `6e95dc1`; read the hashes from the final commit.

#### P3-O3: Test-harness and build-tool gaps
Severity: Low (Phase 3 verifier; test infrastructure) · Workflow: verification · **Status: Build tool fixed and verified in staging in the round 8b cleanup (CT-T11, CT-F5, CT-F6; CT-R2 and CT-R3 re-review ACCEPT); Not fixed (harness gaps)**
- **Observed:** the staging emulator cannot run the tracker's form path, because `Utilities.computeDigest` and `base64Encode` are not emulated, so the walkthrough never takes a form filing through the tracker. Phase 1's acceptance harnesses cannot re-test this build: one calls a function that is now private, and the other has every write refused because its sandbox setup does not match. `tools/build-tracker.js --check` ignores the flag and rewrites `Code.gs`.
- **Repair of the build tool (round 8b cleanup):** tracker `8824c64` (T11): `--check` builds in memory, writes nothing, and exits 1 with a one-line reason when `Code.gs` is stale. `4649fe1`: both modes refuse a source the build plan does not name (F5), and an unknown or mistyped argument exits 2 and writes nothing (F6). `1f2b466`: the write mode decides every refusal before it writes (R2), and `--split` refuses to overwrite existing sources unless `--force` is given (R3). `test/tracker-build-check.test.js` (8 of 10 checks fail on `a539466`; the F5, F6, R2 and R3 sections fail on the commits before their fixes). The cleanup re-review found F5 and F6 resolved; no independent review of `1f2b466` is recorded.
- **Why the rest is not fixed:** no repair is recorded for the emulator's form path or the Phase 1 harnesses in rounds 8 or 8b. The Phase 3 verifiers worked around those gaps with their own shims.

#### C-D12: Staging seed dates were a day early
Severity: Low · Workflow: staging sandbox · **Status: Fixed and verified in staging**
- **Repair:** round 1, `ea440e1`: seed dates are set at noon local time.
- **Verification:** `portal-clinical` D12, run in the America/New_York time zone, passes.

#### REV5-T2: The tracker project's time zone is unverified
Severity: Low (round-5 review) · Workflow: date reading (release keys, evidence dates) · **Status: BLOCKED; Production action required**
- **Observed:** the tracker reads date text in the Apps Script project's time zone. That setting is not in the repository (only the portal's manifest declares America/New_York), so the "local day" reading of rule R6 and of A-D08 is unverified. A round-5 claim that the tests passed in other time zones was vacuous, because the suite sets its own time zone.
- **Next step:** check the tracker project's time zone in the Apps Script editor (section 4.1, action 22).

### 3.5 Usability

#### C-D3: "Their whole record" then Back broke the trainee or person sheet
Severity: Medium · Workflow: FTO and Division sheets · **Status: Fixed and verified in staging**
- **Observed:** after Back, the sheet showed an empty level, "no phase set", 0 evaluations, and "Loading forms…" that never finished, on all 3 devices; the same happened after "I have seen this" then Back.
- **Repair:** round 1, `3b3c15b` and `4bb3fe0`: Back restores the previous context, and late answers are ignored.
- **Verification:** `portal-ui-journeys` D3 and the walkthrough check `fto-record-back-returns-to-sheet` pass on 3 devices.

#### C-D4: "Got it" had no busy state, and a double tap acknowledged twice
Severity: Low · Workflow: trainee coaching acknowledgement · **Status: Fixed and verified in staging**
- **Repair:** round 1, `3b3c15b`: a busy guard and "Saving…" text, and the same note is no longer shown twice.
- **Verification:** `portal-ui-journeys` D4 and the walkthrough `ack-*` checks pass.

#### C-D5: A raw JavaScript date string appeared on the trainee home
Severity: Low · Workflow: trainee home · **Status: Fixed and verified in staging**
- **Repair:** round 1, `ea440e1`: the date is shown as "N days ago" text.
- **Verification:** `portal-clinical` D5 and the walkthrough check `trainee-home-no-raw-date-strings` pass.

#### C-D6: A refused stale decision left the stale screen up
Severity: Low · Workflow: Division decide · **Status: Fixed and verified in staging**
- **Observed:** after the server said "…not OPEN. Nothing was written.", the decision screen stayed up with its buttons enabled.
- **Repair:** round 1, `3b3c15b`: a stale refusal reloads the desk. Round 2, `42fad03` (REV1-U2): exact matching, so an ordinary write failure no longer loses the typed reason. Round 3, `86c3838` (REV2-U4): tests for the error-prefix forms.
- **Verification:** `portal-ui-journeys` D6 and the walkthrough check `stale-tab-refreshes-after-refusal` pass. The live error-prefix format is BLOCKED; both forms are tolerated.

#### C-D7: The Division Menu tab was off-screen on iPhone 13
Severity: Low · Workflow: Division on phone · **Status: Fixed and verified in staging**
- **Repair:** round 1, `3b3c15b`: tabs shrink to fit at widths of 480 px and below.
- **Verification:** `portal-ui-journeys` D7 and the walkthrough tab checks at 390 px pass. Real devices are BLOCKED.

#### UI-GAP-1: Detail loads could stay on "Loading…" forever
Severity: not rated · Workflow: trainee and person sheets · **Status: Fixed and verified in staging**
- **Observed:** a second trainee opened during a load was never requested, a failure only showed an alert, and an answer could repaint another sheet and wipe typed text.
- **Repair:** round 1, `3b3c15b`: loads are tracked per person, a failure gets a Try again button, and the draft is kept.
- **Verification:** `portal-ui-journeys` "Detail loads" passes.

#### UI-GAP-2: A failed Division inbox load stayed on "Loading inbox…"
Severity: not rated · Workflow: Division inbox · **Status: Fixed and verified in staging**
- **Repair:** round 1, `3b3c15b`: the error is shown with a Try again button.
- **Verification:** the `portal-ui-journeys` inbox section passes.

#### UI-GAP-3: Save states were missing on several actions
Severity: not rated · Workflow: assignment, form-wait clear, menu tools, report · **Status: Fixed and verified in staging**
- **Repair:** round 1 added the save states; round 2 added tests for them (REV1-U6).
- **Verification:** only the assignment state had a test in round 1. The round-2 tests were written after the fix, so they pass on the old page too; instead of failing before the fix they were mutation-checked, and the round-2 reviewer confirmed the mutants are caught. The `portal-ui-journeys` sections pass.

#### REV1-U3: A failed refresh after a stale refusal left "Refreshing…" on screen
Severity: Low · Workflow: all roles · **Status: Fixed and verified in staging**
- **Observed:** an alert then said "Anything you just saved is saved" although nothing had been written, and menu tools stayed stuck on "Working…".
- **Repair:** round 2, `42fad03`: a "Could not refresh" screen with a Try again button.
- **Verification:** `portal-ui-journeys` and the walkthrough check `menu-tool-refresh-fails` pass.

#### REV1-U4: A filed coaching note could be filed twice
Severity: Low · Workflow: FTO coaching · **Status: Fixed and verified in staging**
- **Observed:** if the refresh after filing failed, reopening the trainee showed the filed note again, ready to file.
- **Repair:** round 2, `42fad03`: the draft is cleared on success.
- **Verification:** `portal-ui-journeys` passes.

#### REV2-U1: The footer said "Invented people" when the data might be real
Severity: Low · Workflow: STAGING mode away from the sandbox · **Status: Fixed and verified in staging**
- **Repair:** round 3, `76526b7`: the sandbox wording appears only on the sandbox; elsewhere it says "read only. The records shown may be real."
- **Verification:** `portal-ui-maywrite` (7 checks failed before) and the walkthrough `footer-*` checks pass.

#### REV2-U2/U3, REV3-U2/U3: Refresh-failure takeover and "saved" wording
Severity: Low · Workflow: all roles · **Status: Fixed and verified in staging**
- **Observed:** in round 2, a failed refresh wiped the context of a write still in progress, so its refusal was never shown. In round 3, "Your change was saved" appeared over a newer action, or after a tool that had done nothing.
- **Repair:** round 3, `82da2d6` and `80d7b5d`; round 4, `2b170d8`: "saved" is shown only after silent saves, never over a newer action. Round 4, `536dd37`: a test for the context guard that no UI test covered (REV3-U5).
- **Verification:** `portal-ui-journeys` and the `portal-ui-stale` "review3 UI 2/3" sections failed before and pass after; the reviewers verified them.

#### REV3-U4: A successful refresh discarded what the person was typing
Severity: Low (it existed before this repair) · Workflow: reflection, advance reason · **Status: Fixed and verified in staging**
- **Repair:** round 4, `1e84135` and `1d4c4e7`: the screen of a person who has moved on is kept, with a "Desk updated" strip.
- **Verification:** `portal-ui-stale` "review3 UI 4" (24 checks) passes. The remaining case, moving on while a write is in progress, was fixed in round 5 (REV4-U3).

#### REV3-U6: The Drive-trash caution appeared under a red error heading
Severity: Low · Workflow: Division and Medical Director screens · **Status: Fixed and verified in staging**
- **Repair:** round 4, `867872a`: the caution is shown as a plain note.
- **Verification:** `portal-ui-notices` "review3 UI 6" and the walkthrough check `book-unconfirmed-notice-plain` pass for all 5 roles.

#### REV4-U1: Typed text is lost when the page goes out of date
Severity: Medium · Workflow: trainee reflection, FTO coaching · **Status: Fixed and verified in staging; later findings below**
- **Observed:** after a failed refresh, every write is refused and the screen is replaced, so a typed reflection or coaching note is lost. Before round 4, these writes went through.
- **Repair:** round 5, `8b47c28` and `e56da3c`: a write held on an out-of-date page holds only the write; the screen and the typed text stay, and a coaching note not yet filed survives a read of the desk.
- **Verification:** `test/portal-ui-write-gates.test.js` 180/180 (new in round 5) and `portal-ui-stale` 158/158; a new walkthrough step checks that typed text is kept (walkthrough 540 checks, 0 failed). The round-5 reviewer verified it and found REV5-U1 and REV5-U2.

#### REV4-U2: The "Read the desk again" button can race with a write
Severity: Low · Workflow: all roles · **Status: Fixed and verified in staging; later findings below**
- **Observed:** pressed while a write is in progress, an older answer can overwrite newer data and clear the out-of-date mark. Interface C on the server still refuses a resulting second advance.
- **Repair:** round 5, `3cc191c`: an older answer is ignored, and the button is off while a write is in flight. Round 6 extended this (REV5-U1).
- **Verification:** `portal-ui-write-gates` and `portal-ui-stale`; the round-5 reviewer verified it.

#### REV4-U3: Typed text is lost when the person moves on during a write
Severity: Low (it existed before this repair) · Workflow: "Got it", menu tools · **Status: Fixed and verified in staging; later findings below**
- **Observed:** when the write returns, the reload repaints whatever screen the person is on, over the form they are typing in.
- **Repair:** round 5, `ff9d2ca` and `3d88d83`: a write records where it was sent from, and its answer does not take over a screen the person moved to; a form typed into meanwhile can be sent once the write answers.
- **Verification:** `portal-ui-write-gates` and `portal-ui-stale`; the round-5 reviewer verified it and found REV5-U3.

#### REV4-U4: 14 of the 17 write guards are untested
Severity: Low · Workflow: page tests · **Status: Fixed and verified in staging**
- **Observed:** mutation testing showed that reverting 14 of the 17 out-of-date write guards, the "Read the desk again" race guard or the menu-row restore leaves every UI suite passing.
- **Repair:** round 5, new table-driven `test/portal-ui-write-gates.test.js`. Its fake page re-creates every field on a repaint, as a browser does, so "typed text kept" means the field really survived.
- **Verification:** the round-5 reviewer re-ran the mutations and confirmed they are caught.

#### REV4-U6: Misleading wording on the "Could not refresh" screen
Severity: Low · Workflow: all roles · **Status: Fixed and verified in staging**
- **Observed:** the note says "Read the desk again", but the only button says "Try again", and the heading shows the earlier error as if it were new.
- **Repair:** round 5 (item U5, in `8b47c28`): a held write no longer goes to that screen, and the variant with the misleading note was removed.
- **Verification:** `portal-ui-write-gates`; the round-5 reviewer verified it, but REV5-U4 found a related false note.

#### REV5-U1 / REV6-U1 / REV7-U1: A coaching note could be filed twice
Severity: Medium (rounds 5 and 6), Low (round 7) · Workflow: FTO coaching · **Status: Fixed and verified in staging for the shapes found; Residual (REV7-U1)**
- **Observed:** round 5 review: on an out-of-date page, "Read the desk again" came back on as soon as a write answered, while that write's own refresh was still out. Pressing it then kept the write's screen up, the filed note stayed in its box, and one keystroke later it could be filed twice (REV5-U1). Round 6 review: when the FTO was no longer on the note's sheet, a draft that held the filed note plus more text survived with the filed sentences in it, so one press filed them again (REV6-U1, a regression from round 6).
- **Repair:** round 6, `6a8fbc4`: the button stays off while any read of the desk is out. Round 7, `0b39bf7`: a filed note is spent wherever it is, even with more typed after it.
- **Verification:** `test/portal-ui-write-answers.test.js` 72/72 (round 6) and 148/148 (round 7; 46 of the new checks fail on the round-6 page); walkthrough 540 checks, 0 failed. The reviewers verified each round.
- **Residual (REV7-U1, low; existed before round 7):** other edits to the note being sent, on a reopened sheet, still leave the filed sentences in the draft with "File coaching" on: deleting the final full stop to carry on, deleting the last words, adding text in front, or fixing a typo. One press files them again. Round 8 made the server answer "Already saved" only for an identical text (P3-D8), so an edited note is filed as a new one.

#### REV5-U2 / REV6-U3 / REV7-U2: What the person typed was not always kept, and the page said it was
Severity: Low · Workflow: FTO coaching, Division advance · **Status: Fixed and verified in staging (drafts, wording); Policy question P47 (typing on the note's own sheet)**
- **Observed:** a coaching draft typed on a kept sheet after a read of the desk was saved only to the old sheet, so leaving and reopening cut it back (REV5-U2). After a write was held on the Advance form and the person went Back, the note said "Nothing you have typed is lost", but the reason had been discarded (REV6-U3).
- **Repair:** round 6, `1d87943` (drafts typed after a read of the desk are kept). Round 7, `99e4db7`: after leaving a held form the note says "What you typed on the form you left was not kept."
- **Verification:** `portal-ui-write-answers` 72/72 and 148/148; the reviewers verified it.
- **Policy question (REV7-U2, low):** on the note's own sheet, anything typed in the box while the note is sending is discarded when it answers, while the same typing is kept if the FTO steps away first. A code comment describing this is wrong (P47).

#### REV5-U3: Reopening the same screen counted as "never moved"
Severity: Low · Workflow: reflection, coaching · **Status: Fixed and verified in staging**
- **Observed:** whether the person had moved on was decided by screen-object identity, so leaving a form and reopening it for the same thing counted as never having moved. The first reflection's receipt replaced a second reflection being typed.
- **Repair:** round 6, `2fba5b4`: screens are numbered as they are opened.
- **Verification:** `portal-ui-write-answers`; the round-6 reviewer verified it.

#### REV5-U4: The "Out of date" note promised text that had been lost
Severity: Low · Workflow: all roles · **Status: Fixed and verified in staging**
- **Observed:** after a write was held and the person left the form, the "Out of date" note on every screen still said that what they typed was still there.
- **Repair:** round 6, `679a23f`: the held-write note applies only to the screen where the write was held.
- **Verification:** `portal-ui-write-answers`; the round-6 reviewer verified it. The general wording was corrected in round 7 (REV6-U3).

#### REV6-U2: A keystroke re-enabled the send button during the write's own refresh
Severity: Low (existed before round 6) · Workflow: FTO coaching · **Status: Fixed and verified in staging; Residual (test gap)**
- **Observed:** on a page that was not out of date, after a note was filed and its refresh was still out, one keystroke turned the button (still labelled "Saving…") back on, and a press filed the same note again.
- **Repair:** round 7, `864b7fd`: typing on a write's own screen does not re-enable its send button.
- **Verification:** `portal-ui-write-answers` 148/148; the round-7 reviewer verified it.
- **Residual (REV7-U3, nit):** no test pins one guard in this code; removing it would leave the button off after a read of the desk until the next keystroke. The code is correct as written.

#### P3-O5: Supervisor and tab-bar touch targets
Severity: Minor and nit (Phase 3 verifier; pre-existing) · Workflow: supervisor screen, Division on phone · **Status: Not fixed**
- **Observed:** the supervisor screen says "Tap a name for the next move", but the names have no tap action; supervisors may not open records under the access matrix, so the line promises an action that does not exist. The Division tab-bar buttons are 36 px tall on every device, above the checklist's 32 px floor but below the 44-point touch-target guideline; they are the only controls under 44 px.
- **Why not fixed:** no repair is recorded in round 8 or in the round 8b cleanup; the supervisor line is still in the page at `54f36cc`. Phase 3 check 13 passed with these as notes.

### 3.6 Round 8b cleanup

After `8f5ad76` the lead gave each project a cleanup list. It held the findings the round-8 reviews had left open or
passed to another owner, plus the Phase 3 observations P3-O1 to P3-O3. Each branch had an independent review before it
was integrated. Both branches are integrated at `54f36cc`.

- **Tracker, `fix8/clean-tracker`.** `e6d8817` (T1 to T3, T5 to T7, T8a, T8b and the rule U word rule); `a539466`
  (the T8c release write guard and T9); `8824c64` (T10 and T11); `4649fe1` (fixes for review findings F1 to F7 and
  F10); `c48eb5b` (comments only: the Medical Director is named by role); `1f2b466` (fixes for re-review findings R1 to
  R3). Merged into `integrate/p2h` as `228edf6`.
  - The review of `e6d8817`, `a539466` and `8824c64` said ACCEPT WITH FIXES, with two medium findings (F1, F2). The
    re-review of `c48eb5b` said ACCEPT: every finding resolved or documented, and four new low or info items (R1 to R4),
    none a blocker. `1f2b466` fixes R1 to R3 after that re-review; a second independent re-review of `1f2b466` said
    ACCEPT.
- **Portal, `fix8/clean-portal`.** `d750e6b` (P1 and P3 to P9); `9880a56` (a follow-up to P7a, and P10); `da83144`
  (fixes for review findings F1 to F4 and F8). Integrated as `54f36cc`.
  - The review of `d750e6b` and `9880a56` said ACCEPT WITH FIXES. One finding (F1, high) had to be fixed before any
    deploy. The re-review of `da83144` said ACCEPT, with four information notes (R1 to R4), none a blocker.
- **Withdrawn by the lead: tracker T4 and portal P2.** Both would have decided active or inactive on a PROGRAM STATUS
  with invisible characters removed. Both changed the outcome of release-key vectors V60 and V84 (and the tracker's F4
  assertions), which fail closed as written. The lead revised the contract instead: rule K1 and every key computation
  keep reading the status as the cell reads, and a write guard holds release, close and advance (CT-T8c, CP-P8a).
  Production has 0 PROGRAM STATUS cells holding these characters, so the choice changes no production outcome today.
- **The lead's contract notes for the cleanup.**
  - Rule U, what a word is: a run of letters, digits and apostrophes in any script. Every other character separates
    words, including a hyphen. Twelve shared vectors.
  - DECIDED BY PERSON ID: ACTIVE "N" or "No" (any case, trimmed, invisible characters removed) is inactive, and blank
    is active. The registry PERSON ID is used only when exactly one active row has the email and its PERSON ID is
    non-blank; otherwise the email is recorded. The Medical Director rule K2 stays stricter on purpose.
  - Master STATUS (revised): the write guard above.
  - Registry ACTIVE for roles: an ACTIVE cell is read after removing invisible characters, wherever a project treats
    only N or No as inactive.
  - Override intent: added after the portal review's finding F1 (CP-F1).
  - "Invisible characters" in these notes means U+200B to U+200D, U+2060, U+FEFF, U+00C2 and U+00AD, with U+00A0 read
    as a space. U+200E, U+200F and U+180E are not in the set (P41).

**Tracker cleanup.**

#### CT-T1: Names that clean to nothing still joined in four tracker functions
Severity: Low (latent; from the join list in REV8-OR5) · Workflow: skills readiness, flags, queue repair · **Status: Fixed and verified in staging**
- **Was wrong:** a trainee cell of only spaces or invisible characters cleans to nothing. The skill-readiness lookup,
  flag ownership, Explain Flags and the cancelled-queue repair still matched it against other blank names.
- **Fix:** `e6d8817`: a name that cleans to nothing matches nothing. Explain Flags still lists such a flag, with a
  note that its TRAINEE cell holds no visible name.
- **Test:** `test/tracker-cleanup-round8b.test.js` "T1" sections: 26 checks fail on `8f5ad76`.
- **Review:** verified for empty text, spaces and five invisible-character forms.

#### CT-T2: A re-enrolled trainee was treated as closed by four tools
Severity: Low (from REV8-OR2, in files the operations stream did not own) · Workflow: backfill cleanup, stranded decisions, Work my queue, identity report · **Status: Fixed and verified in staging**
- **Was wrong:** these tools called a name closed when any one of its master rows was closed. A re-enrolled trainee
  (an old cleared row and a new active row) counted as closed.
- **Fix:** `e6d8817`: a trainee is closed only when every master row of the name is inactive.
- **Test:** section "T2": 10 checks fail on `8f5ad76`.
- **Review:** verified. The review found that this let two writers record sign-offs for a name with a hidden closed
  status (CT-F1).

#### CT-T3: Rule K1 in the tracker's trainee lookup
Severity: not rated (from the join list in REV8-OR5) · Workflow: advance, close, skill evidence, handover card · **Status: Fixed and verified in staging**
- **Was wrong:** the tracker's trainee lookup refused any name on two master rows. Its registry path took the first
  master row, which could be the cleared one, so a close or advance could write to the old row.
- **Fix:** `e6d8817`: the one active row among several is the record. With two or more active rows the lookup refuses
  ("more than one trainee row matches this name"); with none it behaves as before.
- **Test:** section "T3": 6 checks fail on `8f5ad76`.
- **Review:** verified with a 4,000-case fuzz: no name on several rows resolved to anything but its single active row.
  713 cases that `8f5ad76` resolved now refuse (fail closed), and 230 re-enrolment cases it refused now resolve.

#### CT-T5 / CT-T8a: The tracker's DECIDED BY PERSON ID read only "N" as inactive
Severity: Info (from REV8-KR5) · Workflow: sign-off audit trail · **Status: Fixed and verified in staging**
- **Was wrong:** when choosing a PERSON ID, "No", "no" or "N" with an invisible character counted as an active
  registry row. The projects also had no shared case table.
- **Fix:** `e6d8817`: the lookup reads ACTIVE as the contract note says. The writer is unchanged: the registry PERSON
  ID when exactly one active row has the email and its ID is non-blank, else the email. A shared table of 26 cases
  (P01 to P26, synthetic addresses only) is used by both projects' tests.
- **Test:** section "T5 / T8a": 8 checks fail on `8f5ad76` (cases P14 to P17).
- **Review:** verified; the table matches the contract text.

#### CT-T6: A status card could go to the wrong person when one name had two active rows
Severity: Medium (from REV8-OS1) · Workflow: trainee status cards · **Status: Fixed and verified in staging**
- **Was wrong:** see REV8-OS1. The last active row of the name decided the address.
- **Fix:** `e6d8817`: a name with more than one active master row gets no card. It is listed on a Training Division
  copy with the reason "more than one trainee row matches this name". A re-enrolled trainee gets one card, from the
  view row that sits on the active master row.
- **Test:** section "T6": 6 checks fail on `8f5ad76`.
- **Review:** verified. On the production export the view and engine tabs mirror the master row for row (formula
  counts only), which this relies on.

#### CT-T7: The daily checks keyed some joins on raw text
Severity: Low (from REV7-T1 and the operations second re-review) · Workflow: daily checks · **Status: Fixed and verified in staging**
- **Was wrong:** in the daily checks, the FTO and phase maps, the overdue lookup, the pattern-flag grouping and the
  approved-advancement phase join used the raw name. A spacing, case or invisible-character variant missed its row,
  and names of only invisible characters were grouped as one trainee.
- **Fix:** `e6d8817`: these use the normalised name and skip names that clean to nothing.
- **Test:** section "T7": 8 checks fail on `8f5ad76`.
- **Review:** verified; no extra sheet reads.

#### CT-T8b: A hidden "Closed" status could become the one active row
Severity: Low (from REV8-KR1) · Workflow: close, advance, skill evidence · **Status: Fixed and verified in staging**
- **Was wrong:** a current row whose PROGRAM STATUS is "Closed" with an invisible character inside reads as active.
  Beside an old closed row, rule K1 would make it the one active row, so it could be advanced, given evidence or
  archived. On `8f5ad76`, a close through the registry path archived and cleared the old closed row (synthetic probe).
- **Fix:** `e6d8817`: the lookup never picks a row when any candidate's status hides an inactive word. It refuses,
  names the row and says to retype the cell. Close and advance write nothing.
- **Test:** section "T8b": 8 checks fail on `8f5ad76`, and 12 fail if only the new guard is removed.
- **Review:** verified on the master and registry paths, for Paramedic and EMT.

#### CT-T8c: Release write guard for a PROGRAM STATUS in doubt
Severity: Low (from REV8-KR1; contract note "Master STATUS (revised)") · Workflow: release to independent practice · **Status: Fixed and verified in staging**
- **Was wrong:** after `e6d8817` the release keys still counted the hidden row. A Paramedic was released on two keys
  and an EMT on the Division filing.
- **Fix:** `a539466`: at the two release writes, if any master row of the name has a status that holds an invisible
  character and reads closed once it is removed, nothing is written to the master or the queue item. The tracker logs
  "RELEASE HELD : PROGRAM STATUS IN DOUBT" with a reason naming the row. It mails the Training Division "ACTION
  REQUIRED : Release Held", saying to retype the cell and file again; the filing stays on `16 DECISIONS RAW`. The same
  guard holds advance and close for a name on a single row. Key computation is unchanged: vectors V01 to V91 and the F4
  assertions pass as before.
- **Test:** section "T8c": 14 checks fail on `e6d8817` and on `8f5ad76`.
- **Review:** verified in 108 shapes (three levels, seven invisible characters, the old row above, below or absent,
  and other hidden words). Every shape that `8f5ad76` released is held, and no shape it refused is released. The log
  holds two rows, not one (CT-F7).

#### CT-U: Rule U note: what a word is
Severity: Nit (from REV8-VR1) · Workflow: urgent concerns · **Status: Fixed and verified in staging**
- **Was wrong:** the tracker and the portal split STATUS into words differently, so the informational note "Marked
  closed, but no resolution is recorded" differed in some cases, such as "closed don't-know". Open or closed always
  agreed.
- **Fix:** `e6d8817`: a word is a run of letters, digits and apostrophes in any script, and apostrophes at the edges
  are kept. The hyphen ruling needed no code change and is now tested.
- **Test:** section "U rule U note": 1 check fails on `8f5ad76`. The lead's 65-row table still passes.
- **Review:** an independent reference written from the contract text alone matched on 120,028 fuzz cases with 0
  differences (905 on `8f5ad76`). The portal side is CP-P4.

#### CT-T9: ACTIVE cells read after removing invisible characters
Severity: not rated (contract note "Registry ACTIVE for roles") · Workflow: tracker authorisation · **Status: Fixed and verified in staging; Policy questions P22, P51**
- **Was wrong:** "N" with an invisible character in a registry ACTIVE cell read as active and kept the role. The
  `22 FTO ROSTER` reader treated only "N" as inactive, so "No" also kept the FTO role.
- **Fix:** `a539466`: one reading for the registry (roles and PERSON ID) and the FTO roster: "N" or "No", any case,
  after removing invisible characters, is inactive; blank is active. The Medical Director rule K2 is unchanged.
- **Test:** section "T9": 21 checks fail on `e6d8817`.
- **Review:** verified over 26 values: no ACTIVE value grants more than it did on `8f5ad76`. Production registry and
  roster ACTIVE cells hold only Y or Yes and N, with no invisible characters, so no reading changes today.

#### CT-T10: The backfill cleanup closes only on evidence, and never a Medical Director item
Severity: Low (from P3-O2) · Workflow: clinical disagreement, decision queue · **Status: Fixed and verified in staging**
- **Was wrong:** see P3-O2. The editor-only backfill cleanup closed Medical Director items. It closed an item as
  "trainee released" when the name matched no master row (for example a misspelling), and re-closed items that STATUS
  already showed as closed.
- **Fix:** `8824c64`: Medical Director items are checked first and always left open. "Closed : trainee released" needs
  the name on at least one master row, with every row inactive; a name on no master row is listed and left open. An
  item is open unless DECISION is filled or STATUS reads CLOSED. The preview and apply list what they leave, by counts
  and row numbers. Apply re-reads each row before it writes.
- **Test:** section "T10": 11 checks fail on `a539466`.
- **Review:** verified, with one medium and two low findings (CT-F2 to CT-F4). On the production export (counts only)
  the queue has 26 items, all closed, so the cleanup would close 0 items, before and after.

#### CT-T11: A check-only mode for the tracker build tool
Severity: Low (from P3-O3) · Workflow: deployment verification · **Status: Fixed and verified in staging**
- **Was wrong:** `node tools/build-tracker.js --check` ignored the flag and rewrote `Code.gs`.
- **Fix:** `8824c64`: `--check` builds in memory and writes nothing. It exits 0 when `Code.gs` equals a fresh build,
  stamp included, and otherwise exits 1 with a one-line reason.
- **Test:** `test/tracker-build-check.test.js` (new): 8 of 10 checks fail on `a539466`.
- **Review:** verified for every edit to `Code.gs` tried; findings CT-F5 and CT-F6.

#### CT-F1: Two writers recorded sign-offs for a name whose status is in doubt
Severity: Medium (tracker cleanup review) · Workflow: skill sign-off · **Status: Fixed and verified in staging; Policy questions P54, P55**
- **Was wrong:** after CT-T2, Work my queue and the stranded-decision apply treated an old "Closed / Released" row plus
  a current hidden "Closed" row as a re-enrolled trainee, and recorded a permanent sign-off. `8f5ad76` skipped that
  name, and CT-T8b refuses it on other paths. Production has 0 such rows.
- **Fix:** `4649fe1`: every writer that records for a trainee asks the write guard and skips the name, with its
  reason. This covers Work my queue, the stranded preview and apply, the backfill cleanup, the tab 23 approval, the
  witnessed-skill and advance menus, Skills Quick Log evidence (rejected with the reason) and the handover card (routed
  to the Training Division). The single writer to `21 SKILL SIGN-OFF LOG` also refuses, as a backstop.
- **Test:** section "F1": 32 of 49 checks fail on `8824c64`.
- **Review:** the re-review found it resolved. No writer records a sign-off, accepted evidence, a release, a close or an
  advance for such a name, and there were 0 false holds in 27,898 random lookups. Not held, by design: the intake and
  derived writers (P55) and the overdue reminder (P54).

#### CT-F2: The cleanup's Medical Director test was narrower than the portal's list
Severity: Medium (tracker cleanup review) · Workflow: clinical disagreement · **Status: Fixed and verified in staging**
- **Was wrong:** hand-typed or legacy items that the portal shows the Medical Director, such as "Clinical-disagreement"
  or an OWNER of "M.D.", would still be closed by the cleanup. Items the tracker writes itself were always left.
- **Fix:** `4649fe1`: each cell is read with invisible characters removed, in lower case, with punctuation read as
  spaces. An item belongs to the Medical Director when ITEM holds "clinical", or when ITEM, OWNER, DECIDED BY or STATUS
  names the Medical Director ("medical director", "med director", "physician review", "MD" or "M.D."). Matching too
  much only leaves an item open.
- **Test:** section "F2": 15 of 17 checks fail on `8824c64`, where 407 of 1,337 portal-routed items were closed.
- **Review:** the re-review found it resolved. Over 300,000 generated rows the portal routed 74,307 to the Medical
  Director, and the cleanup left every one of them open.

#### CT-F3: Apply re-checked only TRAINEE and ITEM
Severity: Low (tracker cleanup review) · Workflow: decision queue · **Status: Fixed and verified in staging**
- **Was wrong:** if a row was inserted while apply ran, two items with the same TRAINEE and ITEM could swap places,
  and the item meant to be kept was closed as the duplicate.
- **Fix:** `4649fe1`: apply closes a row only if every cell still reads as planned. The STATUS formula, which flips
  OPEN to BREACHED with the clock, does not count as a change.
- **Test:** section "F3": 3 of 6 checks fail on `8824c64`.
- **Review:** the re-review found it resolved, also on a synthetic queue shaped like production.

#### CT-F4: Preview and apply could disagree
Severity: Low (tracker cleanup review) · Workflow: decision queue · **Status: Fixed and verified in staging**
- **Was wrong:** apply works the plan out again under the lock, so it could close items added after the preview
  without the operator seeing them.
- **Fix:** `4649fe1`: kept by design, but apply now lists every row it closed and says when the count differs from
  the preview count passed in.
- **Test:** section "F4": 4 of 4 checks fail on `8824c64`.
- **Review:** the re-review found it resolved as reported.

#### CT-F5 / CT-F6: The build tool missed unplanned files and accepted mistyped flags
Severity: Low (tracker cleanup review) · Workflow: deployment verification · **Status: Fixed and verified in staging**
- **Was wrong:** `--check` passed when `tracker/` held a source file the build plan does not name, so its code was in
  no build (F5). A mistyped flag such as `--check=1` ran the write mode and exited 0 (F6).
- **Fix:** `4649fe1`: both modes refuse a source the plan does not name, and a planned file that is missing. Any
  argument other than none, `--check` or `--split` exits 2 and writes nothing.
- **Test:** `tracker-build-check` sections "F5" (3 of 4 checks fail on `8824c64`) and "F6" (9 of 9 fail).
- **Review:** the re-review found both resolved; 19 malformed arguments each exit 2 and change nothing.

#### CT-F7: The held-release report miscounted its log rows
Severity: Info (tracker cleanup review) · Workflow: release · **Status: Fixed (wording)**
- A held release writes two `18 SYSTEM LOG` rows, not one: the hold, and the mail's own audit row. The report and the
  code comments were corrected in `4649fe1`. The re-review recorded it as documented and acceptable.

#### CT-F10: Three invisible characters are outside the set
Severity: Info (tracker cleanup review) · Workflow: authorisation, release · **Status: Residual; Policy question P41**
- U+200E, U+200F and U+180E are not removed. "N" with one of them in an ACTIVE cell reads active and keeps a role, and
  "Closed" with one inside is not in doubt, so a release goes ahead. This is the same as at `8f5ad76` and matches the
  contract's set. Production has none. Not changed, as directed.

#### CT-R1: The write guard re-read the master for every skill event
Severity: Low (tracker cleanup re-review; time and quota) · Workflow: Skills Quick Log intake · **Status: Fixed and verified in staging (re-review ACCEPT)**
- **Was wrong:** after CT-F1, a Skills Quick Log submission of 100 events read `01 TRAINEE MASTER` 101 times inside a
  form trigger.
- **Fix:** `1f2b466`: the hold is worked out once per submission, so there are 2 master reads for any number of
  events. The results are identical.
- **Test:** section "R1": 3 of 14 checks fail on `c48eb5b`.
- **Review:** the second re-review of `1f2b466` said ACCEPT.

#### CT-R2 / CT-R3: The build tool's write mode and `--split`
Severity: Info (tracker cleanup re-review; R3 existed before the cleanup) · Workflow: build · **Status: Fixed and verified in staging (re-review ACCEPT)**
- **Was wrong:** the write mode could copy a fixture file before it refused, and then print "Nothing was written" (R2).
  `--split` silently overwrote every tracker source from the frozen pre-refile file, which undoes every change made
  since (R3).
- **Fix:** `1f2b466`: every refusal is decided before anything is written, and is one line. `--split` refuses when it
  would change an existing source, unless `--force` is also given.
- **Test:** `tracker-build-check` sections "R2" (2 of 3 checks fail on `c48eb5b`) and "R3" (4 of 6 fail).
- **Review:** the second re-review of `1f2b466` said ACCEPT.

**Portal cleanup.**

#### CP-P1: Names that clean to nothing still joined in the portal's record and write code
Severity: Low (from REV8-VR3) · Workflow: sign-off, coaching, evidence counts, matrix sync · **Status: Fixed and verified in staging**
- **Was wrong:** name joins in `portal/91_Record.gs` had no blank-name guard.
- **Fix:** `d750e6b`: a trainee or FTO name that cleans to nothing joins nothing. The writers refuse it or match no
  row, and two blank names never match. The blank-to-blank comparisons left in place compare a cell with what the page
  showed, on purpose.
- **Test:** `test/portal-clean-writes.test.js` section P1 (part of the 78 checks that fail on `8f5ad76`).
- **Review:** verified.

#### CP-P3: DECIDED BY PERSON ID and registry ACTIVE, as in the tracker
Severity: Info (from REV8-KR5) · Workflow: sign-off audit trail · **Status: Fixed and verified in staging**
- **Was wrong:** the portal used the PERSON ID when the email's rows held "exactly one distinct PERSON ID", and it read
  ACTIVE differently from the tracker.
- **Fix:** `d750e6b`: the registry PERSON ID decides only when exactly one active row has the email (rows are counted)
  and its PERSON ID is non-blank; otherwise the email is recorded. ACTIVE is read as in CT-T5. K2 is unchanged.
- **Test:** `portal-clean-writes` section P3/P8b, using the shared 26-case table (part of the 78 failures on
  `8f5ad76`).
- **Review:** verified; the portal and the tracker agreed on 1,500 of 1,500 random registries.

#### CP-P4: Rule U note parity with the tracker
Severity: Nit (from REV8-VR1) · Workflow: urgent concerns · **Status: Fixed and verified in staging**
- **Was wrong:** the note's word boundary differed from the tracker's. After the first fix, an opening word followed by
  a non-ASCII letter (for example "closed" followed by an accented letter) still got the note in the portal only.
- **Fix:** `d750e6b` (the word definition) and `9880a56` (the opening word must not be followed by a letter or digit in
  any script).
- **Test:** `test/portal-clean-rule-u.test.js`: 17 of 226 checks fail on `8f5ad76`; with the non-ASCII sample, 16 of
  248 fail on `d750e6b`.
- **Review:** verified on `9880a56`: 0 differences between the portal and the tracker in 222,818 cases.

#### CP-P5: Walkthrough coverage for the gate, rule V and rule W
Severity: Nit (from the P3-D2 residual) · Workflow: staging verification · **Status: Fixed and verified in staging**
- **Was wrong:** the staging walkthrough had no step for an override-only card, for the rule V refusal when the queue
  moves under an open screen, or for a rule W repeat from a second tab.
- **Fix:** `d750e6b`: a staging fixture with an open request whose matrix row is not ready, a staging control that
  moves queue rows under an open screen, and walkthrough steps for these on desktop, tablet and phone sizes.
- **Test:** new coverage; on `8f5ad76` the fixture and the control do not exist, so the steps cannot run.
- **Review:** verified: 75 gate and rule W checks pass on all three sizes.

#### CP-P6a: Look-alike override markers (replaced)
Severity: Low (from the P3-D3 residual) · Workflow: skill sign-off · **Status: Replaced by CP-F1**
- `d750e6b` recognised the marker in any case or spacing, with or without brackets, and put one canonical marker in
  front. The review refuted this in part: without brackets, the bare words became the marker (CP-F1).

#### CP-P6b: The reason minimum in other scripts
Severity: Low (from the P3-D3 residual) · Workflow: skill sign-off · **Status: Fixed and verified in staging; changed again by CP-F2**
- **Was wrong:** a reason written in Arabic, Hebrew, Devanagari or Thai was refused as having no words, while one
  letter plus punctuation passed.
- **Fix:** `d750e6b`: the minimum counts letters and digits in any script (at least 8), on the page and on the server.
- **Test:** `test/portal-ui-clean-gate.test.js` (part of the 87 checks that fail on `8f5ad76`) and `portal-clean-writes`
  section P6b.
- **Review:** verified: the page and the server agree on 17 strings on desktop and iPhone 13. The rule still admitted
  symbols that are not words (CP-F2).

#### CP-P6c: A signed-off row's desk card contradicted itself
Severity: Nit (from the P3-D3 residual) · Workflow: skill sign-off · **Status: Fixed and verified in staging**
- **Was wrong:** for a READY FOR VALIDATION row whose SIGN-OFF reads SIGNED OFF, one desk card contradicted itself.
- **Fix:** `d750e6b`: the desk cards and the decision screen say "Already signed off on the matrix" for a signed row.
- **Test:** `portal-ui-writes-gate`: 3 checks of the updated test fail on `8f5ad76` (the old assertion encoded the
  defect).
- **Review:** verified in a browser on desktop and iPhone 13.

#### CP-P6d: Which SIGN-OFF values count as signed
Severity: Nit (from the P3-D3 residual) · Workflow: skill sign-off · **Status: Fixed and verified in staging; changed by CP-F3**
- **Was wrong:** values such as "SIGNED-OFF" read as not signed. With two matrix rows for one skill the first won,
  which could allow a second permanent sign-off.
- **Fix:** `d750e6b`: any non-blank SIGN-OFF, or a signed twin row with the same SKILL ID, counts as signed for the
  gate.
- **Test:** `portal-clean-writes` section P6d (part of the 78 failures on `8f5ad76`).
- **Review:** verified. Side effect: a row the tracker marks EXPIRED for revalidation needed an override (CP-F3).

#### CP-P6e: A gate refusal now reloads a stale screen
Severity: Nit (from the P3-D3 residual) · Workflow: skill sign-off · **Status: Fixed and verified in staging**
- **Was wrong:** a refusal by the evidence gate left an out-of-date decision screen up.
- **Fix:** `d750e6b`: a gate refusal is treated as a stale refusal, so the screen reloads. Other refusals keep the
  screen.
- **Test:** `portal-ui-writes-expect`: 1 check of the updated test fails on `8f5ad76`.
- **Review:** verified in a browser on desktop and iPhone 13. The cost is that the typed reason is discarded on reload.

#### CP-P7b: The report's label for a caution
Severity: Nit (from REV8-VR2) · Workflow: Division PDF report · **Status: Fixed and verified in staging**
- **Was wrong:** see P3-D11. The "could not confirm" Drive-trash caution appeared under "Not in this report:".
- **Fix:** `d750e6b`: that caution is shown under "Note:". A trashed book still shows under "Not in this report:".
- **Test:** `portal-clean-writes` section P7b: 2 checks fail on `8f5ad76`.
- **Review:** verified.

#### CP-P8a: Write guard for a PROGRAM STATUS in doubt, as in the tracker
Severity: Low (from REV8-KR1; contract note "Master STATUS (revised)") · Workflow: Division advance, release, close · **Status: Fixed and verified in staging; order corrected by CP-F8**
- **Was wrong:** the portal's advance, release and close wrote for a name whose status hid "Closed".
- **Fix:** `d750e6b`: they refuse and write nothing when the row they would write, or another master row of the same
  cleaned name, has a status in doubt. The reason is the tracker's text plus "Nothing was written.", and one
  `PORTAL AUDIT` row records the hold. Rule K1 and key computation still read the status as written (vectors V60, V84
  and V86 unchanged).
- **Test:** `test/portal-clean-release-hidden.test.js` on the modular and one-file builds: 46 of 58 checks fail on
  `8f5ad76`.
- **Review:** verified, fail closed: over 5,841 shapes, 0 writes where `8f5ad76` refused, and the reasons equal the
  tracker's wherever both hold.

#### CP-P8b: Roster ACTIVE read after removing invisible characters
Severity: not rated (contract note "Registry ACTIVE for roles") · Workflow: portal access · **Status: Fixed and verified in staging; Policy question P51**
- **Was wrong:** "N" with an invisible character in a roster ACTIVE cell read as active.
- **Fix:** `d750e6b`: the portal's roster reader removes invisible characters before it reads ACTIVE; blank stays
  active. Its wider list of inactive words is kept (P51).
- **Test:** `portal-clean-writes` roster ACTIVE cases (part of the 78 failures on `8f5ad76`).
- **Review:** verified against the contract reading. Removing the characters also changes the reading of nonsense
  values in both directions; production has none.

#### CP-P9 / CP-P10: The matrix sync counts evidence exactly as the tracker's rebuild does
Severity: Low (from P3-O1) · Workflow: skills status · **Status: Fixed and verified in staging; LAST DATE corrected by CP-F4; Policy questions P52, P53**
- **Was wrong:** see P3-O1. The sync counted blank and LEGACY IMPORT results as accepted, counted every row when the
  result column was missing, and reported success.
- **Fix:** `d750e6b` (P9): only a VALIDATION RESULT of "ACCEPTED" counts, and a missing column makes the counts
  unknown. `9880a56` (P10): the counts follow the tracker's `computeSkillMatrixV20_8_` exactly. "ACCEPTED" is read as
  written. A successful row has OUTCOME "Successful" and STAGE P or I. Rows are keyed by the cleaned name or the
  registry PERSON ID, plus the SKILL ID. Dates are distinct SHIFT DATE days, FTOs are distinct FTO cells, and STAGE
  and LAST DATE follow the tracker's rules. If any of the seven columns the count reads is missing, the sync refuses
  and writes nothing. A row whose counts no ACCEPTED row supports is left as it is and reported, for the governed
  rebuild.
- **Test:** `test/portal-clean-evidence-count.test.js`: 17 of 29 checks fail on `8f5ad76`, and 26 of 57 fail on
  `d750e6b`. A parity check runs the tracker's own function on the staging book.
- **Review:** verified: 0 differences in counts and stage over 48,000 fuzzed rows; only LAST DATE differed, for dates
  before 1970 (CP-F4). In 42 of 42 runs with a column missing, the sync refused and left every book unchanged.

#### CP-F1: Ordinary words in a reason turned a plain approval into an override
Severity: **High** (portal cleanup review) · Workflow: skill sign-off · **Status: Fixed and verified in staging (re-review of `da83144`: ACCEPT)**
- **How it arose:** this defect was introduced during round 8b, in cleanup item P6a (`d750e6b`), by the lead's own
  instruction to treat look-alike markers as the override marker. That made the brackets optional. The independent
  review of the portal cleanup caught it before integration, and it was fixed in `da83144`. Nothing was ever deployed.
- **Was wrong:** the words "threshold override", in any case or spacing, counted as the `[THRESHOLD OVERRIDE]` marker.
  (a) They opened the gate. A plain "Approve sign-off" with the reason "Not a threshold override: all four bars met.",
  on a skill the matrix no longer called ready, wrote a permanent sign-off stamped as an override, where `8f5ad76`
  refused. This was seen in a browser on desktop and iPhone 13. (b) The words were deleted from the stored reason:
  that reason was stored as "[THRESHOLD OVERRIDE] Not a : all four bars met.", and a plain approval on a ready row was
  relabelled an override in the permanent log.
- **Fix:** `da83144`, with the lead's contract note "Override intent". The marker is recognised only in brackets
  (square or full-width), in any case and spacing, with invisible characters allowed inside. The bare words are the
  person's own words. The stored override reason is the canonical marker followed by the reason as typed, with only
  the bracketed markers removed; nothing else is deleted. The page now says which kind of approval it sends
  (`expect.gate`):
  - "ready" is never an override. If the gate is not open now, the server refuses with "This request has changed since
    you opened it. Nothing was written." plus what the matrix reads now, and the page reloads.
  - "override" applies the reason rules.
  - A page that sends neither (an older page) is read by the bracket rule alone. Any other value is refused.
- **Test:** `test/portal-clean-review-fixes.test.js` sections F1a to F1c and "F1 page", on the modular and one-file
  builds; 88 of 142 checks fail on `9880a56` (F1 to F4 together). Walkthrough steps `gate-phrase-not-ready-now` and
  `gate-override-words-kept` on desktop, tablet and phone sizes. Assertions in `portal-clean-writes` and
  `portal-ui-clean-gate` that encoded bare-word recognition were changed (2 and 4 fail on `9880a56`).
- **Review:** the review rated it High, the only change that had to be fixed before any deploy. The fixer re-ran the
  reviewer's probes on the fix: all three plain approvals were refused and nothing was written, and the browser probe
  passed 60 of 60 checks on desktop and iPhone 13. The independent re-review of `da83144` said ACCEPT.

#### CP-F2: The reason minimum admitted symbols that are not words
Severity: Low (portal cleanup review) · Workflow: skill sign-off · **Status: Fixed and verified in staging (re-review ACCEPT)**
- **Was wrong:** after CP-P6b, 8 circled digits, superscripts or Roman numerals passed the minimum, and the marker
  typed in full-width letters counted as the person's words. A reason of 7 accented letters typed as letter plus
  combining mark was refused.
- **Fix:** `da83144`: the minimum counts only letters and decimal digits, after the bracketed markers are removed and
  the text is normalised (NFC). Combining marks neither count nor stop the letter they sit on. The page and the server
  use one rule, and the minimum stays at 8.
- **Test:** `portal-clean-review-fixes` section F2: 9 checks fail on `9880a56` on each build.
- **Review:** the re-review of `da83144` said ACCEPT.

#### CP-F3: A sign-off marked EXPIRED needed an override to revalidate
Severity: Low (portal cleanup review) · Workflow: skill revalidation · **Status: Fixed and verified in staging (re-review ACCEPT)**
- **Was wrong:** after CP-P6d, the tracker's revalidation state (SIGN-OFF "EXPIRED" with READY FOR VALIDATION) read as
  signed off, so a routine revalidation needed an override. Production SIGN-OFF holds only "SIGNED OFF" and blank.
- **Fix:** `da83144`: a SIGN-OFF of exactly EXPIRED (trimmed, any case) is not signed off for the gate, as in the
  tracker. Every other non-blank value still is.
- **Test:** `portal-clean-review-fixes` section F3: 14 checks fail on `9880a56` on each build; walkthrough step
  `gate-expired-revalidation`.
- **Review:** the re-review of `da83144` said ACCEPT.

#### CP-F4: LAST DATE before 1970 differed from the tracker
Severity: Low (portal cleanup review) · Workflow: skills status · **Status: Fixed and verified in staging (re-review ACCEPT)**
- **Was wrong:** a SHIFT DATE before 1970, or a time of day that Sheets reads back as 1899-12-30, never became the
  sync's LAST DATE, while the tracker wrote it. Production has no such dates.
- **Fix:** `da83144`: LAST DATE is picked the way the tracker picks it.
- **Test:** the parity check in `portal-clean-evidence-count` fails on `9880a56`, and 4 checks in
  `portal-clean-review-fixes` section F4 fail on each build.
- **Review:** the re-review of `da83144` said ACCEPT.

#### CP-F8: The portal's write guard ran after the "already closed" check
Severity: Low (portal cleanup review) · Workflow: Division advance, release, close · **Status: Fixed and verified in staging (re-review ACCEPT)**
- **Was wrong:** for a name with a closed row, a hidden-closed row and an active row, the portal refused with "already
  cleared / closed" and wrote no hold row, while the tracker held with its reason (378 of 5,841 shapes). Neither wrote
  anything.
- **Fix:** `da83144`: the guard runs first.
- **Test:** `portal-clean-release-hidden` section R7: 96 of 155 checks fail on `9880a56` on each build.
- **Review:** the fixer re-ran the reviewer's probe: 3,024 of 3,024 held reasons equal the tracker's, and there are 0
  shapes where only the tracker holds. The re-review of `da83144` said ACCEPT.

#### Left open by the cleanup
Severity: low or info, as the reviews rated them · **Status: Residual or Policy question as marked; not fixed**
- **Tracker (listed by the fixer, not changed):** the supervisor digest keys two lookups on raw cells, so a spacing or
  case variant misses its row, and for a re-enrolled trainee the last view row wins. Closing a trainee closes queue
  items by exact cleaned name, without ignoring case. The identity report still lists a re-enrolled trainee as an
  archive conflict.
- **Tracker (review, existed before):** the inactive-status test matches part of a word, so a PROGRAM STATUS such as
  "Not closed" reads inactive. That counts as evidence for the backfill cleanup's "trainee released" closure. The rule
  U fallback for a runtime without Unicode classes covers only listed scripts; Apps Script supports the Unicode form,
  so it is not expected to run.
- **Tracker (by choice):** the overdue reminder still mails for a name in doubt (P54). Intake and derived writers are
  not held (P55).
- **Portal (review information, left as is):** the sync leaves the old LAST DATE where the tracker would blank it, and
  it writes the tracker's counts into every matrix row with the key, duplicate rows included (P53). Evidence parity
  holds only for the production column layout. An override acceptance still writes for a trainee name on no master row
  (existed before; it would need a K1 check). VALIDATION RESULT is compared untrimmed (P52).
- **Both projects:** U+200E, U+200F and U+180E are in no invisible set (P41). A write id reused with different content
  still answers "Already saved" (P35). Queue rows with no REQUEST ID were left as they are, as instructed (P3-D2).


### 3.7 Phase 3b verification and the post-3b fixes

**What Phase 3b was.** Phase 3b re-verified the integrated build `54f36cc` independently. The verifiers first
confirmed that they had the right builds (tracker `c891508e`, portal `4fb98e47`). Six verifiers re-ran the 15
acceptance checks, plus check 0 (release safety) and check -1 (reconciliation preview). A critic then rated each
check, and refuters tried to break each check the critic rated PASS. They used stubs, the staging emulator and the
read-only production exports. Nothing was live, and no production write was made.

**The critic's ratings, with what the refuters added.**
- Check -1, reconciliation preview: PASS (staging). A refuter showed it fails through the portal's count of waiting
  form responses (ID-PR2).
- Check 0, release safety: PASS (staging). A refuter showed it fails in two ways: a forged clock call could put a
  false "roll back" alarm on HOME (TR-TR1), and the first skills event after the paste rebuilds the skill matrix
  with no approval (TR-TR5 and owner action 13).
- Check 1, the app opens its data source: PASS (staging). A refuter showed it fails when the portal points at a book
  with no trainee master, or at another spreadsheet: every role saw an empty programme (ID-PR1).
- Check 2, authorisation in both projects: FAIL. Fixed: the RECORD checkbox path and editor-only grants are now
  logged (TR-A1, TR-A2). Open: COMMAND on the RECORD checkbox (P56) and the portal's own log (P57). The identity
  items below also apply.
- Check 3, records correctly associated: FAIL. Fixed: rule K1 everywhere a name picks a master row (ID-I1 to ID-I3).
  Open: production records are still associated by free-text name (P3B-3, owner action 21).
- Check 4, writes reach their destination: PASS (staging). The rating held. A refuter found that the recovery tools
  hid 9 lost responses (TR-TR4).
- Check 5, no lost or duplicate records: FAIL. Fixed: three portal writes now take the lock (ID-I4). Open: the
  historical duplicates on `03` (P3B-4).
- Check 6, skills match the evidence: FAIL. Fixed: held skills show as held (TR-TN6). Open: the production matrix is
  stale until it is rebuilt, which happens at the first skills event after the paste (P3B-1, owner action 13).
- Check 7, urgent concerns: FAIL. The critic downgraded the verifier's PASS because the Training Division had no
  view of the 72-hour decision items (PT-PR3).
- Check 8, Medical Director workflow: FAIL. Fixed: a clinical-disagreement item closes only for the Medical Director
  on record (TR-TN1). The missing in-portal decision is design question P3, not a defect.
- Check 9, decisions carry actor, time and evidence: PASS (staging). A refuter showed it fails: two high findings (a
  canned reason and a default decider, TR-TR2), DECIDED BY copied from the typed cell (TR-TR3), and a blank "Standard
  used" on portal sign-offs (ID-PR5).
- Check 10, approval rules enforced: FAIL, for the same clinical-disagreement closure (TR-TN1).
- Check 11, dashboards reconcile: FAIL. Fixed: TR-TN6 to TR-TN8, ID-I7 and PT-U1. Open: the supervisors on the
  control tab (owner action 20) and the `10 TRAINING DIVISION DASH` formula (owner action 15).
- Check 12, exports and printing: FAIL. Fixed: PT-U1 and PT-U2.
- Check 13, desktop and mobile: PASS (staging). The rating held. A refuter found a weakness in the walkthrough's
  sideways-scroll check (PT-PR4).
- Check 14, production forms and history intact: PASS (read-only). The rating held.
- Check 15, the deployed URL serves the tested build: BLOCKED. Live Apps Script cannot be reached.

The critic also listed gaps for the next re-verification: the Division's view of `12` items, whether renamed people
can still be reached (check 3), the routing of `Form Responses 21` and `31`, a production recount for P9 and P10,
renders at 1280 and 820 px, the R11 protections (BLOCKED), and whether the restored workbook's jobs resumed after the
daily slot.

**Branches and their reviews.** None of these branches is pushed. The suites and walkthroughs below are the fixers'
runs on each branch.
- **Tracker, `fix8/post3b`.** The base is `cbab235` (TR-R5, on `54f36cc`).
  - Round 1: `1f25df1` to `e4c8ac0` (TR-A1 to TR-A3, TR-TN1 to TR-TN9). The review had two lenses, access and
    intake. Both said ACCEPT WITH FIXES, and the follow-ups became TR6 to TR12.
  - Round 2: `8eeb6e0` to `136a3a0` (TR1 to TR12, build `4ba78e1b`). TR1 to TR5 answer the refuters, and TR6 to TR12
    answer the round 1 review. The review had an operations lens and a decisions lens. Both said ACCEPT WITH FIXES,
    and the follow-ups became TR13 to TR20.
  - Round 3: `003cb74` to `5c37e74` (TR13 to TR20, build `22d56561`). 79 of 79 test files pass. The review (workflow
    `wf_a0382c03-72d`) had the same two lenses. Both said ACCEPT WITH FIXES, and TR13 to TR20 hold. Its confirmed
    follow-ups are TR21 to TR26 and the portal's PJ12, all in round 4.
  - Round 4: `7c2833f` to `b5b4f20` (TR21 to TR26, build `4de2e08e`). 79 of 79 test files pass: 7,705 assertions, 0
    failed. The delta review (workflow `wf_3f53efbb-acf`) is running.
- **Portal, `fix8/post3b-portal`.** The base is `54f36cc`. Commits `c91f0e0` to `74d8e9e`: P11, R1 and R3, I6, the
  ACTIVE rule, U1 to U4, S1 to S4, PR3, PR4, and a wording commit (`74d8e9e`: the Medical Director by role).
  - The first review (`54f36cc` to `e53b389`) had a server lens and a page lens. Both said ACCEPT WITH FIXES, and the
    follow-ups were fixed in `28729f9` and `e4a797f`. The second review (`e53b389` to `15ce8f6`) also said ACCEPT
    WITH FIXES twice, and its follow-ups became PJ1 to PJ10.
  - Suite: 80 test files, 8,148 assertions, 0 failed. Walkthrough: 859 checks, 0 failed, 315 screenshots, 0 console
    errors, and 203 outside requests blocked.
- **Identity, `fix8/post3b-ident`.** The base is `c91f0e0`.
  - Commits: `a7ae695` (I1 to I5, I7, I8), `42cf9a9` (PR1), `af011d0` (PR2) and `9f52bdb` (PR5). Then `68f3893` to
    `4baec75` answer the first review (ID-1 to ID-3, L1 to L3, N1 to N4), and `58b2d9e` is wording.
  - The review of `a7ae695` had an identity lens and a locks lens, and the review of `58b2d9e` had an identity lens
    and a settle lens. All four said ACCEPT WITH FIXES. The second review's follow-ups became JI1 to JI6.
  - Suite: 85 test files, 9,339 assertions, 0 failed. Walkthrough: 1,060 checks, 0 failed, 370 screenshots, and 269
    outside requests blocked.
- **Integration, `integrate/p3b-final`.** The merges, in order:
  - `ca31963`: the tracker at `136a3a0`.
  - `a412892`: the portal at `74d8e9e`.
  - `9aa78f9`: identity at `58b2d9e`.
  - `e3b1ecf`: the tracker side of the shared response-tab vectors (`test/tracker-response-tab-classes.test.js`).
  - `a2916e0`: tracker round 3 at `5c37e74`.
  - `0bd2a6f`: joint identity at `a666688`.
  - `3a60130`: joint portal at `cf4f638`.
  - `8554441`: joint identity at `dcd13ea` (JI7 to JI9, round 4).
  - `415fa85`: the tracker at `b5b4f20` (TR21 to TR26, round 4).

  On `3a60130`, 95 of 95 test files pass: 9,723 assertions, 0 failed. On `8554441`, 95 of 95 pass: 9,753
  assertions, 0 failed. The suite result for `415fa85` is to follow. A scan of personal data at `3a60130` against
  the pushed `54f36cc` found 0 new production identifiers in the tree.
- **Joint identity, `fix8/post3b-joint-ident`.** The base is `e3b1ecf`.
  - Commits `ca99a41` to `a666688` (JI1 to JI6). The review (workflow `wf_7edc7785-4aa`) had two lenses. Both said
    ACCEPT WITH FIXES, and the claims held. Suite: 95 test files, 11,807 assertions (this run counts both portal
    builds), 0 failed. Walkthrough: 1,135 checks, 0 failed, 379 screenshots, and 274 outside requests blocked.
  - Its confirmed follow-ups landed in round 4 as `e1c9316` (JI7), `763ad91` (JI8) and `dcd13ea` (JI9). The
    walkthrough after JI9 ran 1,135 checks with 0 failed and 0 console errors. Their delta review (workflow
    `wf_3471f311-1a5`) is running.
- **Joint portal, `fix8/post3b-joint-portal`.** The base is `e3b1ecf`; the commits are `47de155` to `cf4f638` (PJ1 to
  PJ10).
  - The review (workflow `wf_27eb1f1a-ca2`) had a server lens and an interface lens. Both said ACCEPT WITH FIXES.
    The PJ1 to PJ10 claims hold, and every earlier reproduction is fixed on both builds. No high or medium finding
    was made. Its confirmed follow-ups are PJ13 to PJ17, in round 4. The skeptic did not confirm two findings, which
    are listed as residuals below.
  - Suite: 94 test files, 9,544 assertions, 0 failed. Walkthrough: 1,150 checks, 0 failed, 379 screenshots, and 275
    outside requests blocked.
  - The first walkthrough run took place while two full test suites ran on the same machine, and it failed 2 tablet
    checks in the stale-tab step. The cause was a timing race in the walkthrough script, not in the portal: the step
    screenshot shows the approve call in flight. The rerun passed on all three devices, and the review agreed that
    the failure is a harness race, not a product bug.
- **Round 4.** TR21 to TR26 and JI7 to JI9 have landed (above), and their delta reviews are running.
  - Still in progress: PJ12 to PJ17 for the portal, and JI10 for identity.
  - Commit hashes will be added when the commits land.

**Contract additions for Phase 3b.** The lead added these to the shared contract:
- Rule K1 applies wherever a name picks a `01 TRAINEE MASTER` row. With two or more active rows, every write refuses
  with the exact text "More than one active trainee row matches this name. The Training Division must correct 01
  TRAINEE MASTER first. Nothing was written."
- FTO scope is granted only through the row K1 picks.
- Evidence on `19 SKILL EVIDENCE LOG` is owned by its PERSON ID, as the tracker's matrix already counts it.
- Three portal writes take the portal lock.
- ACTIVE cells are read after NFKC normalisation and after removing every format and combining character, in both
  projects (TR-A3, PT-S1).
- The lead asked every branch to name the Medical Director by role. The wording commits (`74d8e9e`, `58b2d9e`) do
  this on each branch's own lines, and the lead makes one wording pass over the whole tree at integration.

**Phase 3b findings that need their own entry.**

#### P3B-1: The production skill matrix is stale, and the first skills event rebuilds it
Severity: Medium (check 6; the refuter of check 0) · Workflow: skills readiness, skill sign-off · **Status: Production action required**
- **Was wrong:** on the production export, `05 SKILLS PROGRESS` has 57 rows missing, 45 stale counts, 36 inconsistent
  readiness cells and 35 NOT STARTED rows that carry counts. The build's own rules give 253 rows (253 of 253 match
  the governed rebuild). The Division's "Sync matrix from evidence" would leave 44 rows it cannot support (P53).
- **The refuter's finding:** the first accepted Skills Quick Log submission after the paste rebuilds the matrix in
  full, with no approval and no backup. So do the first RECORD tick on `20` and the first name typed on `01`.
  - `05` would have 196 rows rewritten and 57 appended.
  - `20` would be re-sorted, with data validation re-armed on 4,162 cells.
  - The sort would move 23 RECORDED queue rows, including the one at row 2085 (to about row 77). That breaks 1 of the
    3 `21` sign-offs whose SOURCE QUEUE ROW still points at a matching row.
  - Catalog validations on `15` would be reset.
- **Fix:** none in code; the rebuild after each skills event is the deployed line's behaviour. The texts now say so
  (TR-TR5). RELEASE.md step 5 requires the rebuild preview before the paste.
- **Owner:** action 13. Decide the corrections, take a backup, and decide the order with the portal deploy (P26).

#### P3B-2: The restored workbook's scheduled jobs are not confirmed running
Severity: Not rated (check 1, BLOCKED part) · Workflow: scheduled jobs · **Status: Production action required**
- **Was wrong:** the newest Drive revision of the production tracker is 2026-11-22 15:11 UTC. At about 07:00 UTC on
  2026-12-03 there was still no newer revision. So no one knows whether the jobs resumed after the restore (F1).
- **Fix:** none possible from the repair environment (live Apps Script BLOCKED).
- **Owner:** action 1. Also look at the trigger list (action 25).

#### P3B-3: Production records are still associated by free-text name
Severity: Not rated (check 3, production part) · Workflow: record association · **Status: Production action required**
- **Was wrong:** the after-restore export, which is unchanged from the baseline, shows:
  - 1 UNMATCHED trainee name on `02` and 1 on `12`.
  - Rows whose name is found only in the archive: `02` 13, `03` 13, `04` 1, `16` 5, `19` 71, `20` 34, `21` 34 and
    `12` 13.
  - On `19`, 251 of 358 rows carry a PERSON ID whose registry name equals the TRAINEE cell. 107 rows have no PERSON
    ID, and 0 disagree.
- **Fix:** none in code. The build cannot change existing data, and the RAW tabs carry no PERSON ID. The code now
  fails closed for a name on two active rows (ID-I1).
- **Owner:** action 21.

#### P3B-4: Historical duplicate rows on `03` and `02`
Severity: Not rated (check 5, production part) · Workflow: reflections, shift evaluations · **Status: Production action required**
- **Was wrong:** `03 SELF-REFLECTION RAW` has 16 byte-identical duplicate rows. `02 FTO SHIFT EVAL RAW` has 4 extra
  rows for the same trainee and shift date. They are historical.
- **Fix:** none in code. The build lists them and deletes nothing. The `91 INGESTION LEDGER` has 166 rows and 0
  repeated keys.
- **Owner:** the reconciliation preview of action 13.

#### P3B-5: Two handover response tabs are classified by no tracker intake rule
Severity: Low (pre-existing; verifier v6) · Workflow: form intake · **Status: Production action required**
- **Was wrong:** `Form Responses 21` and `Form Responses 31` (the Trainee Handover Card layout) match no intake rule.
  A submission there gets a ledger row and an ERROR "FORM EVENT UNCLASSIFIED" row, and is copied nowhere. The response
  itself stays on its tab. At `54f36cc` the portal counted the one response on `31` as waiting.
- **Fix:** tracker: none. Portal: since ID-JI6, those tabs' responses are listed as handover cards, not waiting, and
  each is paired with its `93` HANDOVER CARD row. On production, 1 of 1 is paired.
- **Owner:** action 24. Check whether any live form still sends to these two tabs.

#### P3B-6: A second tracker processed the same submissions
Severity: Not rated (identity review notes) · Workflow: form intake, evidence · **Status: Production action required**
- **Was wrong:** the twin workbook's `19 SKILL EVIDENCE LOG` holds 171 rows with a response id. All of those response
  ids are also on production's `19`, and 0 EVENT IDs are shared. The twin's rows were written a median of 1.8 seconds
  after production's. So the twin's own scheduled jobs and form triggers processed the same submissions as a second
  tracker.
- **Fix:** none in code. The portal shows a twin row only once, and its merge plan adds none (ID-JI2). If the
  portal lists the twin as another book, 3 archived trainees read as current (ID-JI10, P68).
- **Owner:** actions 4 and 26.

#### P3B-7: A lost page-problem row is not retried
Severity: Low (verifier v1, check 1) · Workflow: system log · **Status: Fixed by TR-TR33 (section 3.8); Phase 3c re-ran the case**
- **Was wrong:** the tracker's `logPortalPageProblemV20_8_` sets its 10-minute "already logged" cache key even when
  the write to `18 SYSTEM LOG` failed and fell back to the script log, for example while the bound book is
  unavailable. The row for that page problem is lost, and later loads in the same 10 minutes do not retry it.
- **Fix:** none yet.

#### P3B-8: The paste and deploy instructions named the old version
Severity: Medium (verifier v5, check 15; release process) · Workflow: release · **Status: Fixed in the documentation commits after `6ca45b9` (Phase 3c confirmed)**
- **Was wrong:** `portal/PASTE.md` said the current version was portal-2.11.0 and that `portalPasteCheck` should print
  it, and it linked the old branch. `DEPLOY.md` named the old `Code.gs` branch. The build check (P3-D16) depends on
  these steps.
- **Fix:** a replacement `PASTE.md` is drafted. The lead puts both documents in the documentation commit.

#### P3B-9: Helpers made private could break a trigger added by hand
Severity: Not rated (check 15, BLOCKED part) · Workflow: scheduled jobs · **Status: Production action required**
- **Was wrong:** v20.8.0 makes private some helpers that were public on the deployed line (RELEASE.md lists them). No
  code in the repository installs a trigger on any of them, but a trigger added by hand would stop working. The
  installed triggers cannot be seen from the repair environment.
- **Fix:** none in code.
- **Owner:** action 25. Before the paste, look at the Triggers page without changing it.

**Tracker: round 1 (`fix8/post3b`, `1f25df1` to `e4c8ac0`).**

#### TR-A1: RECORD checkbox decisions were not on `93 ACCESS LOG`
Severity: Medium (check 2) · Workflow: skill sign-off, access log · **Status: Fixed and verified in staging**
- **Was wrong:** the RECORD checkbox on `20 SKILL VALIDATION QUEUE` lets the Training Division, the Medical Director
  and COMMAND (the Chief and Assistant Chief) record permanent sign-off decisions. Neither a grant nor a refusal on
  that path was written to `93 ACCESS LOG`.
- **Fix:** `1f25df1`: the authority check on that path is logged. COMMAND keeps the right, as on the deployed line
  (P56).
- **Test:** `test/tracker-access-log.test.js`: 16 checks fail on `cbab235`.
- **Review:** verified by the round 1 access review.

#### TR-A2 / TR-TR9: Editor-only grants were not logged, then were logged too often
Severity: Low (check 2); review ACC-3 low, rated nit by the skeptic · Workflow: access log · **Status: Fixed and verified in staging**
- **Was wrong:**
  - An allowed editor-only run wrote no AUTHORIZED=YES row; only refusals were logged. None of the 121 editor-only
    guards logged a grant.
  - After A2, every nested guarded call wrote its own row. One run of the deep system review wrote 11.
- **Fix:**
  - `fb36992` (A2): an allowed editor-only call writes one YES row.
  - `8a49cda` (TR9): one row per top-level action. Rows per run went from 11 to 1 for the deep review, 5 to 1 for the
    core review, 3 to 1 for the migration preview and 2 to 1 for `whichModeV19`. The catch-up went from 4 rows to 1.
- **Test:**
  - `tracker-access-log` and `tracker-access-roles`: 7 checks fail on `1f25df1`.
  - TR9: 6 of 10 checks fail on `46f2f53`.
- **Review:** verified. The round 2 review found 0 guard-name mismatches across the 121 guards.

#### TR-A3: ACTIVE cells with characters outside the contract list still granted roles
Severity: Low (check 2) · Workflow: access, DECIDED BY PERSON ID · **Status: Fixed and verified in staging**
- **Was wrong:** an ACTIVE cell holding "N" with U+2063, U+180E, U+034F or U+200E, or a fullwidth "N", read as active
  and kept a role. The two projects disagreed on some of these.
- **Fix:** `9fa01fd`: the ACTIVE cell is read after NFKC normalisation and after removing every format and combining
  character, as well as the old set. `7d304ed` adds a test only: the portal's variants run against the tracker.
- **Test:** `test/tracker-active-cell.test.js`: 43 of 132 checks fail on `fb36992`. The parity test runs 25 portal
  variants and 4 controls (32 checks), all passing.
- **Review:** verified. 4,159,350 variants were tried, and none widened the inactive set.
- **Left open:** "N" followed by U+0301 composes to a different letter and reads active, the same in both projects
  (P41).

#### TR-R5 / TR-TN5 / TR-TR10: Name-keyed maps had a prototype
Severity: Info (round 8b integration review R5); low (review ACC-5, pre-existing) · Workflow: holds, matrix, registry, status cards · **Status: Fixed and verified in staging**
- **Was wrong:** maps keyed by a normalised name were plain objects. A name such as "__proto__" or "constructor":
  - made the write-hold lookup throw;
  - let the backfill cleanup plan close an item for a name on no master row;
  - made `traineeStatusCards` throw, so no Monday status card went out.
  Every case failed closed. Production has 0 such names.
- **Fix:**
  - `cbab235` (R5) and `e71b916` (T-N5): the matrix, registry and master maps and `uniqueCountV19_` have no
    prototype.
  - `2736187` (TR10): the same for the maps in the reporting file.
- **Test:** `test/tracker-prototype-names.test.js`:
  - R5: 9 of 31 checks fail on `54f36cc`.
  - T-N5: 29 of 34 fail on `7d304ed`.
  - TR10: 23 of 42 fail on `8a49cda`.
- **Review:** verified. The portal side is PT-P11.
- **Left open:** other plain maps in eight tracker files are unchanged (listed under "Left open" below).

#### TR-TN1 / TR-TR7: A clinical-disagreement item closed on any filing in the Medical Director role
Severity: Medium (check 8); review ACC-4 low, rated nit by the skeptic · Workflow: clinical review · **Status: Fixed and verified in staging**
- **Was wrong:** a "Clinical disagreement : Medical Director review" item closed on any Decision Record filing with
  the self-chosen ROLE "Medical Director". That included a filer not on the registry, the Division Chief of Training
  and a blank FILED BY. Rule K2 was not applied.
- **Fix:**
  - `3b76c82` (T-N1): the item closes only on a filing by the Medical Director on record (rule K2).
  - `0565c62` (TR7): the texts say that K2 governs clinical-disagreement items only. The commit message had claimed
    every item routed to the Medical Director.
- **Test:** `test/tracker-post3b.test.js` section T-N1: 18 of 29 checks fail on `9fa01fd`. TR7: 3 of 5 checks fail
  on `2bf179f`.
- **Review:** verified.

#### TR-TN2 / TR-TR11 / TR-TR12 / TR-TR20: Collecting email addresses would have quarantined every Decision Record filing
Severity: Medium, latent (check 10); review INTAKE-1 medium, rated low by the skeptic; INTAKE-2 low; DEC-7 nit · Workflow: decision intake, rule K2 · **Status: Fixed, live behaviour BLOCKED**
- **Was wrong:**
  - Turning on "Collect email addresses" on the Training Decision Record (owner action 11) puts Email Address in
    column B. The classifier expected "Filed by" there, so every filing would have been quarantined.
  - After the first fix, a backfill could treat a typed address as verified if the form had been switched since the
    submission (INTAKE-1).
  - Any tab with a "Filed by" header anywhere was taken as a decision tab (INTAKE-2).
  - The warning for an address not used named the wrong cause (DEC-7).
- **Fix:**
  - `5d0f192` (T-N2): the Decision Record is read by question title.
  - `5a27890` (TR11): the Email Address counts for rule K2 only on the live form submission.
  - `136a3a0` (TR12): a tab is a decision tab only when "Filed by" is at B, or at C after Email Address; any other
    layout is quarantined.
  - `5c37e74` (TR20): the warning says why the submission was not treated as live.
- **Test:** `tracker-post3b` T-N2: 44 of 54 checks fail on `3b76c82`. TR11: 8 of 11 fail on `2736187`. TR12: 6 of 7
  fail on `5a27890`. TR20: 4 of 136 fail on `b1d51bc`.
- **Review:** verified by both tracker reviews.
  - All three production exports have "Filed by" at B on `Form Responses 29` and `7` (the twin also on `7`).
  - All 19 production response tabs classify the same before and after.
  - Production `16 DECISIONS RAW` has no email column.
  - Whether a live trigger counts as the live submission is BLOCKED.
- **Follow-up:** TR-TR25 (round 4).
- **Left open:** see "Left open" below. The portal side is ID-I8 and ID-ID2.

#### TR-TN3 / TR-TR6: CLOSE TRAINEE and the Medical Director's items
Severity: Low (check 10); review ACC-2 medium · Workflow: close trainee, clinical review · **Status: Fixed and verified in staging**
- **Was wrong:**
  - The tracker's CLOSE TRAINEE closed every open `12` item of the trainee as "Closed : trainee released" by
    "System", Medical Director clinical items included. The portal's close left them open.
  - T-N3 then left open every item routed to the Medical Director (ACC-2). That included a Paramedic Advancement
    review that no filing could close once the master row was archived.
- **Fix:**
  - `491b777` (T-N3): close leaves items routed to the Medical Director open.
  - `2bf179f` (TR6): narrowed. Close leaves open only clinical-disagreement items, and writes WARN "TRAINEE CLOSED :
    CLINICAL DISAGREEMENT LEFT OPEN". Every other item closes as on `54f36cc`.
- **Test:** T-N3: 7 of 11 checks fail on `5d0f192`. TR6: 6 of 13 fail on `d7d1931`.
- **Review:** verified. Production `12 DECISION QUEUE` has 0 open items. For how the item can still be filed, see
  TR-TR18. Related policy questions: P61 and P66.

#### TR-TN4: The weekly rollup mail had no [TEST MODE] prefix
Severity: Nit (verifiers v4 and v6) · Workflow: mail · **Status: Fixed and verified in staging**
- **Was wrong:** `weeklyRollup` sends mail directly. In TEST mode it went to the test inbox, but its subject lacked
  the "[TEST MODE]" prefix the other mails carry.
- **Fix:** `dd555d1`.
- **Test:** 2 of 4 checks fail on `491b777`.
- **Review:** verified.

#### TR-TN6: Held skills showed as NOT STARTED in the trainee views
Severity: Medium (check 11) · Workflow: `23 TRAINEE SKILLS` views · **Status: Fixed and verified in staging**
- **Was wrong:** every readiness other than SIGNED OFF, READY FOR VALIDATION and IN PROGRESS was counted as NOT
  STARTED, including the seven hold states. Also, the old fourth tile wrote into column I. On production, 18 held
  rows of 4 of the 12 trainees showed as NOT STARTED: 16 NEEDS REVIEW and 2 MORE EVIDENCE REQUIRED.
- **Fix:** `c9beb21`: a held skill shows as ON HOLD. Five tiles fill B:F, and an unknown READINESS is ON HOLD.
- **Test:** 15 of 18 checks fail on `e71b916`.
- **Review:** verified. On production, all 18 of 18 now show as held.
- **Left open:** two review states are held in the tracker but count as signed in the portal (P62).

#### TR-TN7: Rejected evidence was counted in the trainee views
Severity: Low (check 11) · Workflow: `23 TRAINEE SKILLS` views · **Status: Fixed and verified in staging**
- **Was wrong:** the views counted and listed every `19` row, rejected rows included, with no column saying so. On
  production 205 rejected rows were shown as skill events.
- **Fix:** `3454b69`: only ACCEPTED rows count. Other rows are listed with RESULT "NOT COUNTED : <result>", and a
  LEGACY IMPORT row is not counted.
- **Test:** 9 of 9 checks fail on `c9beb21`.
- **Review:** verified. On production, 204 rows on `19` are not accepted, and 0 of them are counted. 199 are listed;
  Recent activity keeps its cap of the newest 60 rows per trainee. `19` holds ACCEPTED 109, LEGACY IMPORT 17 and
  other 232.

#### TR-TN8: CALL REF showed the FTO's narrative
Severity: Low (check 11) · Workflow: `23 TRAINEE SKILLS` views · **Status: Fixed and verified in staging**
- **Was wrong:** the column index was off by one, so CALL REF showed the "What the FTO wrote" text and never the call
  number.
- **Fix:** `45591e8`: `19` is read by header.
- **Test:** 6 of 6 checks fail on `3454b69`.
- **Review:** verified. On production, the views now show 54 call numbers and 0 FTO notes (before: 0 and 85).

#### TR-TN9: Evidence ownership used two rules
Severity: Low (from check 3) · Workflow: skills evidence · **Status: Fixed and verified in staging**
- **Was wrong:** the matrix owned a `19` row by its PERSON ID, while the views used the TRAINEE cell.
- **Fix:** `e4c8ac0`: one shared helper (`evidenceRowOwnersV20_8_`). The matrix output is unchanged on both production exports.
- **Test:** 9 of 10 checks fail on `45591e8`.
- **Review:** verified. On production, 358 rows, 251 with a PERSON ID, 0 owner differences.
- **Production, TR-TN6 to TR-TN9 together:** 12 trainees, 60 views and 252 comparisons on both exports, with 0
  mismatches. The widest view now ends at column 8 (it was 9). The matrix is 196 rows as exported and 253 after a
  rebuild (P3B-1).

**Tracker: round 2 (`8eeb6e0` to `136a3a0`).**

#### TR-TR1: A forged clock call could raise a false "roll back" alarm
Severity: Medium (the refuter of check 0; new in `54f36cc`) · Workflow: scheduled jobs, HOME · **Status: Fixed, live behaviour BLOCKED**
- **Was wrong:** any visitor of the tracker's web app could call a scheduled job's function. The refusal (C3) wrote
  an ERROR and put a BLOCKER on HOME telling the reader to roll back, for 48 hours.
- **Fix:** `8eeb6e0`. A refused clock call is a WARN "CLOCK JOB CALL REFUSED". `93` keeps one row per call, and `18`
  gets at most one row per job per 10 minutes. The BLOCKER now comes only from liveness: a scheduled job that has not
  run within its window.
- **Test:** `test/tracker-clock-refusal.test.js` was rewritten: 49 of 57 checks fail on `e4c8ac0`.
- **Review:** verified with follow-ups. The round 2 review found that liveness did not flag every refused run
  (OPS-1), and that the next-morning check in RELEASE.md did not match the code (OPS-2). See
  TR-TR13 / TR-TR14 / TR-TR15. Forged calls still each write a `93` row (P65).

#### TR-TR2 / TR-TR17: A canned reason and a default decider on menu sign-off paths
Severity: High x2 (the refuter of check 9); review DEC-1 medium, rated low by the skeptic · Workflow: skill sign-off, advancement · **Status: Fixed and verified in staging**
- **Was wrong:**
  - The direct skill sign-off wrote a canned reason when the reason was left blank.
  - Four menu paths defaulted DECIDED BY to a literal personal name (not reproduced here).
  - After TR2, "Return for more evidence" with a blank reason on two menu paths still wrote a canned reason, and
    "Advance a trainee" still had a blank-default rationale (DEC-1).
- **Fix:**
  - `57e65a2` (TR2): no canned reason and no default decider in `recordSkillDirectV20_1`, `advanceTraineeNow`,
    `workMyQueueV20_1` or `approveTraineeOnViewV20_1`. A blank reason gets "Type the reason. Nothing was written."
    The decider map `currentDeciderV19_` is left as configuration.
  - `a66b908` (TR17): Return reasons and the advance rationale must be typed; a blank one skips or refuses.
- **Test:** `test/tracker-post3b-tr.test.js` TR2: 9 of 12 checks fail on `8eeb6e0`. TR17: 6 of 114 fail on
  `e026719`.
- **Review:** verified.
- **Left open:** a reason made only of U+200B still counts as typed (r3 review DEC-6, pre-existing).

#### TR-TR3: DECIDED BY copied the typed cell
Severity: Medium (the refuter of check 9) · Workflow: skill sign-off · **Status: Fixed and verified in staging**
- **Was wrong:** the permanent DECIDED BY on `21` was whatever was typed in the queue cell.
- **Fix:** `4c1ca8c`: DECIDED BY is the verified actor. Typed text that differs is kept as " (typed: X)".
- **Test:** 11 of 16 checks fail on `57e65a2`.
- **Review:** verified.
- **Left open:** when Google names nobody, the "(enter your name)" placeholder is still accepted (DEC-4,
  pre-existing).

#### TR-TR4 / TR-TR16: The recovery tools hid lost combined-form responses
Severity: Medium (the refuter of check 4); review OPS-4 low · Workflow: recovery · **Status: Fixed and verified in staging**
- **Was wrong:**
  - Ledger rows marked HIST- RECONCILED hid 9 Skills Quick Log responses that have no evidence on `19`. The recovery
    tools treated them as already handled.
  - After TR4, any cutoff after those responses hid them again. The replay step always passes such a cutoff (OPS-4).
- **Fix:**
  - `b2cc507` (TR4): such responses are listed, with a CHECK FIRST label.
  - `e026719` (TR16): the historical check runs before the cutoff skip, so they are listed whatever the cutoff. They
    are never replayed.
- **Test:** TR4: 5 of 9 checks fail on `4c1ca8c`. TR16: 3 of 105 fail on `599f2c4`.
- **Review:** verified.
  - On the production snapshot, the ledger has 166 rows. 37 are HIST- RECONCILED with a response id: Skills Quick
    Log 9, Shift Evaluation 12, Self-Reflection 13, Decision Record 2 and Urgent Concern 1.
  - 0 of the 9 skills responses have evidence by response id, and all 9 would be listed.
- **Left open:** the CHECK FIRST split needs the live forms' response ids. The 28 non-skills rows are not judged.

#### TR-TR5: The texts called the automatic matrix rebuild a governed step
Severity: Medium (the refuter of check 0) · Workflow: skills matrix · **Status: Fixed and verified in staging**
- **Was wrong:** the code and the reconciliation preview said a matrix rebuild and a queue move need the owner's
  approval and a backup. In fact the first skills event after the paste does both (P3B-1).
- **Fix:** `d7d1931`, texts only. The rebuild and sort after each event are the deployed line's behaviour. Only the
  manual `rebuildSkillMatrix` and the padding cleanup are governed.
- **Test:** 8 of 9 checks fail on `b2cc507`.
- **Review:** verified.
- **Owner:** action 13, and RELEASE.md step 5.

#### TR-TR8 / TR-TR19: The reconciliation preview counted closures as backed too easily
Severity: Low (review ACC-1 medium, rated low and pre-existing by the skeptic); review DEC-3 medium, rated low · Workflow: reconciliation preview · **Status: Fixed and verified in staging**
- **Was wrong:**
  - Section 5 of the preview counted any `16` filing after the item was raised as backing a hand closure of a
    Medical Director item, including filings rule K2 refuses (ACC-1).
  - TR8 then counted DECIDED BY "Training + Medical Director" as backed with no check on `16`, so a hand closure that
    copied that text was hidden (DEC-3).
- **Fix:**
  - `46f2f53` (TR8): an item routed to the Medical Director is backed only by a K2-valid Medical Director filing.
  - `b1d51bc` (TR19): "Training + Medical Director" is backed only when `16` holds both keys since Raised.
- **Test:** TR8: 5 of 9 checks fail on `0565c62`. TR19: 8 of 132 fail on `2311b9c`.
- **Review:** verified. On production, `12` has 26 rows, all closed, with 0 Medical Director items and 0 rows with
  that DECIDED BY. `16` has 9 rows, all in a Division role.
- **Follow-up:** TR-TR22 (round 4).
- **Left open:** a later non-key filing can flag a genuine closure for review. A change of the Medical Director on
  record re-judges old closures (DEC-3 of the round 3 review, not confirmed).

**Tracker: round 3 (`003cb74` to `5c37e74`).**

#### TR-TR13 / TR-TR14 / TR-TR15: Liveness of the scheduled jobs after a paste
Severity: Medium (round 2 review OPS-1 and OPS-2); low (OPS-3) · Workflow: scheduled jobs, HOME, health check · **Status: Fixed, live behaviour BLOCKED**
- **Was wrong:**
  - After TR1, liveness started at the first HOME refresh. If every scheduled run was refused, no BLOCKER appeared
    until 30 hours after some later activity, or never (OPS-1).
  - Re-pasting after a rollback took old completion rows as current, so a false BLOCKER stayed until the next 1st of
    the month (OPS-3).
  - The advice text named a repair function that changes triggers.
- **Fix:**
  - `003cb74` (TR13): liveness starts at the first execution of the new build, which writes one row ("SCHEDULED JOB
    LIVENESS STARTED") and one script property (`SCEMS_LIVENESS_STARTED_BUILD`). A refused scheduled run refreshes
    HOME.
  - `30bf148` (TR14): completion rows carry the build stamp, and only the current build's rows count.
  - `599f2c4` (TR15): the advice reads "Look at Triggers (do not change them) and tell the Training Division", with
    no repair function.
  - RELEASE.md step 6 was rewritten as the next-morning check (owner action 27).
- **Test:** `tracker-clock-refusal` and `tracker-web-surface`:
  - TR13: 24 of 88 checks fail on `136a3a0` (with a test shim), and 1 of 33 in the web-surface test.
  - TR14: 11 of 96 fail on `003cb74`.
  - TR15: 4 of 100 fail on `30bf148`.
- **Review:** the round 3 review verified TR13 to TR16 by simulation: 40 days, 9 paste times, both DST changes.
  - No false BLOCKER appeared after a paste, and each paste wrote one start row.
  - When every run was refused, the BLOCKER appeared at the window's end.
  - A new build re-pasted after a rollback gave no false BLOCKER.
  - It confirmed OPS-1 (now TR-TR21) and two wording nits (TR-TR26). OPS-2 is pre-existing (the health check
    prints "run: goLive()" under the TEST MODE BLOCKER). RELEASE.md step 3 covers it, with no code change.
  - Live Session behaviour, and whether the onOpen simple trigger can use properties and cache, are BLOCKED.

#### TR-TR18: The Decision Record dropped a closed trainee who still had a clinical item open
Severity: Medium (round 2 review DEC-2) · Workflow: close trainee, clinical review · **Status: Fixed and verified in staging**
- **Was wrong:** after TR6, CLOSE TRAINEE left the clinical-disagreement item open. But the same call rewrote the
  Decision Record's Trainee choices to active trainees only, so the Medical Director could no longer file it. The
  item would stay open, with a BREACH mail every day.
- **Fix:** `2311b9c`: the tracker's choice sync keeps a name that has an open clinical-disagreement item. The text
  says what to do when no filing can be made (`CLINICAL_LEFT_OPEN_IF_NOT_V20_8`).
- **Test:** 6 of 124 checks fail on `a66b908`.
- **Review:** verified. On production, `12` has 26 rows and 0 clinical items.
- **Follow-up:** the kept names were compared too loosely (TR-TR23, fixed in round 4). The portal's own choice sync
  still drops the name (PT-PJ12, in progress in round 4).
- **Left open:** P66 covers an item the Medical Director on record cannot file.

**Tracker: round 4 follow-ups to the round 3 review.**

The round 4 tracker fixes are on `fix8/post3b` (`7c2833f` to `b5b4f20`, build `4de2e08e`), merged as `415fa85`. Each
test below is new, and the counts are on the commit before the fix. The fixers changed no existing assertion.

#### TR-TR21: A false BLOCKER after a rollback and a re-paste of the same build
Severity: Low (round 3 review OPS-1 medium, rated low by the skeptic) · Workflow: scheduled jobs, HOME · **Status: Fixed and verified in staging (stubs and simulated clock); delta review wf_3f53efbb-acf running**
- **Was wrong:** two cases make liveness reuse a build's old start and completion rows:
  - the same `Code.gs` is pasted again after a rollback;
  - a later v20.8 build is rolled back to this one.
  Right at the paste, each job whose last completion under this build is older than its window is reported as NOT
  COMPLETING, with advice to roll back. In the simulation the `monthlySnapshot` BLOCKER lasted up to about 445
  hours. A build with a different stamp is not affected.
- **Fix:** `7c2833f`: each return of a build gets its own liveness window.
  - A later v20.8 build rolled back to this one is handled by itself. A start row of another build that is newer
    than this build's start rows counts as an interruption. The next run writes a new start row, and only rows after
    it count.
  - A re-paste after a rollback to v20.7.1 needs a hand step. v20.7.1 writes no row that marks it (checked against
    the deployed line's code). So a new editor-only function, `restartLivenessAfterRollbackV20_8`, writes one INFO
    start row and sets the script property. It changes no trigger and sends nothing. RELEASE.md says when to run
    it.
  - A window restarts only at such a row, never from a time gap. So a job whose trigger is really dead still reaches
    BLOCKER at the end of the new window.
- **Test:** `tracker-clock-refusal` TR21: 15 of 120 checks fail on `5c37e74` (with a no-op stand-in for the new
  function). The simulated cases run 40 days each.
- **Review:** the delta review is running.
- **Left open:** running the restart function at the wrong time delays a genuine BLOCKER by up to one window. The
  fixer also recorded two edge cases: a log read split across chunks, and one `systemLog_` write overwriting
  another.

#### TR-TR22: The two-key backing check ignored rule K1
Severity: Nit (round 3 review DEC-2, low) · Workflow: reconciliation preview · **Status: Fixed and verified in staging (stubs and simulated clock); delta review wf_3f53efbb-acf running**
- **Was wrong:** for a name on two active master rows, the release keys count nothing and leave the item open (fail
  closed). A hand closure typed "Training + Medical Director" is still reported as backed. The same happens on
  `136a3a0`, so this is not a regression.
- **Fix:** `6a9d100`: when the name is ambiguous under rule K1, the closure is not backed. For an archived name the
  check is unchanged: both keys on `16` since Raised. Section 5 of the preview says so.
- **Test:** `tracker-post3b-tr` TR8 section: 2 of 141 checks fail on `7c2833f`.
- **Review:** the delta review is running.

#### TR-TR23: The names kept on the Decision Record were compared loosely
Severity: Nit (round 3 review DEC-4, low) · Workflow: form choices · **Status: Fixed and verified in staging (stubs and simulated clock); delta review wf_3f53efbb-acf running**
- **Was wrong:** TR18 compares and de-duplicates the kept names by their cleaned, case-sensitive text, without the
  exclusions the active list applies. A case variant of an active trainee, test or EXAMPLE names in LIVE mode, or a
  name on no master or archive row could become a choice. No wrong record results. On production, `12` has 26 rows,
  0 clinical items and 1 EXAMPLE row (not clinical).
- **Fix:** `91ae36c`: a new function, `decisionRecordKeptNamesV20_8_`, compares the kept names by normalised name and
  keeps each once. A name is dropped in any of these cases:
  - an active trainee already covers it;
  - it is on neither `01 TRAINEE MASTER` nor `17 TRAINEE ARCHIVE` (a VOID archive row does not count);
  - the active list would exclude it (an EXAMPLE name, or a test name outside TEST mode).
  A kept name uses its master or archive spelling.
- **Test:** `tracker-post3b-tr` TR18 section: 8 of 151 checks fail on `6a9d100`.
- **Review:** the delta review is running.
- **Left open:** an open item whose name is dropped cannot be filed from the form. It stays open, and the daily
  checks keep reporting it, as before TR18.

#### TR-TR24: A queue loop could overwrite another decider's queue row
Severity: Low (round 3 review DEC-5; pre-existing on the deployed line) · Workflow: Work my queue, Approve on tab 23 · **Status: Fixed and verified in staging (stubs and simulated clock); delta review wf_3f53efbb-acf running**
- **Was wrong:** both queue loops write the decision to the `20` row before the single writer checks the row.
  Suppose another decider records the request while the session is answering its prompts. The loop then overwrites
  that row's DECISION, DECIDED BY, date and reason with a decision that is never recorded, and counts it as
  Returned. `21 SKILL SIGN-OFF LOG` is not changed.
- **Fix:** `0604aac`: under the script lock the loop reads the live row again. It writes only when RECORD STATUS is
  OPEN and DECISION is blank.
  - Otherwise nothing is written, and the item is skipped with "SKIPPED: decided by someone else while you were
    answering. Nothing was written for this row."
  - Approved and Returned are counted only when the single writer records the decision. Anything else is counted
    under a new summary line, "Not recorded : N".
- **Test:** `tracker-post3b-tr` TR24 section: 8 of 164 checks fail on `91ae36c`.
- **Review:** the delta review is running.
- **Left open:** a draft typed into the sheet by hand can still race.

#### TR-TR25: A self-contradictory warning when the trigger list could not be read
Severity: Nit (round 3 review DEC-7) · Workflow: decision intake, scheduled jobs · **Status: Fixed and verified in staging (stubs and simulated clock); delta review wf_3f53efbb-acf running**
- **Was wrong:** take a live submission whose first read of the trigger list fails and whose second read succeeds.
  The warning then reads "its triggerUid is the trigger of onHubFormSubmit, not of onHubFormSubmit". The address is
  still not used (fail closed); only the text is wrong.
- **Fix:** `1c45c0e`: one read of the trigger list gives both the answer and its reason. The form-submit gate uses
  it, and so does the clock gate, which had the same two reads since TR1.
- **Test:** `tracker-post3b-tr`, after the TR20 cases: 2 of 166 checks fail on `0604aac`.
- **Review:** the delta review is running.

#### TR-TR26: The start row and the "read only" texts
Severity: Nit (round 3 review OPS-3 and OPS-4) · Workflow: release texts · **Status: Fixed and verified in staging (stubs and simulated clock); delta review wf_3f53efbb-acf running**
- **Was wrong:**
  - Two overlapping first executions can both write a start row; the earliest counts, so liveness is unaffected. The
    texts promise exactly one.
  - The health check and the matrix preview call themselves read only, and so do RELEASE.md steps 3 and 5 and the
    approval request. Yet the first execution of the build writes the start row and creates one script property.
- **Fix:** `b5b4f20`, wording only. The health check header now ends "— read only, except one liveness start row
  and one script property (SCEMS_LIVENESS_STARTED_BUILD) per build". The matrix preview header names the same
  exception, and the code comments say "one start row (rarely two; the earliest counts)". RELEASE.md steps 3, 5 and
  6 and the approval request say the same.
- **Test:** `tracker-clock-refusal` TR26: 2 of 122 checks fail on `1c45c0e`.
- **Review:** the delta review is running.

**Portal (`fix8/post3b-portal`, then `fix8/post3b-joint-portal` from PT-PJ1).**

#### PT-P11: Name-, email- and ID-keyed maps had a prototype
Severity: Info (round 8b integration review R5, portal side) · Workflow: access, visibility, writes · **Status: Fixed and verified in staging**
- **Was wrong:** maps that decide access, visibility or a write were plain objects, so names such as "__proto__" or
  "constructor" did not behave like other names.
- **Fix:** `c91f0e0`: every such map has no prototype, in nine files.
- **Test:** `test/portal-prototype-names.test.js`: 68 of 340 checks fail per build on `54f36cc`.
- **Review:** verified by the first portal review.

#### PT-R1 / PT-R3: A stale plain approval was checked for its reason first
Severity: Info (round 8b re-review R1 and R3) · Workflow: skill sign-off · **Status: Fixed and verified in staging**
- **Was wrong:**
  - A plain approval of a skill the gate no longer opens was answered about its reason before it was refused as
    stale.
  - `expect.gate` accepted values other than exactly "ready" or "override".
  - In the walkthrough, a second tab approving a request another tab had just approved got the gate's answer, not
    "That row is APPROVED, not OPEN".
- **Fix:**
  - `649fed6`: the rule V refusal comes first, and `expect.gate` must be exactly "ready" or "override", or absent.
  - `e53b389`: the row's own refusal comes first, then the gate.
- **Test:** `test/portal-gate-intent-strict.test.js`:
  - R1: 17 checks per build fail on `54f36cc`, and R3: 37 (54 of 93 together).
  - R1 follow-up: 4 of 123 fail per build on `bcc67e1`, and walkthrough step `stale-approve-refused-by-server` fails
    on all three devices on `a2ebb74` and `bcc67e1`.
- **Review:** verified. R2 was superseded by PT-I6. R4 (words join where a marker is removed) is left as it is.

#### PT-I6 / PT-S3 / PT-I6R1a: A plain approval whose reason carries [THRESHOLD OVERRIDE]
Severity: Nit (verifier v4); review S3 low, rated nit by the skeptic; review I6R1-a low · Workflow: skill sign-off · **Status: Fixed and verified in staging**
- **Was wrong:**
  - A plain approval of a READY skill stored a typed [THRESHOLD OVERRIDE] marker, so the record read like an
    override.
  - After I6, a marker with a hidden character inside was not recognised (S3).
  - The page's own I6 check said "This skill is ready for validation" after the matrix had stopped calling it ready
    (I6R1-a).
- **Fix:**
  - `3b8c8b1` (I6): the server refuses such an approval, with nothing written.
  - `28729f9` (S3 and I6R1-a): S3 also recognises the marker with format and combining characters removed. The page
    check is removed, so the page now shows the server's answer.
- **Test:** I6: 20 checks per build fail on `649fed6`. S3 and I6R1-a are part of the 43 of 166 that fail per build
  on `f153687`. Walkthrough step `gate-marker-server-decides`.
- **Review:** verified. The tracker's own sign-off path still stores such a reason as typed. A nested
  "[[THRESHOLD OVERRIDE]]" leaves "[]" (left as it is).
- **Follow-up:** look-alike letters: PT-PJ6.

#### PT-S1: ACTIVE cells in the portal
Severity: Low (check 2); review S1 high, rated low by the skeptic · Workflow: access, roster, DECIDED BY PERSON ID · **Status: Fixed and verified in staging**
- **Was wrong:**
  - A fullwidth "N" on `22 FTO ROSTER` granted the FTO role. U+2063 or U+200E next to "N" on `90 PERSON REGISTRY`
    read as active.
  - The first fix (`a2ebb74`) used NFKC, which turned some roster words into text the word test no longer
    recognised. For example, "Retired" followed by a superscript one became "Retired1". That widened 49,242
    one-character variants to active (S1).
- **Fix:**
  - `a2ebb74`: ACTIVE is read after NFKC normalisation and removal of format and combining characters.
  - `f153687` (S1): the cell is read both ways, and the row is inactive when either reading says so (fail closed).
  - Rule K2's allow-list for the Medical Director is unchanged.
- **Test:** `test/portal-active-cell-rule.test.js`: 51 of 330 checks fail per build on `3b8c8b1`. S1: 106 fail per
  build on `e53b389`; its sweep of every code point around each roster word covers 29,184,007 cells.
- **Review:** verified with a 9.3 million-cell sweep and 3.9 million cells of registry parity. The portal is never
  less strict than the tracker. On production, all 64 ACTIVE cells (23 on the FTO roster, 41 on the registry) read the same in every
  reading (P22, P41).

#### PT-S2 / PT-S4: Sign-off refusals did not answer in their own words
Severity: Low, rated a wording nit by the skeptic (S2); nit (S4) · Workflow: skill sign-off · **Status: Fixed and verified in staging**
- **Was wrong:**
  - A repeat Accept on a skill already SIGNED OFF got the stale-request refusal (S2).
  - When the row now held another request, the reason refusal answered first (S4).
- **Fix:** `28729f9`: "That skill is already SIGNED OFF on the matrix. Nothing was written." The full rule V refusal
  comes first.
- **Test:** part of the 43 of 166 checks that fail per build on `f153687`.
- **Review:** verified.

#### PT-U1 / PT-U1a / PT-U1b: The report's "Skills signed" header
Severity: Not rated (check 12; P3-O4 not fixed at `54f36cc`); review U1-a low, rated none (pre-existing); U1-b nit, rated none · Workflow: printable report, trainee home · **Status: Fixed and verified in staging**
- **Was wrong:**
  - The header read "0 / 0" before Phase 4 or for a closed trainee. It came from the release assessment, not from
    the report's own skills table.
  - It also read 0 when `05` could not be read (U1-a).
  - "Signed off" in another case or spacing did not count as signed (U1-b).
- **Fix:**
  - `bcc67e1` (U1): the header counts the rows of the report's own table.
  - `e4a797f`: "Not read", with the reason, when `05` cannot be read (U1-a). Case and spacing variants count as
    signed on the report, the trainee home and the person screen; the release gate keeps the tracker's exact reading
    (U1-b).
- **Test:** `test/portal-v5-report-screens.test.js`: U1: 9 checks per build fail on `a2ebb74`. U1-a: 12, and U1-b: 6
  per build on `28729f9`.
- **Review:** verified. On production, the matrix has 196 rows, 31 are signed off by either reading, and 0 differ.

#### PT-U2: The printed report carried no trash caution
Severity: Low (verifier v5, check 12) · Workflow: printable report · **Status: Fixed and verified in staging**
- **Was wrong:** when Drive could not confirm that the tracker is out of the trash, the desk warned but the printed
  report did not.
- **Fix:** `bcc67e1`: the report carries the same caution under "Note:".
- **Test:** 2 checks per build fail on `a2ebb74`.
- **Review:** verified.

#### PT-U3 / PT-U3a: Touch targets under 44 px
Severity: Nit (verifier v5; pre-existing CSS); review U3-a low, rated none (pre-existing) · Workflow: all screens · **Status: Fixed and verified in staging**
- **Was wrong:** the Back control was 31 px tall when the web font did not load (P3-O5 not fixed). The Division tabs
  on phone and tablet, and the report's Print button (36.5 px), were also under 44 px.
- **Fix:** `bcc67e1` (Back and tabs) and `e4a797f` (U3-a, the Print button): each is at least 44 px. The desktop tab
  strip is unchanged.
- **Test:** walkthrough checks `back-button-at-least-44px-on-every-screen` and `division-tab-targets-at-least-44px`
  failed on `a2ebb74`, and 2 of 3 style checks failed per build. U3-a: 1 check per build fails on `28729f9`.
- **Review:** verified.

#### PT-U4 / PT-U4a-d: Screens promised actions that were not there
Severity: Not rated (verifier v5); review U4-a low, rated nit; U4-b low; U4-c low, rated nit; U4-d nit (all pre-existing) · Workflow: supervisor, Division, trainee and FTO screens · **Status: Fixed and verified in staging**
- **Was wrong:**
  - The supervisor strip said "Tap a name for the next move" over names that open nothing.
  - An empty People tab said "Pick a name".
  - A read-only portal offered to clear a form response or settle a pair.
  - Smaller read-only and form-link texts made promises the screen could not keep.
- **Fix:** `bcc67e1` and `e4a797f`: each screen says what was read and what can be done.
- **Test:** U4: 8 checks per build fail on `a2ebb74`, and walkthrough `supervisor-screen-promises-no-tap` fails on
  all three devices. U4-a to U4-d: 7 per build fail on `28729f9`.
- **Review:** verified.

#### PT-PR3: The Training Division had no list of open 72-hour decisions
Severity: Not rated (critic downgrade of check 7) · Workflow: decisions, Division desk · **Status: Fixed and verified in staging**
- **Was wrong:** the Division's screens did not show the open items on `12 DECISION QUEUE`, so the 72-hour decisions
  could only be seen in the tracker.
- **Fix:** `0a2847d`. The Decide tab lists every open item by the tracker's own closure rule, so its count is the
  tracker's (HOME H7). Each card shows:
  - trainee, item type, raised and due time;
  - a deadline word: "overdue" is past the due time today, and "breached" is due before today;
  - the evaluation that raised it;
  - the prefilled Decision Record link when form links are live.
  Items routed to the Medical Director are listed read only. An unreadable `12` is said, never shown as "nothing
  due".
- **Test:** `test/portal-division-decisions.test.js`: 55 of 70 checks fail per build on `e4a797f`, and 8 of 9
  walkthrough checks fail. The count is checked against the tracker's own functions on the same grid.
- **Review:** verified. The counts match the tracker's open-work totals, HOME's DUE list and the daily check. On
  production, `12` has 26 rows, 0 open and 0 CANCELLED. A row typed CANCELLED with a blank DECISION is open to the
  tracker, so the portal lists it with its status. The review's follow-ups are PT-PJ1, PT-PJ3 to PT-PJ5 and
  PT-PJ7.

#### PT-PR4: The walkthrough's sideways-scroll check could miss clipped content
Severity: Low (the refuter of check 13: test quality); sticky top bar nit · Workflow: all screens · **Status: Fixed and verified in staging**
- **Was wrong:** the check measured the page's scroll width only, so content clipped inside `.app` passed. `.app` was
  also a scroll container, so the top bar did not stick on tablet and desktop.
- **Fix:** `15ce8f6`: the check measures every rendered element. `.app` clips without becoming a scroll container.
  All 76 sideways checks pass, so no real overflow was found.
- **Test:** walkthrough probes fail with the old measurement. On `0a2847d`'s CSS the top bar moved off screen (top
  28 px to -572 px), and 2 of 86 style checks fail per build.
- **Review:** verified. The follow-ups are PT-PJ2 and PT-PJ8.

The joint portal review (`wf_27eb1f1a-ca2`) verified PT-PJ1 to PT-PJ10 on both builds; its findings are in each entry.

#### PT-PJ1: Division decision cards for a name on two active rows
Severity: Low (second portal review) · Workflow: decisions, rule K1 · **Status: Fixed and verified in staging**
- **Was wrong:** a decision card for a name on two active master rows carried no K1 caution, and showed the
  evaluation text and Decision Record rationale of one of the two people. This includes the NRT evaluation PR3 added.
- **Fix:** `47de155`: every Division decision card carries the K1 caution. For an ambiguous name, the written text
  is replaced by one sentence saying why.
- **Test:** `portal-division-decisions` D7: 8 of 79 checks fail per build on `e3b1ecf`.
- **Review:** verified. Both decision lists carry the caution, and no narrative text is left for any evidence kind.
  Cards for other names are byte-identical to `e3b1ecf`.
- **Production:** none affected today (0 names on two active rows).

#### PT-PJ2: Keyboard focus could land under the sticky top bar
Severity: Low (second portal review) · Workflow: all screens · **Status: Fixed and verified in staging**
- **Was wrong:** once the bar stuck (PT-PR4), a control reached by Tab could sit under it.
- **Fix:** `f1a55f2`: the scroll padding clears the bar.
- **Test:** 2 of 88 unit checks fail. The new walkthrough check failed 3 times on `47de155`:
  - desktop: 15 focus stops wholly under the bar;
  - tablet: 15 partly under it;
  - phone: 3 wholly and 2 partly under it.
- **Review:** verified at the walkthrough's sizes. At 320 px the bar is taller than the padding (PT-PJ16, round 4).

#### PT-PJ3 / PT-PJ7: The Decide tab's headline and counts
Severity: Low (PJ3); nit (PJ7) (second portal review) · Workflow: Division desk · **Status: Fixed and verified in staging**
- **Was wrong:**
  - The Decide tab could say "Nothing waiting" while a decision was due, or while `12` could not be read (PJ3).
  - The counts covered only the 25 listed cards: with 34 items open, 25 were counted (PJ7).
- **Fix:** `20269ab` (PJ3): "Not known" with the reason, "No sign-off waiting" when only decisions are open, and
  "Nothing waiting" only when nothing is. `da27e86` (PJ7): all open items are counted before the list limit.
- **Test:** D8: 4 of 86 checks fail per build on `f1a55f2`. D11: 3 of 112 fail on `93923df`.
- **Review:** verified. The totals equal the tracker's own counts from 0 to 60 open items.
- **Production:** none affected today (0 open items).

#### PT-PJ4: The Division home load opened forms
Severity: Nit (second portal review, rated nit by the skeptic) · Workflow: Division desk · **Status: Fixed and verified in staging**
- **Was wrong:** after PR3, loading the Division home looked up the Decision Record link, which opens the form.
- **Fix:** `038ffb6`: the home load reads only sheets and script properties. The link is fetched on request by a new
  Division-only call (`decisionRecordLinkV1`). That call is refused when form links are off and is limited to the
  Division's own open items. The page shows a button, a working state, and the server's words with "Try again".
- **Test:** D9: 9 of 101 checks fail per build. In `portal-fast-load`, 3 of 16 fail on `20269ab`.
- **Review:** verified.
  - The Division's page load opens no form and writes no property, cache entry or sheet. This held in 12 states,
    with forms readable and unreadable. On `e3b1ecf` the same states opened a form once or twice and wrote
    properties.
  - The new call is refused for every other role, an outside account and an unnamed visitor. It is also refused for
    items routed to the Medical Director and while form links are off.
  - The call never prefills FILED BY, writes only the existing form cache, and sends no mail.
  - The Medical Director's screen and links are unchanged in 20 scenarios per build.
  - The review confirmed two follow-ups: PT-PJ13 (the page jumps to the top) and PT-PJ14 (failure answers), both in
    round 4.

#### PT-PJ5: "Breached" for a row with no due date
Severity: Nit (second portal review) · Workflow: Division desk · **Status: Fixed and verified in staging**
- **Was wrong:** a row with no due date got a due time estimated from Raised, and could be called "breached".
- **Fix:** `5ec11fd`: an estimated due date is never "breached" (it says "overdue"), and the card says the date was
  estimated. This matches the tracker's HOME on the fixture.
- **Test:** D10: 5 of 108 checks fail per build on `038ffb6`.
- **Review:** verified. The result matches the tracker's daily check on 288 rows per build (`e3b1ecf` had 105
  mismatches). The wording is a follow-up: PT-PJ15, round 4.
- **Production:** 0 rows with a due cell that is not a date.

#### PT-PJ6: Look-alike override markers
Severity: Nit (second portal review) · Workflow: skill sign-off · **Status: Fixed and verified in staging**
- **Was wrong:** a [THRESHOLD OVERRIDE] marker typed with Cyrillic or Greek capitals, or with Hangul or Braille blank
  letters, was not recognised on a plain approval.
- **Fix:** `93923df`: those letters are folded before matching.
- **Test:** 20 of 190 checks fail per build on `5ec11fd`.
- **Review:** verified. Ordinary Greek, Cyrillic, Korean, Braille, accented and emoji reasons are stored exactly as
  typed.
- **Left open:**
  - Lower-case look-alikes and other confusable characters are not folded.
  - On the override path, a look-alike marker still counts as the person's own words (pre-existing; not confirmed
    as a defect of this round; see "Left open" below).

#### PT-PJ8: The sideways check still missed text cut off inside a box
Severity: Nit (second portal review, rated nit by the skeptic) · Workflow: walkthrough · **Status: Fixed and verified in staging**
- **Was wrong:** boxes with overflow hidden or clip, and long unbroken text, were not measured.
- **Fix:** `65fc85a`: the check measures text runs and clipped boxes. Three probes show it catches such content and
  passes once it is removed.
- **Test:** 5 checks fail with the old measurement. All 137 sideways checks pass.
- **Review:** verified. Run at 320 px, the check also catches the pre-existing Menu overflow (PT-PJ17), so it is not
  vacuous.

#### PT-PJ9: Skills showed as zero when `05` could not be read
Severity: Nit (second portal review; the skeptic rated it real=False, pre-existing) · Workflow: trainee home, person sheet · **Status: Fixed and verified in staging**
- **Was wrong:** if `05 SKILLS PROGRESS` could not be read, the trainee home and the person sheet showed zeros.
- **Fix:** `29f72d1`: "Not read", with the reason.
- **Test:** 10 of 98 checks fail per build on `da27e86`.
- **Review:** verified. A renamed tab, a blank tab and a moved header all give "Not read", and a tab that can be read
  but is empty keeps a real 0.
- **Left open:** a `05` that is readable but misread still shows zeros (pre-existing; not confirmed as a defect of this
  round; see "Left open" below).
- **Production:** `05` is readable.

#### PT-PJ10: The report's skills table was too wide on a phone
Severity: Nit (second portal review) · Workflow: printable report · **Status: Fixed and verified in staging**
- **Was wrong:** on a phone the report was 457 px wide in a 390 px screen.
- **Fix:** `cf4f638`: on screen only, the skills table scrolls in its own box, which keyboard users can reach. The
  print rules are unchanged.
- **Test:** 2 of 102 unit checks fail per build on `65fc85a`, plus the phone report check.
- **Review:** verified.

#### PT-PJ12: The portal's form-choice sync dropped a kept Decision Record name
Severity: Low (round 3 tracker review DEC-1, medium, rated low by the skeptic; pre-existing portal behaviour) · Workflow: form choices, clinical review · **Status: Fix in progress (round 4)**
- **Was wrong:** in LIVE mode, the portal rewrites the Decision Record's Trainee list to active trainees only. It
  does this after add trainee, add FTO, undo, release, close and retire. So a closed trainee with an open
  clinical-disagreement item drops off again after TR-TR18 kept them. Script writes do not fire the tracker's edit
  trigger (INFERRED). On production, `12` has 0 clinical items.
- **Fix:** in progress in round 4: keep those names on the Decision Record only. The P66 note covers it.

#### PT-PJ13: The Decision Record link button jumped the desk to the top
Severity: Low (joint portal review, interface lens; new in PJ4) · Workflow: Division desk · **Status: Fix in progress (round 4)**
- **Was wrong:** pressing "Get the Decision Record link" repaints the whole desk and scrolls to the top.
  - The busy state, the error with "Try again" and the finished link are drawn about 1,800 to 3,000 px below, out
    of view, and keyboard focus falls to the page.
  - A late answer also scrolls another Division tab back to the top.
  - On a phone, the second click of a double-click landed on another card's Decide button and opened a different
    trainee's sign-off screen. That screen needs a typed reason, so nothing was written.
- **Fix:** in progress in round 4.

#### PT-PJ14: The link call's failure answers
Severity: Nit (joint portal review, server lens) · Workflow: Division desk · **Status: Fix in progress (round 4)**
- **Was wrong:** two failures gave the wrong message. Nothing is written in either case.
  - When the form cannot be opened, the call returns the plain form link with no trainee filled in, and the page
    does not say so.
  - When `12 DECISION QUEUE` cannot be read, the refusal says there is no open item for that name, instead of saying
    the tab could not be read.
- **Fix:** in progress in round 4.

#### PT-PJ15: The "estimated due" wording
Severity: Nit (joint portal review, server lens) · Workflow: Division desk · **Status: Fix in progress (round 4)**
- **Was wrong:** when column E of `12` holds a due date typed as text or as a number, the card says the row has no due
  date. In fact the row has a date the portal cannot read as a date. The "breached" parity with the daily check is
  correct.
- **Fix:** in progress in round 4.

#### PT-PJ16: At 320 px the top bar is taller than the scroll padding
Severity: Nit (joint portal review, interface lens) · Workflow: all screens · **Status: Fix in progress (round 4)**
- **Was wrong:** at 320 px wide the sticky bar wraps to 114 px in STAGING mode and 131 px in PRODUCTION mode, while
  the padding is 104 px. A focused tab can sit up to 49% under the bar. Nothing is wholly covered, and in LIVE mode
  the bar is 92 px. The walkthrough's devices are all 390 px or wider.
- **Fix:** in progress in round 4.

#### PT-PJ17: At 320 px the Division's Menu tab scrolls sideways
Severity: Nit (joint portal review, interface lens; pre-existing) · Workflow: Division Menu · **Status: Fix in progress (round 4)**
- **Was wrong:** an unbreakable code snippet runs past the screen: the page is 351 px wide in a 320 px screen.
  `e3b1ecf` gives the same result.
- **Fix:** in progress in round 4.

**Identity and locks (`fix8/post3b-ident` and `fix8/post3b-joint-ident`).**

#### ID-I1 / ID-ID1 / ID-ID3: Rule K1 wherever a name picks a master row
Severity: Medium, latent (check 3); review ID-1 low; ID-3 nit (pre-existing) · Workflow: every trainee record and write · **Status: Fixed and verified in staging**
- **Was wrong:** readers and writers took the first or last master row of a name.
  - A re-enrolled trainee saw the old cleared enrolment: its level, phase and FTO.
  - Two active rows for one name were merged into one record, shown to both trainees, both FTOs and both
    supervisors.
  - Advance and close wrote the first active row, and coaching reached both people.
  - After the fix, a hand-made call naming another trainee's request could still write a decision (ID-1).
  - The status-in-doubt hold ran after the stale check (ID-3).
- **Fix:**
  - `a7ae695` (I1): exactly one active row is used. With two or more, every write refuses with the K1 text and
    writes nothing. The trainee, the FTO and the supervisor see a notice and no data. The Division and the Medical
    Director see the record with a caution.
  - `68f3893` (ID-1): K1 runs on the trainee of the row rule V matched, under the lock.
  - `8466e8f` (ID-3): the hold runs right after K1.
  - The release refusal starts with the K1 text and adds a detail paragraph, because vectors V53 and F1 need it.
- **Test:**
  - `test/portal-identity-k1.test.js` (I1 to I3 and the page): 55 checks fail per build on `c91f0e0`.
  - `test/portal-review-ident.test.js`: ID-1, 5 checks fail per build on `9f52bdb`; ID-3, 6 fail on `bbed767`.
  - N4 (`4baec75`) fixed a walkthrough wait; 2 phone checks failed before.
- **Review:** verified. Production has 0 names on more than one active row, so nothing changes today.

#### ID-L1 / ID-JI4: The Division saw the right row for each enrolment
Severity: Low (first identity review L1); review L1-OTHERBOOK nit, rated low · Workflow: Division person sheet, report · **Status: Fixed and verified in staging**
- **Was wrong:** for a name on two active rows, the person sheet read clearance, phase, readiness and forms from the
  first active row for every entry of the name. Rows in another listed book all shared the key -1.
- **Fix:**
  - `589bea9` and `4831622` (L1): each entry opens the master row it came from, and the sheet says which.
  - `7fdcf6d` (JI4): rows in another book are keyed by their own row and book, and the old -1 key is refused.
- **Test:** L1: 13 checks fail per build on `8466e8f` (`4831622` fixed a regression of the owner-gate test). JI4: 11
  checks fail on `470ee1d`.
- **Review:** verified. The joint review did not confirm JI4-REPORT-PER-CARD (pre-existing): the report from either
  card shows the first active row, labelled.

#### ID-I2 / ID-I3: FTO scope and evidence ownership
Severity: Low (check 3; I3 latent) · Workflow: FTO record access, record and report views · **Status: Fixed and verified in staging**
- **Was wrong:**
  - An FTO named on any master row of a name, including a closed one, could open the current record (I2).
  - The record views owned `19` rows by the TRAINEE cell, while the tracker uses the PERSON ID (I3).
- **Fix:** `a7ae695`: FTO scope only through the row K1 picks. `19` rows are owned by PERSON ID, as in the tracker.
- **Test:** sections I2 and I3 of `portal-identity-k1`.
- **Review:** verified. On production, 0 rows have a PERSON ID owner that differs from the TRAINEE owner.

#### ID-I4: Three portal writes took no lock
Severity: Low (check 5) · Workflow: Settle, form review, coaching acknowledgement · **Status: Fixed, live behaviour BLOCKED**
- **Was wrong:** `settleDuplicateV1`, `reviewFormResponseV1` and `ackCoachingV1` wrote without the portal lock. Two
  racing saves each passed the "already done" check, and `PORTAL SETTLEMENTS` and `PORTAL FORM REVIEWS` went from 0 to
  2 rows.
- **Fix:** `a7ae695`: each runs inside the portal lock, with the "already done" check inside it.
- **Test:** `test/portal-locks-post3b.test.js` (I4 and I5): 18 checks fail per build on `c91f0e0`.
- **Review:** verified. Real lock contention is BLOCKED.

#### ID-I5 / ID-N3: Failed form lookups were cached
Severity: Nit (verifier v6); review N3 nit · Workflow: form links, the Medical Director's FILED BY prefill · **Status: Fixed, live behaviour BLOCKED**
- **Was wrong:** a failed form lookup was cached as empty until `warmFormCache` ran, so a passing failure (for
  example the FILED BY prefill) stayed missing.
- **Fix:** `a7ae695` (I5): only successes are cached in script properties. `0462dfa` (N3): a failure is remembered
  for ten minutes in the cache and then tried again.
- **Test:** `portal-locks-post3b` I5 and `portal-review-ident` N3: 8 checks fail per build on `4831622`.
- **Review:** verified.
- **Left open:** entries cached empty before this release are still honoured on page load (P63). Caching of successes
  also happens in PRODUCTION mode (P60).

#### ID-I7 / ID-L2: The Settle list called one combined response "written twice"
Severity: Low (check 11); review L2 low, rated nit · Workflow: Division Inbox, Settle · **Status: Fixed and verified in staging**
- **Was wrong:**
  - One Skills Quick Log response is written as one `19` row per skill, all with the same response id. Each such
    response was listed as "the SAME form response, written twice".
  - Undated rows, and a skill keyed by SKILL ID on one row and by name on another, were not raised (L2).
- **Fix:** `a7ae695` (I7): rows are keyed by response id and skill. A second write must be more than 1 second after
  the first, or repeat an EVENT ID (P64). `7910598` (L2): a group with an undated row is raised, and a skill with a
  blank SKILL ID is keyed by name.
- **Test:** `test/portal-settle-combined.test.js`: 18 checks fail per build on `c91f0e0`. L2: 6 fail on `589bea9`.
- **Review:** verified. On production, Settle items went from 7 to 2. The 5 removed were combined responses of 9,
  10, 9, 16 and 11 rows. The 2 left are DAY items: two shift evaluations on one day, and two reflections on one day.
  Production batches span at most 21 ms.

#### ID-N1 / ID-N2 / ID-JI1 / ID-JI3: Settling a response written twice
Severity: Nit (N1, N2); review S1 medium (JI1); S3 low (JI3) · Workflow: Settle · **Status: Fixed and verified in staging**
- **Was wrong:**
  - A response written twice gave one Settle item per doubled skill (N1).
  - A name on two active rows showed settle buttons that then refused (N2).
  - On a grouped item, "This one stands" recorded the wrong rows when the writes could not be told apart (JI1).
  - A grouped settlement also settled skills doubled after the page was opened (JI3).
- **Fix:**
  - `fdc72b0` (N1): one grouped item per response, settled in one write with one audit row.
  - `c325f10` (N2): the caution, and no buttons.
  - `ca99a41` (JI1): "This one stands" is refused, with nothing written, when an EVENT ID repeats in the marked write.
  - `470ee1d` (JI3): the page sends the keys it showed. A key not shown refuses the press: "This item has changed
    since you opened it. Nothing was written."
- **Test:** N1: 18 checks fail per build on `0462dfa`. N2: 5 on `ac03fc4`. JI1: 8 on `e3b1ecf`. JI3: 8 on `c4608f1`.
- **Review:** verified. The joint review confirmed two follow-ups: JI1-TIME (now ID-JI7) and JI3-PAGE-STALE (now
  ID-JI9).

#### ID-I8 / ID-ID2: Response tabs classified as the tracker does
Severity: Medium, latent (from TR-TN2); review ID-2 low · Workflow: Division Inbox, unprocessed responses · **Status: Fixed and verified in staging**
- **Was wrong:**
  - With email collection on, every Decision Record filing would show as a waiting response (I8).
  - A skills tab with a "Filed by" question disappeared from the Inbox (ID-2).
- **Fix:** `a7ae695` (I8): the decision tab is recognised by header. `bbed767` (ID-2): tabs are classified in the
  tracker's order, with the TR12 rule; only the decision class is skipped.
- **Test:** `test/portal-decision-email.test.js`: 15 checks fail per build on `c91f0e0`.
  `test/portal-response-tab-classes.test.js` (new): 40 fail per build on `68f3893`. Both projects test against
  `test/fixtures/response-tab-classes.json` (`e3b1ecf` adds the tracker's side).
- **Review:** verified. 38 vectors, 0 disagreements. On production, `Form Responses 29` and `7` have no Email Address
  today, and the 10 response tabs (57 rows) are listed the same before and after.

#### ID-PR1 / ID-JI5: A book that is not the tracker read as an empty programme
Severity: Medium (the refuter of check 1); review PR1-HDR medium, rated low and pre-existing · Workflow: every screen and write · **Status: Fixed and verified in staging**
- **Was wrong:**
  - A target book with no `01 TRAINEE MASTER` or `22 FTO ROSTER`, or another readable spreadsheet, read as an empty
    programme for every role with no error. Writes were accepted: an FTO could be added to such a book.
  - A book with those tabs but no header on row 4 did the same (JI5).
- **Fix:** `42cf9a9` (PR1): the portal refuses such a book (NOT_A_TRACKER), naming the missing tab, and every write
  refuses. The page says "The portal is not pointed at the tracker", with the fix. `7b671e6` (JI5): row 4 of both
  tabs must hold the expected headers.
- **Test:** `test/portal-not-a-tracker.test.js`: 162 checks fail per build on `a7ae695`. JI5: 28 fail on `7fdcf6d`.
  Walkthrough steps `book-no-master` and `book-not-tracker`.
- **Review:** verified. Production passes: `01` has TRAINEE on row 4, and `22` has FTO NAME on row 4.
- **Left open:** an unnamed visitor still gets no error code (P58). Other listed books are not header-checked.

#### ID-PR2 / ID-JI6: The portal counted every form response as waiting
Severity: Medium (the refuter of check -1; regressed from portal-2.11.0, 29 of 29, to portal-2.12.0, 57 of 57); review PR2-HANDOVER low, rated nit · Workflow: Division Inbox, reconciliation · **Status: Fixed, live behaviour BLOCKED**
- **Was wrong:**
  - A response was "in the log" only by a response-ID column, which no Form Responses tab has, so all 57 were
    waiting.
  - A response copied onto two tabs counted twice.
  - Handover responses were counted as waiting (PR2-HANDOVER).
- **Fix:**
  - `af011d0` (PR2): the portal uses the tracker's join for skills responses, so a copy counts once.
  - `a666688` (JI6): handover responses are listed as handover cards, never waiting, and paired with their `93` row by
    the tracker's rule.
- **Test:** `test/portal-skills-waiting.test.js`: 28 checks fail on `42cf9a9`. JI6: 12 fail on `7b671e6`.
- **Review:** verified. On production, waiting went from 57 of 57 to 5 of 31 (PR2), then to 4 of 30 plus 1 handover
  card (JI6). This equals the tracker's own count (30 / 26 / 4), and the 1 handover card is paired. The live join
  opens each linked skills form once per load (BLOCKED).

#### ID-PR5: Portal sign-offs left "Standard used" blank
Severity: Low (the refuter of check 9) · Workflow: skill sign-off · **Status: Fixed and verified in staging**
- **Was wrong:** portal rows on `21 SKILL SIGN-OFF LOG` left STANDARD blank; the tracker stamps its configured
  standard.
- **Fix:** `9f52bdb`: the portal stamps the standard of the newest tracker row on `21` that has one, or blank if
  there is none.
- **Test:** `test/portal-signoff-standard.test.js`: 5 of 9 checks fail per build on `af011d0`.
- **Review:** verified. On both exports the stamp equals the tracker's configured standard (30 tracker rows, one
  value). The one earlier portal row keeps its blank.

#### ID-L3 / ID-JI2: Rows from another listed book
Severity: Low (first identity review L3, pre-existing); review S2 medium, rated low · Workflow: record, merge plan · **Status: Fixed and verified in staging**
- **Was wrong:**
  - Another book's first row of a combined response hid the rest (L3).
  - After L3, a second tracker's write of the same response (different EVENT IDs) was shown twice, flagged and
    raised on Settle (S2).
- **Fix:** `ac03fc4` (L3): another book's `19` rows are merged by response id and skill. `c4608f1` (JI2): EVENT ID is
  dropped from the key, and the merge plan uses the same key.
- **Test:** L3: 4 checks fail per build on `7910598`. JI2: 5 fail on `ca99a41`.
- **Review:** verified with the twin export listed. At the head: the record shows 228 rows, 75 of them from the
  twin, 0 flagged and 10 Settle items. At the base: 256, 103, 38 flagged and 12 items. The merge plan lists 278 twin
  rows: 171 already present, 0 to add and 107 blocked.
- **Follow-up:** ID-JI8 (round 4).
- **Left open:** 75 twin rows with no response id are not de-duplicated (pre-existing). Two listed books with the
  same name could collide.

#### ID-JI7: Two writes just over a second apart were taken as one
Severity: Low (joint identity review JI1-TIME) · Workflow: Settle · **Status: Fixed and verified in staging; delta review running**
- **Was wrong:** "This one stands" finds the marked write by gaps of more than one second across the whole response,
  while the item counts each skill's writes separately. Two writes 1.010 s apart, each spread over 20 ms, chain into
  one group, and the press records a row of the other write. On production, batches span at most 21 ms.
- **Fix:** `e1c9316`: when a skill's rows in the marked group count as more than one write, the press is refused with
  the JI1 text and nothing is written. "Both stand" and "Not a conflict" are unchanged.
- **Test:** `test/portal-joint-ident.test.js` section JI7: 7 checks fail per build on `a666688`.
- **Review:** the delta review of round 4 (`wf_3471f311-1a5`) is running.

#### ID-JI8: The merge plan offered to add a twin row with a blank SKILL ID
Severity: Low (joint identity review JI2-SKILLID; a regression from JI2, in the plan only) · Workflow: merge plan, record · **Status: Fixed and verified in staging; delta review running**
- **Was wrong:** when one book's row has a SKILL ID and the other book's row of the same response and skill has none,
  the record showed the evidence twice. The merge plan listed the row as one it would add. Running the plan needs the
  owner's two-step confirmation. Production has 0 rows of this shape.
- **Fix:** `763ad91`: another book's row is already here when its SKILL ID matches. When either side's SKILL ID is
  blank, it is already here when the skill name matches. Two different SKILL IDs stay two items. The record and the
  merge plan use the same index.
- **Test:** section JI8: 3 checks fail per build on `e1c9316`.
- **Review:** the delta review of round 4 is running. On both exports with the twin listed, the results are
  unchanged:
  - the record: 228 rows, 75 from the twin, 0 flagged and 10 Settle items;
  - the merge plan: 278 rows, 171 present, 0 to add and 107 blocked.

#### ID-JI9: The Settle page stayed on the old pair after a "changed" refusal
Severity: Nit (joint identity review JI3-PAGE-STALE) · Workflow: Settle · **Status: Fixed and verified in staging; delta review running**
- **Was wrong:** after JI3's refusal the page stayed on the old pair, so every press was refused again until the
  Division reopened the item. Two refusal texts also lacked "Nothing was written."
- **Fix:** `dcd13ea`. After that refusal, or the old page's "Reload the page and try again.", the page says the pair
  will be read again and reads it again. The typed reason is kept, and the marked row is cleared. The JI1 refusal
  now ends with "Nothing was written."
- **Test:** section JI9, on the real page: 9 checks fail per build on `763ad91` (5 of them the JI1 text). The
  walkthrough after JI9: 1,135 checks, 0 failed, 0 console errors.
- **Review:** the delta review of round 4 is running.

#### ID-JI10: An old listed copy makes archived trainees read as current
Severity: Not rated (found in round 4; the production value of the property is BLOCKED) · Workflow: trainee lists, sign-off, coaching · **Status: Fix in progress (round 4)**
- **Was wrong:** if the portal property `PORTAL_OTHER_SPREADSHEET_IDS` lists the old copy of the tracker (`1q7On…`,
  the twin), the portal also reads that copy's trainee list.
  - That copy has had no form data since 2026-08-13 and still runs its own jobs (P3B-6).
  - On the 2026-12-02 exports this adds 3 current-trainee names, so 7 are listed instead of 4.
  - Those 3 are "Cleared to Independent Practice" on the old copy and archived (`17 TRAINEE ARCHIVE`) on the live
    tracker, yet they read as current from the old copy.
  - The P67 paths accept a sign-off, a coaching note and an acknowledgement for them.
  - Whether production lists the old copy is BLOCKED.
- **Fix:** in progress in round 4. The diagnosis of why a Cleared row reads as current is under way.
- **Owner:** RELEASE.md portal step 2 stops the deploy until the owner has seen the property's value (P68).

#### Left open after Phase 3b
Severity: low, nit or info, as the reviews rated them · **Status: Residual, Policy question or Production action required as marked; not fixed**
- **Policy questions, new or changed in this phase:**
  - P22 and P41 (reworded) and P56 to P68 (section 4.2).
  - Also still open: P3 (no in-portal Medical Director decision; check 8.e), P25 (the WORK QUEUE runners, P3-D12,
    not fixed), P38 (supervisor shifts), P53 (the Division's sync leaves 44 production rows it cannot support) and
    P58 (the unnamed visitor's empty error code, P3-D17, not fixed).
- **Production actions, new or changed in this phase:** actions 1, 7, 9, 13, 18 and 21, and new actions 24 to 27.
  Check 11 remains open through actions 15 and 20.
- **Existing behaviour the reviews recorded and did not change:**
  - Tracker, round 2 review:
    - When Google names nobody, the RECORD tick's placeholder "(enter your name)" can be kept on the attested tier
      (DEC-4).
    - "Accept one flag" writes a blank ACCEPTED BY on the effective tier and still counts as ownership (DEC-5).
    - A quarantined response tab sends no notice; only the health check and the ingestion reports list it (DEC-6).
  - Tracker, round 3 review:
    - A reason or rationale made only of U+200B counts as typed, because `trim()` keeps it (DEC-6). Hardening
      residual.
    - A change of the Medical Director on record re-judges old two-key closures (DEC-3, not confirmed).
    - A one-key level's hand closure typed "Training + Medical Director" is flagged (DEC-8, not confirmed).
    - The step-3 health check prints "run: goLive()" under its TEST MODE BLOCKER, and the heartbeat mail says to run
      `installTriggers()` (OPS-2). RELEASE.md step 3 warns against both.
  - Identity reviews:
    - A Settle row with a blank timestamp and one with a blank SOURCE FORM differ in membership, though the totals are
      equal (PR2-MEMBERSHIP, info).
    - `addTraineeV1` and `assignFtoV1` give a misleading reason when the header is only partly a name header (JI5,
      not confirmed; production uses "Trainee").
    - Two other refusals of the assign path leave the assign property set.
  - Portal review: an override acceptance's wording could be clearer (U1B-OVERRIDE-ACCEPT-CONTRADICTION; optional,
    not changed).
  - Joint portal review, two findings the skeptic did not confirm as defects of that round (pre-existing):
    - A look-alike marker on the override path. Since PJ6, a marker typed with a look-alike letter or a blank
      letter is recognised on a plain approval. The override path still counts those characters as the person's
      own words. So an override reason made of nothing but such a marker passes the 8-letter minimum, and it is
      stored on `21` as an override with no reason. The plain marker typed alone is refused. This is the same on
      `e3b1ecf`.
    - A `05` that is readable but misread. If the header labels sit one column to the right of their data, or there
      is no SIGN-OFF or READINESS column, the trainee home and the person sheet show zeros with no note. On
      production the `05` header is aligned, and 196 of 196 rows carry a master name.
  - Verifier v1: the second-book warnings carry raw Google error text and the second book's title, and every
    signed-in role sees them. No personnel data is involved.
- **Tracker residuals listed by the fixer:**
  - Only the Decision Record is read by question title. Another hub form that gains an Email Address column would
    still be read by position. The trainee file shows the new EMAIL ADDRESS column of `16`.
  - Plain maps outside the files fixed in TR-R5, TR-TN5 and TR-TR10 are unchanged: `05_governance`, `20_forms`,
    `30_ingestion`, `50_decisions`, `70_admin_health`, `75_presentation`, `90_recovery` and the rest of
    `35_operations`.
  - The handover card counts SIGN-OFF "SIGNED OFF" as signed and leaves held skills out. Recent activity keeps its
    newest-60 cap.
  - The backfill cleanup's result texts still describe its wider predicate (TR7).
  - TR9 reads the call depth from the call stack; if frames are reported differently, more rows are written, never
    fewer.
  - TR11: on staging, `16` rows backfilled before TR11 may hold an address that was never verified. Production `16`
    has no email column, and no post-3b build ever ran there.
  - TR13 (HOME): a HOME cell changes only when something runs. With every run refused and nobody opening the
    spreadsheet, HOME shows the BLOCKER at the first run after the deadline. The health check, and anyone who opens
    the spreadsheet, see it from 30 hours. The weekly heartbeat mail does not include liveness.
  - TR13 (onOpen): onOpen is public, so a web visitor can arm liveness and refresh HOME. Nothing else changes.
  - TR13 (runs by hand): a run whose Session names the owner is logged as "run by hand", and whether a live trigger
    gets that is not verified.
  - The recovery tools still name `repairAllTriggersNow()` in their own texts (TR15).
  - While a clinical item is open, every Decision Record respondent sees the closed trainee's name (TR18).
  - Round 4 (listed by the fixer):
    - Running `restartLivenessAfterRollbackV20_8` at the wrong time delays a genuine BLOCKER by up to one window.
    - TR21 has two edge cases: a log read split across chunks, and one `systemLog_` write overwriting another.
    - A clinical item whose name TR23 drops cannot be filed from the form.
    - A draft typed into the queue sheet by hand can still race a guided loop (TR24).
  - The Phase 3b scripts for the trainee views read the old layout and need the new one before a re-run.
- **Portal and identity residuals:**
  - The waiting list is sorted by date text. Row numbers on a response tab skip blank rows.
  - A response tab of the evaluation, reflection or urgent concern forms would be listed if those forms ever
    collected email addresses, and a handover form with email collection off is not listed.
  - An unpaired handover response is reported as "not found", not as waiting.
  - PT-PJ1 left a redundant caution loop in the Medical Director's payload, to be removed at integration.
- **Both projects:** see the residuals under P41 (name normalisation keeps U+2060 and U+00AD; the STATUS write guard
  set is unchanged; "N" followed by U+0301 reads active). A write id reused with different content is still
  "Already saved" (P35).
- **History:** 8 of the 165 commit messages already pushed (`a0d3996..54f36cc`) use a gendered pronoun, for the
  Medical Director or for synthetic people. Published history is not rewritten. The lead plans to reword the unpushed messages at integration and to record the old and
  new hashes in EVIDENCE.

#### Changed existing test assertions (post-3b)
Each change below was declared by its fixer and checked by the review of that round. None weakens what the test
guards.
- **Tracker:**
  - `tracker-access-log` (`fb36992`): the section "Allowed callers write nothing to 93" and its two assertions (the
    owner in the editor; a menu click) are removed. A stricter A2 section replaces them: exactly one YES row. Rule R2
    asks for every grant to be logged. This was first undeclared, and the round 1 review (ACC-6) had it declared.
  - `tracker-access-roles` (`fb36992`): goLive by the Medical Director now writes 2 rows, not 1. The editor-only
    guard logs the grant before the role gate refuses.
  - The round 1 review also listed `identity-tiers` (the signature pattern includes the context) and
    `tracker-build-check` (the anchor moved).
  - `tracker-clock-refusal` (`8eeb6e0`), rewritten as 57 checks: the C3 ERROR and BLOCKER sections are removed.
    TR1 reverses C3, because any web visitor can cause a refusal.
  - `tracker-post3b` T-N3 (`2bf179f`): the title, the WARN kind, rows 6 and 7 (now closed), the counts (2 and 3 to 4
    and 1) and the predicate change. TR6 narrowed what close leaves open.
  - `tracker-post3b` T-N2 (`5a27890`): the harness makes a live submit, and a backfilled EMAIL ADDRESS is ''. This
    follows TR11.
  - `tracker-clock-refusal` (`003cb74`): the fixtures are stamped with the build, and the health check writes only
    the start row (TR13).
  - `tracker-web-surface` (`003cb74`): recorders for the arm and HOME steps, because the stub book has no sheets
    (TR13).
  - `tracker-clock-refusal` (`30bf148`): the completion detail carries the build stamp, in 6 checks (TR14).
  - `tracker-post3b-tr` TR8 (`b1d51bc`): a two-key closure with no `16` rows is now FLAGGED, not backed (TR19).
- **Portal:**
  - `portal-clean-review-fixes` (`3b8c8b1`): the check "gate ready on a READY skill with a bracketed marker typed"
    asserted the defect (the reason stored as typed). It now asserts the I6 refusal and that nothing is written.
  - `portal-gate-intent-strict` (`28729f9`): the checks that the page refuses a marked reason itself are replaced by
    checks of the corrected behaviour (I6R1-a).
  - The walkthrough's sideways check (`15ce8f6`, then `65fc85a`) measures more than before, which makes it
    stricter.
  - The joint portal branch weakened or deleted no assertion; it adds sections only.
- **Identity:**
  - `portal-unprocessed`, line 310 (PR2): the summary wording "3 with nothing matching them" contradicted a row tagged
    day hint. The words it matches changed, and the count it guards (3) is kept.
  - `portal-merge` (PR1): its production book gains an empty `22` tab, because `22` is now a core tab.
  - `portal-release-keys` (I1): the release refusal is checked by prefix, because vectors V53 and F1 need the
    two-authorisation detail after the K1 text.
  - `portal-settle-combined` (N1): two assertions expected one Settle item per skill. They now expect one grouped
    item (6 rows), and 1 left after settling.
  - `portal-locks-post3b` (N3): setup only. Each new form state is met eleven minutes later, because failures are now
    remembered for ten minutes.
  - `portal-review-ident` (JI3): setup only. The helper sends the keys the list shows.
  - `portal-decision-email` (JI6): the I8 control "an Email Address tab with no Filed by" used exactly the handover
    card's header and asserted it was waiting. It now asserts a handover card, not waiting. The control is kept with
    a tab that asks no handover question, which still waits.
  - `test/fixtures/response-tab-classes.json` (JI6): 2 vectors added.
- **Round 4:**
  - `portal-joint-ident` (JI9, `dcd13ea`): the JI1 section's expected refusal text now ends with "Nothing was
    written." This is the wording change JI9 asks for, and nothing else in that section changed.
  - Tracker TR21 to TR26 (`7c2833f` to `b5b4f20`): no existing assertion changed. TR22 adds an optional argument to
    a test helper, with its default unchanged. TR26 keeps the matrix preview's last line, "NOTHING WAS CHANGED.",
    because `tracker-ops-matrix` asserts it; the header names the exception instead.
  - Changes in the portal's round 4 commits (PJ12 to PJ17) and in JI10 will be listed when they land.


### 3.8 Post-3b rounds 4 to 6: fixes and their delta reviews

**What this section covers.** Section 3.7 listed TR-TR21 to TR-TR26, PT-PJ12 to PT-PJ17 and ID-JI7 to ID-JI10 with
the status they had when round 4 started. This section gives the current entry for each of them, and adds every
later item: tracker TR-TR27 to TR-TR49, portal PT-PJ11 and PT-PJ18 to PT-PJ36, and identity ID-JI11 to ID-JI29.
Items from TR-TR41, PT-PJ28 and ID-JI22 on have one line each, in the table "Later items" below.
**Where an item is in both sections, the status line here replaces the one in 3.7.**

All work was done on synthetic staging data, stubs and read-only production exports. Nothing was deployed, and no
production write was made. Production counts are counts only.

**Status words used here.**
- **Fixed, reviewed (wf_…):** a delta review checked the fix, and no follow-up on it is open.
- **Fixed, review pending:** the fix is merged, but a review is still running, or a review found a follow-up that is
  not yet reviewed.
- **In progress:** the item is merged and its review has not reported, or the item is not yet merged.
- **Residual:** a known limit, recorded and left as it is (see the residual tables at the end).

**Where each round landed** (first-parent order on `integrate/p3b-final`).

| Merge | Items | Suite on the merge (files, passed, failed) |
| --- | --- | --- |
| `8554441` | JI7-JI9 | 95, 9,753, 0 |
| `415fa85` | TR21-TR26 | 95, 9,805, 0 |
| `fd64245` | JI10-JI11 | 95, 9,825, 0 |
| `58dc4b0` | PJ11-PJ17 | 96, 9,873, 0; walkthrough on the branch 1,189 checks, 0 failed, 0 console errors |
| `742b672` | PJ18 | 96, 9,949, 0 |
| `b38eb4d` | TR27-TR33 (tracker build `64a576f4`) | 96, 10,017, 0 |
| `4603aec` | JI12-JI15 | 96, 10,047, 0; walkthrough 1,189 checks, 0 failed, 0 console errors |
| `185f5a4` | JI16-JI19 | 96, 10,069, 0 |
| `04b4315` | PJ19-PJ27 | 96, 10,166, 0; walkthrough 1,219 checks, 0 failed, 0 console errors |
| `a9a0e42` | JI20-JI21 | 96, 10,200, 0 |
| `e2da38e` | TR34-TR39 (tracker build `beb95caf`) | 97, 10,281, 0; walkthrough 1,219 checks, 0 failed, 0 console errors |
| `38ea2ef` | TR40 (tracker build `93ef0ed5`) | 97, 10,289, 0; walkthrough 1,219 checks, 0 failed, 0 console errors |
| `a5bd6f4` | JI22-JI25 | 97, 10,306, 0 |
| `31e4adb` | TR41-TR46 (tracker build `cb155e37`) | 97, 10,336, 0 |
| `c6f2345` | PJ28-PJ31 | 97, 10,370, 0; walkthrough 1,227 checks, 0 failed, 0 console errors |
| `b0c4885` | JI26-JI29 | 97, 10,395, 0 |
| `b37d353` | TR47, TR49 (tracker build `615507e8`) | 97, 10,404, 0 |

Merges after `b37d353`, up to `6ca45b9`: `873c9ac` (PT-PJ32 to PT-PJ36, portal build `b3d4a6f4`; review `wf_a827eb2d-a94` ACCEPT_WITH_FIXES, findings kept as residuals RP-24 to RP-31) and `6ca45b9` (wording only: no gendered pronouns for people in lines added since `a0d3996`, and the staging demo time-zone note; portal build `b7fd621a`, tracker build unchanged). The tracker build `615507e8` is frozen, and the HOME
guard (TR38 and its follow-ups) gets no further round; later corner cases are residuals.

The suite totals count each test file's last summary line. Totals in the fixers' own hand-backs are counted another
way and are not comparable.

---

**Tracker (`fix8/post3b`).**

#### TR-TR21: A false BLOCKER after a rollback and a re-paste of the same build
- **Observed failure:** after a rollback and a re-paste of the same `Code.gs`, or after a later v20.8 build is rolled
  back to this one, HOME and the health check reported jobs as NOT COMPLETING right at the paste, with advice to roll
  back. In the simulation the `monthlySnapshot` BLOCKER lasted up to about 445 hours. Found by the round 3 tracker
  review (RV3BTR3-OPS-1; low per the skeptic).
- **Reproduction:** `test/tracker-clock-refusal.test.js` section TR21 runs each case for 40 simulated days. 15 of 120
  checks fail on `5c37e74`. Simulation C (the same build pasted again) gives 1 BLOCKER without the restart and 0
  with it.
- **Root cause:** liveness reused the build's old start and completion rows. v20.7.1 writes no row that marks it, so
  a return to the same build looked like one long run.
- **Workflow:** scheduled jobs, HOME, health check.
- **Repair:** `7c2833f`. Each return of a build gets its own liveness window. A newer start row of another build is an
  interruption. A re-paste after a rollback to v20.7.1 needs one editor-only step,
  `restartLivenessAfterRollbackV20_8`. It writes one start row and one script property, and changes no trigger.
  RELEASE.md says when to run it.
- **Verification:** the TR21 checks pass. The delta review `wf_3f53efbb-acf` (liveness lens) accepted it with fixes
  TR28 to TR30. The next review, `wf_5070ba9d-6fd`, led to TR37 to TR39. Review `wf_b2cb1678-b34` led to TR42 and
  TR43, and review `wf_f53dd73a-837` to TR47 and the corrected residual TR48.
- **Status:** Fixed, reviewed (follow-ups TR28 to TR30, TR37 to TR39, TR42, TR43 and TR47 reviewed, the last in
  `wf_55c0965c-dcd`).

#### TR-TR22: The two-key backing check ignored rule K1
- **Observed failure:** the reconciliation preview reported a hand closure typed "Training + Medical Director" as
  backed, for a name on two active master rows. For that name the release keys count nothing. Found by the round 3
  review (DEC-2, nit). Not a regression.
- **Reproduction:** `test/tracker-post3b-tr.test.js` TR8 section: 2 of 141 checks fail on `7c2833f`.
- **Root cause:** the backing check did not apply rule K1.
- **Workflow:** reconciliation preview.
- **Repair:** `6a9d100`: when rule K1 makes the name ambiguous, the closure is not backed. Follow-up TR31 (`6a12060`)
  narrowed this: rule K1 applies only while two or more rows are active. With no row active, the check uses `16`
  alone, so a genuine release of a re-enrolled trainee is backed again.
- **Verification:** review `wf_3f53efbb-acf` found the re-enrolled case (DEC-2, low; nit per the skeptic). TR31
  failed 4 of 208 checks before its fix. Review `wf_5070ba9d-6fd` found that TR31 holds.
- **Status:** Fixed, reviewed (`wf_3f53efbb-acf`; follow-up TR31 reviewed in `wf_5070ba9d-6fd`).

#### TR-TR23: The names kept on the Decision Record were compared loosely
- **Observed failure:** TR18 kept closed names with an open clinical item on the Training Decision Record, compared
  by raw text. A case variant of an active trainee, an EXAMPLE or test name, or a name on no master or archive row
  could become a choice. No wrong record results. Found by the round 3 review (DEC-4, nit).
- **Reproduction:** TR18 section: 8 of 151 checks fail on `6a9d100`.
- **Root cause:** the kept names did not get the active list's normalising and exclusions.
- **Workflow:** form choices (Training Decision Record).
- **Repair:** `91ae36c`: `decisionRecordKeptNamesV20_8_` keeps each name once, by normalised name. It drops a name an
  active trainee covers, a name on neither `01 TRAINEE MASTER` nor `17 TRAINEE ARCHIVE` (a VOID archive row does not
  count), an EXAMPLE name, and a test name outside TEST mode. The coordinator chose these exclusions. The portal now
  follows the same rule (PT-PJ18).
- **Verification:** review `wf_3f53efbb-acf`: holds. Production: 4 names on the list before and after; `12` has 0
  clinical items; `17` has 6 rows, 0 VOID.
- **Status:** Fixed, reviewed (`wf_3f53efbb-acf`).

#### TR-TR24: A queue loop could overwrite another decider's queue row
- **Observed failure:** both guided queue loops wrote the decision to the `20 SKILL VALIDATION QUEUE` row before the
  single writer checked it. If another decider recorded the request meanwhile, the loop overwrote that row's
  DECISION, DECIDED BY, date and reason. `21 SKILL SIGN-OFF LOG` was not changed. Pre-existing on the deployed line
  (round 3 review DEC-5, low).
- **Reproduction:** TR24 section: 8 of 164 checks fail on `91ae36c`.
- **Root cause:** the loop wrote without reading the row again under the lock.
- **Workflow:** skill sign-off queue ("Work my queue", Approve on tab 23).
- **Repair:** `0604aac`: under the script lock the loop reads the row again, and writes only if it is OPEN with a
  blank DECISION. Otherwise it skips the item with "SKIPPED: decided by someone else while you were answering.
  Nothing was written for this row." A new summary line counts "Not recorded : N".
- **Regression found by review:** the delta review `wf_3f53efbb-acf` (decisions lens) returned REJECT on
  RV3BTR4-DEC-1 (high). The locked re-read in TR24 used the row number found before the lock. If tab 20 was
  re-sorted while the session waited, the decision could land on a different open request. The round 3 build
  (`5c37e74`) recorded the right request. This regression was never released. TR27 fixed it.
- **Verification:** see TR-TR27.
- **Status:** Fixed, reviewed (the regression is fixed in TR27; its follow-ups are reviewed, the last, TR49, in
  `wf_55c0965c-dcd`).

#### TR-TR25: A self-contradictory warning when the trigger list could not be read
- **Observed failure:** when the first read of the trigger list failed and the second succeeded, the warning read "its
  triggerUid is the trigger of onHubFormSubmit, not of onHubFormSubmit". The address was still not used (fail
  closed). Round 3 review DEC-7 (nit).
- **Reproduction:** `tracker-post3b-tr` after the TR20 cases: 2 of 166 checks fail on `0604aac`.
- **Root cause:** two separate reads gave the verdict and the reason.
- **Workflow:** decision intake, scheduled jobs.
- **Repair:** `1c45c0e`: one read gives both (`triggerEventVerdictV20_8_`), for the form gate and the clock gate.
- **Verification:** review `wf_3f53efbb-acf`: holds.
- **Status:** Fixed, reviewed (`wf_3f53efbb-acf`).

#### TR-TR26: The start row and the "read only" texts
- **Observed failure:** the health check and the matrix preview called themselves read only, but the first run of a
  build writes one start row and one script property. Two overlapping first runs can write two start rows. Round 3
  review RV3BTR3-OPS-3 and RV3BTR3-OPS-4 (nits).
- **Reproduction:** `tracker-clock-refusal` TR26: 2 of 122 checks fail on `1c45c0e`.
- **Root cause:** wording.
- **Workflow:** release texts, health check.
- **Repair:** `b5b4f20`, wording only. The health check header ends "— read only, except one liveness start row and
  one script property (SCEMS_LIVENESS_STARTED_BUILD) per build". RELEASE.md says the same.
- **Verification:** review `wf_3f53efbb-acf`: holds. Build `4de2e08e`; tracker suite 79 of 79 files.
- **Status:** Fixed, reviewed (`wf_3f53efbb-acf`).

#### TR-TR27: A queue decision could land on another request (the TR24 regression)
- **Observed failure:** RV3BTR4-DEC-1 (high, new in TR24). A re-sort of tab 20 between the guided loop's read and its
  locked write moved the decision onto another open request.
- **Reproduction:** `tracker-post3b-tr` TR27 section: 28 of 203 checks fail on `b5b4f20`.
- **Root cause:** a row number read before the lock was trusted after it.
- **Workflow:** skill sign-off queue.
- **Repair:** `1e594e9`. The loop finds the request again by REQUEST ID under both locks. The single writer checks
  the request it is handed (the "expect" record) and refuses with "this request moved or changed while you were
  answering" when it no longer matches. No lock is nested: `withScriptLockV20_1_` throws on nesting. This was the
  coordinator's second option.
- **Verification:** review `wf_5070ba9d-6fd`: the fix holds against every lock-holding writer. It also found
  DEC-1 (unlocked menu rebuilds can re-sort tab 20; medium, a pre-existing nit per the skeptic), DEC-3 and DEC-4
  (nits). These led to TR34 and TR36. TR40 later closed a related gap in `recordPending`.
- **Status:** Fixed, reviewed (`wf_5070ba9d-6fd`; follow-ups TR34 to TR36, TR40, TR41, TR44 to TR46 and TR49
  reviewed, the last in `wf_55c0965c-dcd`). The portal side of the same race is PT-PJ31, whose follow-ups PJ32 to PJ35 are merged and reviewed (`wf_a827eb2d-a94`).

#### TR-TR28: Another build's start row restarted this build's window
- **Observed failure:** a start row of another build interrupted this build's liveness window even when that build
  never ran a job. Review `wf_3f53efbb-acf` LIVE-1 (medium; low per the skeptic).
- **Reproduction:** `tracker-clock-refusal` section TR28: 5 of 128 checks fail on `1e594e9`.
- **Root cause:** any start row counted as an interruption.
- **Workflow:** scheduled jobs, HOME.
- **Repair:** `7775feb`: another build's start row interrupts only if that build finished a job by its own trigger.
- **Verification:** review `wf_5070ba9d-6fd` found LIVE-1 (low): a later build that only ran by hand did not count.
  That led to TR37.
- **Status:** Fixed, reviewed (`wf_5070ba9d-6fd`; follow-up TR37 reviewed in `wf_b2cb1678-b34`).

#### TR-TR29: After an interruption, another build's row could open the window
- **Observed failure:** a job of this build still running when a later build was pasted could leave a completion
  row below the later build's start row. After a rollback, that stale row counted as "armed", so this build wrote no
  new start row and could show a false BLOCKER. Review `wf_3f53efbb-acf` LIVE-2 (low).
- **Reproduction:** `tracker-clock-refusal` section TR29: 5 of 134 checks fail on `7775feb`.
- **Root cause:** a completion row, not only a start row, could open a window.
- **Workflow:** scheduled jobs, HOME.
- **Repair:** `45fc6d0`: only this build's start row opens a window.
- **Verification:** review `wf_5070ba9d-6fd`: holds.
- **Status:** Fixed, reviewed (`wf_5070ba9d-6fd`).

#### TR-TR30: The restart left the HOME status line stale
- **Observed failure:** after `restartLivenessAfterRollbackV20_8`, the health check was right at once, but the HOME
  status line kept the false BLOCKER until the next HOME refresh. Review `wf_3f53efbb-acf` LIVE-4 (nit).
- **Reproduction:** `tracker-clock-refusal` section TR30: 2 of 138 checks fail on `45fc6d0`.
- **Root cause:** the restart did not rewrite HOME.
- **Workflow:** HOME, rollback.
- **Repair:** `3096cbd`: the restart rewrites the HOME status line (H3:J3 only).
- **Verification:** review `wf_5070ba9d-6fd`: only H3 changes. It also found LIVE-3 (nit, pre-existing since TR21):
  the restart did not check that its log row was written. That led to TR39.
- **Status:** Fixed, reviewed (`wf_5070ba9d-6fd`; follow-up TR39 reviewed in `wf_b2cb1678-b34`).

#### TR-TR31: Rule K1 in the backing check, only while two rows are active
- See TR-TR22. Commit `6a12060`. Fail-first: 4 of 208 checks on `3096cbd`.
- **Status:** Fixed, reviewed (`wf_5070ba9d-6fd`).

#### TR-TR32: Unrecorded items could be cut from the session summary
- **Observed failure:** the guided-session summary was cut at 900 characters (800 in the trainee view). In a session
  of about 10 or more items, the "not recorded" reason and any "SKIPPED" line were cut away. Review `wf_3f53efbb-acf`
  DEC-3 (nit).
- **Reproduction:** `tracker-post3b-tr` section TR32: all 8 of 216 checks fail on `6a12060`.
- **Root cause:** the summary was truncated without priority.
- **Workflow:** skill sign-off queue.
- **Repair:** `cd2ea0d`: not-recorded, skipped and failed lines come first and are never cut. A new line counts
  "Failed : N".
- **Verification:** review `wf_5070ba9d-6fd`: holds.
- **Status:** Fixed, reviewed (`wf_5070ba9d-6fd`).

#### TR-TR33: A lost page-problem row was not retried
- **Observed failure:** when the tracker's page could not load and the `18 SYSTEM LOG` write failed, the 10-minute
  quiet period still started, so the problem was not logged again. Phase 3b observation P3B-7.
- **Reproduction:** `test/tracker-access-doget.test.js`: both new checks (of 23) fail on `cd2ea0d`.
- **Root cause:** `systemLog_` did not report whether a row was written.
- **Workflow:** tracker web page, system log.
- **Repair:** `51821ba`: `systemLog_` returns true or false. The quiet-period key is set only after a written row.
  Build `64a576f4`; tracker suite 79 of 79 files, 7,773 passed.
- **Verification:** review `wf_5070ba9d-6fd`: right on every path.
- **Status:** Fixed, reviewed (`wf_5070ba9d-6fd`).

#### TR-TR34: Menu rebuilds could re-sort tab 20 during a decision
- **Observed failure:** review `wf_5070ba9d-6fd` DEC-1 (medium; a pre-existing nit per the skeptic). Menu actions such
  as the matrix rebuild ran without the script lock. They could re-sort tab 20 between a decision's read and its
  write. A draft could land on another row, or another decider's draft could be recorded.
- **Reproduction:** `tracker-post3b-tr`: 10 of 228 checks fail on `51821ba`. The new
  `test/tracker-queue-lock.test.js`: 15 of 38 checks fail on `51821ba`.
- **Root cause:** not every tracker entry that sorts or rewrites tab 20 held the lock.
- **Workflow:** skill sign-off queue, matrix rebuild.
- **Repair:** `51b2045`. Every tracker entry that sorts or rewrites tab 20 rows holds the script lock, never nested.
  The single writer reads the row once more before writing. It also checks that DECIDED BY and RATIONALE are still the
  session's draft. The portal's own write to tab 20 is outside this lock (see PT-PJ31 and owner question P71).
- **Verification:** tracker suite on `4686689`: 80 of 80 files, 7,854 passed, 0 failed. Production tab 20: 95 rows
  with a trainee (71 RECORDED, 24 CANCELLED, 0 OPEN), 0 blank and 0 duplicate REQUEST IDs. No production row is
  exposed today. Review `wf_b2cb1678-b34` (locks lens) accepted it with fixes. A busy lock while tagging one row of
  the stranded migration stopped the whole run (low), which led to TR41. The portal's own sign-off write could still
  land on a re-sorted row (pre-existing, also in the deployed portal-2.11.0), which led to PT-PJ31 and the TR45
  wording. TR46 moved alerts out of the lock as hardening.
- **Status:** Fixed, reviewed (`wf_b2cb1678-b34`; follow-ups TR41, TR45 and TR46 reviewed in `wf_f53dd73a-837`, and
  TR49 in `wf_55c0965c-dcd`). The portal side is PT-PJ31, whose follow-ups PJ32 to PJ35 are merged and reviewed (`wf_a827eb2d-a94`).

#### TR-TR35: A RECORD tick recorded whatever was on the ticked row number
- **Observed failure:** review `wf_5070ba9d-6fd` DEC-2 (low, pre-existing). The RECORD checkbox recorded the row by
  number. If the tab moved before the lock, another request could be recorded.
- **Reproduction:** `tracker-post3b-tr`: 7 of 237 checks fail on `51b2045`.
- **Root cause:** the tick was resolved by row number only.
- **Workflow:** skill sign-off queue (RECORD checkbox).
- **Repair:** `48f4d37`. The tick reads the ticked request at once and the writer finds it again by REQUEST ID. With a
  blank REQUEST ID, the row number is used only while the trainee, SKILL ID and SKILL still match. Otherwise nothing is
  recorded and the refusal is logged. The production layout was left as it is, as directed.
- **Verification:** as TR-TR34. Review `wf_b2cb1678-b34`: holds. The TR40 review found that the tick, like
  `recordPending`, did not check DECISION DATE and EXPIRATION (nit per the skeptic); TR44 fixed both.
- **Status:** Fixed, reviewed (`wf_b2cb1678-b34`; follow-up TR44 reviewed in `wf_f53dd73a-837`).

#### TR-TR36: Refusal wording, and a duplicate REQUEST ID
- **Observed failure:** review `wf_5070ba9d-6fd` DEC-3 and DEC-4 (nits). The "moved" refusal ended with two periods.
  A REQUEST ID on two rows was reported as "moved".
- **Reproduction:** `tracker-post3b-tr`: 5 of 241 checks fail on `48f4d37`.
- **Root cause:** wording; no separate test for a duplicate ID.
- **Workflow:** skill sign-off queue.
- **Repair:** `a67d797`. One period. A duplicate is named: "REQUEST ID <id> is on two rows of 20 SKILL VALIDATION
  QUEUE (rows a, b); nothing recorded. Fix the duplicate there first."
- **Verification:** as TR-TR34. Review `wf_b2cb1678-b34`: the texts match the declared ones.
- **Status:** Fixed, reviewed (`wf_b2cb1678-b34`).

#### TR-TR37: A later build run only by hand did not count as an interruption
- **Observed failure:** review `wf_5070ba9d-6fd` LIVE-1 (low). After a rollback from a later build that only ran by
  hand, this build's window was not restarted, so a false BLOCKER could follow.
- **Reproduction:** `tracker-clock-refusal`: 5 of 148 checks fail on `a67d797`.
- **Root cause:** only by-trigger runs marked another build as having run.
- **Workflow:** scheduled jobs, rollback.
- **Repair:** `b5e7b40`: a later build's run-by-hand row also makes its start row an interruption. Such a row never
  counts for this build's own liveness. RELEASE.md says what a rollback from an all-refused build shows.
- **Verification:** as TR-TR34. Review `wf_b2cb1678-b34`: holds. The same review found that the TR38 guard did not
  count another build's run by hand; that was fixed in TR42.
- **Status:** Fixed, reviewed (`wf_b2cb1678-b34`).

#### TR-TR38: A web app left on another version could rewrite HOME
- **Observed failure:** review `wf_5070ba9d-6fd` LIVE-2 (low; nit per the skeptic). A call to `onOpen` from a web
  visitor, or a refused call through a web app pinned to another v20.8 version, could rewrite the HOME status line.
- **Reproduction:** `tracker-clock-refusal`: 4 of 151 checks fail on `b5e7b40`; `tracker-web-surface` throws there.
- **Root cause:** `onOpen` did not check for the spreadsheet UI.
- **Workflow:** HOME, tracker web app.
- **Repair:** `5f6ccc5`: `onOpen` arms liveness and refreshes HOME only with the spreadsheet UI. A refused call does
  not rewrite HOME once the triggers run another build.
- **Verification:** as TR-TR34. Live `getUi` behaviour is BLOCKED. Review `wf_b2cb1678-b34` (liveness lens): the
  guard ignored another build's run by hand (low) and a run that straddled the paste (nit). These led to TR42 and
  TR43. Review `wf_f53dd73a-837` found that TR43 left the guard false after a RELEASE step 6 rollback with the web
  app left on the refused build (low), which led to TR47, and corrected one residual (TR48). Review `wf_55c0965c-dcd`
  found no regression on the RELEASE path; its finding on the guard is residual RT-27.
- **Status:** Fixed, reviewed (`wf_b2cb1678-b34`; follow-ups TR42 and TR43 reviewed in `wf_f53dd73a-837`, and TR47 in
  `wf_55c0965c-dcd`; residuals RT-25 to RT-27).

#### TR-TR39: The restart and the refusal quiet period ignored a failed log write
- **Observed failure:** review `wf_5070ba9d-6fd` LIVE-3 and LIVE-4 (nits, pre-existing). The restart said it had
  restarted even when its `18` row was not written. The clock-refusal quiet period started after a failed write.
- **Reproduction:** `tracker-clock-refusal`: 3 of 155 checks fail on `5f6ccc5`.
- **Root cause:** the result of `systemLog_` was ignored in two places.
- **Workflow:** rollback, system log.
- **Repair:** `4686689`. The restart checks the write. If it failed: "LIVENESS NOT RESTARTED : the row could not be
  written to 18 SYSTEM LOG. Nothing was changed." The quiet-period key is set only after a written row. Build
  `beb95caf`.
- **Verification:** tracker suite 80 of 80 files, 7,854 passed; walkthrough on the branch 784 checks, 0 failed, 0
  console errors. Integration `e2da38e`: 97 files, 10,281 passed, 0 failed; walkthrough 1,219 checks, 0 failed, 0
  console errors. Review `wf_b2cb1678-b34`: holds.
- **Status:** Fixed, reviewed (`wf_b2cb1678-b34`).

#### TR-TR40: "Record pending decisions" handed the writer row numbers from one read
- **Observed failure:** found by the tracker fixer as a round 6 residual. `recordPending` read the queue once and
  passed row numbers. After another decider recorded the drafts left, a record could re-sort the tab. A draft
  written later by another decider could then be recorded under the account running the job.
- **Reproduction:** `tracker-post3b-tr` TR40 section: 5 of 249 checks fail on `4686689`.
- **Root cause:** the rows were passed by number, without what the read saw.
- **Workflow:** skill sign-off queue ("Record pending decisions").
- **Repair:** `11ea192`, merged as `38ea2ef`, build `93ef0ed5`. Each pending row is passed with what the read saw. The
  writer finds it again by REQUEST ID, or by the TR35 rule when the ID is blank. A row that moved or changed is not
  recorded, and the line ends "Run this again." The identity rule is unchanged: the job records under the account
  running it.
- **Verification:** touched tracker tests pass (249, 38 and 155 checks). Integration `38ea2ef`: 97 files, 10,289
  passed, 0 failed; walkthrough 1,219 checks, 0 failed, 0 console errors. Review `wf_15bdd56b-b0a`: accepted. The
  original defect is gone, and a REQUEST ID on two rows is now refused. Its two nits led to TR44 (the dates) and TR45
  (a code comment). Its third point, that the runner records another decider's typed draft under the runner's own
  account, is policy question P69.
- **Status:** Fixed, reviewed (`wf_15bdd56b-b0a`; follow-ups TR44 and TR45 reviewed in `wf_f53dd73a-837`; policy
  question P69).

---

**Portal (`fix8/post3b-joint-portal`).**

#### PT-PJ11: The walkthrough could read the page before the server answered
- **Observed failure:** under load the staging walkthrough read the screen before the call's answer arrived. Two
  tablet stale-tab checks failed at random. Reported by the portal fixer with PJ10.
- **Reproduction:** with a 600 ms delay, the tablet's stale-screen step fails 3 checks, and the walkthrough failed
  55 of its first 347 desktop checks. Under load, 3 of 5 runs failed before the fix.
- **Root cause:** the walkthrough's `idle()` did not wait for the server's answer.
- **Workflow:** staging test harness (no production code).
- **Repair:** `2a4c59d`. The staging shim marks calls sent and answered on the page (`data-stg-sent`,
  `data-stg-answered`). `idle()` and `settle()` wait until both agree. The portal never reads these marks. No check
  was changed.
- **Verification:** `test/staging-rpc-marker.test.js`: 10 of 14 checks failed on `cf4f638`, 14 of 14 pass after.
  Under load the pair failed in 3 of 5 runs before, and 5 of 5 runs pass after. Review `wf_15b93ea2-7f1`
  found the marker test checked text only (nit), which led to PT-PJ23.
- **Status:** Fixed, reviewed (`wf_15b93ea2-7f1`; follow-ups PJ23 and PJ30 reviewed, the last in `wf_6e285be8-002`).

#### PT-PJ12: The portal's form-choice sync dropped a kept Decision Record name
- **Observed failure:** in LIVE mode the portal rewrote the Decision Record's Trainee list to active trainees only. A
  closed trainee with an open clinical-disagreement item dropped off again. Round 3 tracker review DEC-1 (low;
  pre-existing portal behaviour).
- **Reproduction:** 5 of 62 checks fail on `2a4c59d`.
- **Root cause:** the portal sync did not know the tracker's kept-name rule (TR18).
- **Workflow:** form choices (Training Decision Record).
- **Repair:** `c7c6a8d`: the sync keeps those names on the Decision Record only. Later aligned exactly with the
  tracker by PT-PJ18.
- **Verification:** review `wf_15b93ea2-7f1` found the list was still rewritten when the kept names could not be
  worked out (low, pre-existing). That led to PT-PJ20, whose nit led to PT-PJ29.
- **Status:** Fixed, reviewed (`wf_15b93ea2-7f1`; follow-ups PJ20 and PJ29 reviewed, the last in `wf_6e285be8-002`).

#### PT-PJ13: The Decision Record link button jumped the desk to the top
- **Observed failure:** pressing "Get the Decision Record link" repainted the whole Division desk and scrolled to
  the top. Focus fell to the page. Joint portal review (low, new in PJ4).
- **Reproduction:** D9 section: 2 of 114 checks fail per build on `c7c6a8d`. On the tablet the page jumped from about
  y 1900 to 0.
- **Root cause:** the answer repainted the desk.
- **Workflow:** Division desk.
- **Repair:** `530d94f`: the link sits in a slot on its card. The press and the answer update only that slot.
- **Verification:** review `wf_15b93ea2-7f1` found four follow-ups: a slot keyed by trainee (low, a regression), a
  Try-again double press (low), a late answer that still scrolled (low) and an outcome not announced (nit). These led
  to PT-PJ19, PT-PJ21, PT-PJ22 and PT-PJ24. Review `wf_56547ff8-d57` found all four now pass, with one low leftover
  in PT-PJ22.
- **Status:** Fixed, reviewed (`wf_15b93ea2-7f1`; follow-ups PJ19, PJ21, PJ22, PJ24 and PJ28 reviewed, the last in
  `wf_6e285be8-002`).

#### PT-PJ14: The link call's failure answers
- **Observed failure:** when the form could not be opened, the link carried no trainee and the page did not say so.
  When `12 DECISION QUEUE` could not be read, the refusal said there was no open item. Joint portal review (nit).
- **Reproduction:** D9: 5 of 120 checks fail per build on `530d94f`.
- **Root cause:** the call returned no "filled in" flag and treated an unreadable queue as an empty one.
- **Workflow:** Division desk.
- **Repair:** `f225eb7`. The call returns a `prefilled` flag; the page says "The trainee is not filled in; choose them
  on the form." An unreadable queue gives "12 DECISION QUEUE could not be read just now, so no link was made."
- **Verification:** review `wf_15b93ea2-7f1`: holds.
- **Status:** Fixed, reviewed (`wf_15b93ea2-7f1`).

#### PT-PJ15: The "estimated due" wording
- **Observed failure:** the card said a due time was estimated but not why. Joint portal review (nit).
- **Reproduction:** D10: 3 of 121 checks fail per build on `f225eb7`.
- **Root cause:** wording.
- **Workflow:** Medical Director's decision cards.
- **Repair:** `a305b37`: "Column E on this row of 12 DECISION QUEUE holds no date the portal can read (blank or typed
  as text), so the due time is estimated as raised + 72 hours."
- **Verification:** review `wf_15b93ea2-7f1`: holds.
- **Status:** Fixed, reviewed (`wf_15b93ea2-7f1`).

#### PT-PJ16: At 320 px the top bar was taller than the scroll padding
- **Observed failure:** at 320 px, and in PRODUCTION mode, keyboard focus could land under the sticky top bar. Joint
  portal review (nit).
- **Reproduction:** on `93b5702` the step fails 3 of its 5 checks on each device (padding 104 px against a bar of
  114 px in STAGING and 131 px in PRODUCTION).
- **Root cause:** a fixed scroll padding.
- **Workflow:** every portal screen (keyboard use).
- **Repair:** `7bef41c`: the padding is the measured bar height plus 12 px, updated on load, resize and repaint.
- **Verification:** review `wf_15b93ea2-7f1`: holds.
- **Status:** Fixed, reviewed (`wf_15b93ea2-7f1`).

#### PT-PJ17: At 320 px the Division's Menu tab scrolled sideways
- **Observed failure:** the Menu measured 351 px wide on a 320 px screen. Pre-existing (nit).
- **Reproduction:** on `a305b37` the step fails on desktop, tablet and phone; the unit test fails 3 of 106 per build.
- **Root cause:** two long unbroken strings (a code snippet and the Sites Hub address).
- **Workflow:** Division menu.
- **Repair:** `93b5702`: both strings may wrap anywhere.
- **Verification:** review `wf_15b93ea2-7f1`: holds.
- **Status:** Fixed, reviewed (`wf_15b93ea2-7f1`).

#### PT-PJ18: The portal's kept names differed from the tracker's
- **Observed failure:** the portal's kept-name rule (PT-PJ12) differed from the tracker's TR23 rule in 6 ways: VOID
  archive rows, which archive and master rows count, active cover, EXAMPLE and test names, and reading `12` by
  position. Requested by the lead for parity.
- **Reproduction:** 33 of 56 new checks fail on `7bef41c`, among them 6 of the 9 sync comparisons.
- **Root cause:** two separate implementations of one rule.
- **Workflow:** form choices (Training Decision Record).
- **Repair:** `272483e`: the portal follows `decisionRecordKeptNamesV20_8_` step by step. Shared vectors:
  `test/fixtures/decision-record-kept-vectors.json` (10 worlds, 2 modes), run against both projects by
  `test/tracker-decision-record-kept.js`.
- **Verification:** review `wf_0c5fd60e-1b9` (second section): accepted with fixes. F1 (low, new), F2 (medium; low
  and pre-existing per the skeptic) and F3 (low, pre-existing) led to PT-PJ25 to PT-PJ27. Review `wf_56547ff8-d57`
  (sync lens) accepted those three. Production: both lists hold 4 names; 26 queue rows, 0 clinical; 0 VOID of 6
  archive rows; 0 drill rows.
- **Status:** Fixed, reviewed (`wf_0c5fd60e-1b9`; follow-ups reviewed in `wf_56547ff8-d57`).

#### PT-PJ19: Two items for one trainee left a dead button
- **Observed failure:** with two open items for one trainee, the second card's button did nothing. Review
  `wf_15b93ea2-7f1` (low, a regression in PJ13).
- **Reproduction:** D9: 7 of 8 checks fail per build on `924fad4`; the walkthrough fails both press checks on each
  device.
- **Root cause:** the slot was keyed by trainee, so only one slot was found.
- **Workflow:** Division desk.
- **Repair:** `0f69e8f`: every slot of the trainee shows the state; only the pressed card takes focus.
- **Verification:** review `wf_56547ff8-d57` (page lens): passes with three cards for one trainee and with cards of
  two trainees interleaved.
- **Status:** Fixed, reviewed (`wf_56547ff8-d57`).

#### PT-PJ20: The sync rewrote the Decision Record list when the kept names were unknown
- **Observed failure:** review `wf_15b93ea2-7f1` (low, pre-existing). When the kept names could not be worked out,
  the sync rewrote the list without them.
- **Reproduction:** `test/portal-add-trainee.test.js` PJ20 section: 6 of 9 checks fail on `6967984`.
- **Root cause:** a throw was treated as "no names to keep".
- **Workflow:** form choices.
- **Repair:** `924fad4`. On a throw the Decision Record's Trainee list is left as it was; the other lists are
  refreshed; the Division sees one sentence. A missing `12` still means none kept, as in the tracker. On a throw the
  tracker rewrites the list; this difference is deliberate, on the safe side.
- **Verification:** review `wf_56547ff8-d57` (sync lens): does what it claims. One nit: the sentence always names
  `12`, even when only `17` failed. That led to PT-PJ29.
- **Status:** Fixed, reviewed (`wf_56547ff8-d57`; follow-up PJ29 reviewed in `wf_6e285be8-002`).

#### PT-PJ21: A double press on "Try again" opened another record
- **Observed failure:** review `wf_15b93ea2-7f1` (low). The second press landed on another card's control.
- **Reproduction:** D9: 2 of 5 checks fail per build on `0f69e8f`; the walkthrough fails 5 times.
- **Root cause:** the slot shrank while the call ran.
- **Workflow:** Division desk.
- **Repair:** `cc04768`: the slot keeps its height and shows the pressed button, disabled, until the answer.
- **Verification:** review `wf_56547ff8-d57`: passes at 1366, 390 and 320 px.
- **Status:** Fixed, reviewed (`wf_56547ff8-d57`).

#### PT-PJ22: A late answer still scrolled the page
- **Observed failure:** review `wf_15b93ea2-7f1` (low). An answer that arrived after the person scrolled away took
  focus and scrolled back.
- **Reproduction:** D9: 3 of 7 checks fail per build on `cc04768`; the scroll-away check fails on each device.
- **Root cause:** the answer always took focus.
- **Workflow:** Division desk.
- **Repair:** `c5f7a6e`: the answer takes focus only when the slot is still on the screen and nothing was repainted.
- **Verification:** review `wf_56547ff8-d57`: the original finding passes. One low leftover (PJ22-SLIVER, also on
  `185f5a4`): a slot that shows only a sliver, or sits under the sticky bar, still counts as on the screen. The page
  then jumps back about 260 to 440 px. That led to PT-PJ28.
- **Status:** Fixed, reviewed (`wf_56547ff8-d57`; follow-up PJ28 reviewed in `wf_6e285be8-002`).

#### PT-PJ23: The walkthrough's wait conditions were not tested
- **Observed failure:** review `wf_15b93ea2-7f1` (nit). The PJ11 marker test checked text only; two mutants passed.
- **Reproduction:** mutant walk-M1 fails 2 checks and walk-M2 fails 4 with the new test; the old test passed both.
- **Root cause:** test gap.
- **Workflow:** staging test harness.
- **Repair:** `6967984`: the wait conditions are taken from `staging/walkthrough.js` and run against a fake page.
- **Verification:** review `wf_56547ff8-d57`: catches both mutants and 4 more. One nit: it still passes when the wait
  is not awaited. That led to PT-PJ30.
- **Status:** Fixed, reviewed (`wf_56547ff8-d57`; follow-up PJ30 reviewed in `wf_6e285be8-002`).

#### PT-PJ24: The link's outcome was not announced
- **Observed failure:** review `wf_15b93ea2-7f1` (nit, pre-existing). A screen reader user who moved on was not told
  how the call ended.
- **Reproduction:** D9: 3 of 4 checks fail per build on `c5f7a6e`.
- **Root cause:** the live status line said only "Preparing".
- **Workflow:** Division desk (accessibility).
- **Repair:** `66545c8`: the line says "No link yet: …" or "The Training Decision Record link is ready. …".
- **Verification:** review `wf_56547ff8-d57`: passes. Not tested with a real screen reader.
- **Status:** Fixed, reviewed (`wf_56547ff8-d57`).

#### PT-PJ25: The "covered" and "offered" rules split
- **Observed failure:** review `wf_0c5fd60e-1b9` F1 (low, new in PJ18). The sync decided who is "covered" by the
  tracker's rule but offered names from its own active list. When the two disagreed, a closed trainee with an open
  clinical item was on neither list. Production cannot reach this today (its master has no "Set Status" column).
- **Reproduction:** 4 of 7 checks fail on `66545c8`.
- **Root cause:** one rule decided "covered" and another decided "offered".
- **Workflow:** form choices.
- **Repair:** `3ab20ad`: the sync keeps such a trainee whenever it does not offer them itself.
- **Verification:** review `wf_56547ff8-d57` (sync lens): every list equals the tracker's LIVE list, except the
  declared F1 worlds. Production: 0 F1 rows.
- **Status:** Fixed, reviewed (`wf_56547ff8-d57`).

#### PT-PJ26: Drill names could reach the live forms
- **Observed failure:** review `wf_0c5fd60e-1b9` F2 (medium; low and pre-existing on 2.11.0 per the skeptic). An
  active EXAMPLE or ZZ TEST master row was offered on the production forms by the portal's sync.
- **Reproduction:** 6 of 13 checks fail on `3ab20ad`.
- **Root cause:** the portal's active list did not drop drill rows.
- **Workflow:** form choices.
- **Repair:** `b43aec7`: no EXAMPLE or ZZ TEST drill row goes on the production forms. The portal applies the LIVE
  rule, since it cannot read the tracker's delivery mode.
- **Verification:** review `wf_56547ff8-d57`: matches the tracker's LIVE list. Production: 0 drill rows.
- **Status:** Fixed, reviewed (`wf_56547ff8-d57`).

#### PT-PJ27: Active names were trimmed, not cleaned
- **Observed failure:** review `wf_0c5fd60e-1b9` F3 (low, pre-existing). The two syncs offered different spellings of
  one name, so each overwrote the other.
- **Reproduction:** 6 of 14 checks fail on `b43aec7`.
- **Root cause:** the portal trimmed names; the tracker cleans them.
- **Workflow:** form choices.
- **Repair:** `e583998`: the sync offers every name in the tracker's cleaned spelling.
- **Verification:** review `wf_56547ff8-d57`: every offered name leads to the same master row in both projects.
  Production: 0 names change spelling. The review also found that cleaning drops the letter "Â" from a real name
  (nit per the skeptic; the tracker has done this since v20.7.1). The lead recorded it as a residual with an owner
  note (P70).
- **Status:** Fixed, reviewed (`wf_56547ff8-d57`).

---

**Identity (`fix8/post3b-joint-ident`).**

#### ID-JI7: Two writes just over a second apart were taken as one
- **Observed failure:** "This one stands" found the marked write by one-second gaps across the whole response. Two
  writes 1.010 s apart chained into one group, and the press recorded a row of the other write. Joint identity review
  JI1-TIME (low). Production batches span at most 21 ms.
- **Reproduction:** `test/portal-joint-ident.test.js` section JI7: 7 checks fail per build on `a666688`.
- **Root cause:** the group was found across the response, while the item counts each skill separately.
- **Workflow:** Settle.
- **Repair:** `e1c9316`: when a skill's rows in the marked group count as more than one write, the press is refused
  and nothing is written.
- **Verification:** review `wf_3471f311-1a5`: ACCEPT. Fuzzing found 0 wrong rows against 413 on the base.
- **Status:** Fixed, reviewed (`wf_3471f311-1a5`).

#### ID-JI8: The merge plan offered to add a twin row with a blank SKILL ID
- **Observed failure:** a row with a SKILL ID in one book and none in the other was shown twice, and the merge plan
  listed it to add. Joint identity review JI2-SKILLID (low; a regression from JI2, in the plan only).
- **Reproduction:** section JI8: 3 checks fail per build on `e1c9316`.
- **Root cause:** the index keyed only on SKILL ID.
- **Workflow:** merge plan, record.
- **Repair:** `763ad91`: when either SKILL ID is blank, the skill name decides.
- **Verification:** review `wf_3471f311-1a5`: ACCEPT. Its one nit (inner spaces in a SKILL ID) led to ID-JI11, which
  was reviewed in `wf_a6a73b6e-4b4`.
- **Status:** Fixed, reviewed (`wf_3471f311-1a5`; follow-up JI11 reviewed in `wf_a6a73b6e-4b4`).

#### ID-JI9: The Settle page stayed on the old pair after a "changed" refusal
- **Observed failure:** after a refusal the page kept the old pair, so every press was refused again. Joint identity
  review JI3-PAGE-STALE (nit).
- **Reproduction:** section JI9: 9 checks fail per build on `763ad91`.
- **Root cause:** the page did not read the pair again.
- **Workflow:** Settle.
- **Repair:** `dcd13ea`: after that refusal the page reads the pair again and keeps the typed reason.
- **Verification:** review `wf_3471f311-1a5`: ACCEPT.
- **Status:** Fixed, reviewed (`wf_3471f311-1a5`).

#### ID-JI10: An old listed copy made archived trainees read as current
- **Observed failure:** if `PORTAL_OTHER_SPREADSHEET_IDS` lists the old copy of the tracker (`1q7On…`, the twin), the
  portal reads that copy's trainee list too. On the 2026-12-02 exports this adds 3 names (7 instead of 4). They are
  cleared on the old copy and archived on the live tracker, yet read as current.
- **Reproduction:** 7 checks fail on `dcd13ea`. Both production exports with the twin listed give 7 active names.
- **Root cause:** the portal matched the old copy's columns by name only. Its "Set Status" column did not line up, so
  every status read blank, which means active.
- **Workflow:** trainee lists, sign-off, coaching.
- **Repair:** `0a5cfaf`. Another book's master whose status column does not line up is left out, with a warning (fail
  closed). Aliasing the labels was rejected: it would also give 2 twin addresses a sign-in.
- **Verification:** production with the twin listed: 7 to 4 active names; 3 to 0 names found only in the other book.
  Review `wf_a6a73b6e-4b4` found an empty-status-column bypass, two status columns and the warning's missing remedy.
  These led to JI12 to JI14. The latest review (`wf_8784c2c5-923`) found the remedy on this path can point at a stale
  or empty column (nit per the skeptic). That led to JI23. Review `wf_f037c050-f89` led to JI28 and JI29, which review
  `wf_02e8306d-591` accepted (advice-text residuals RI-23 and RI-24).
- **Status:** Fixed, reviewed (follow-ups JI12 to JI14, JI23, JI28 and JI29 reviewed, the last in `wf_02e8306d-591`).
  Whether production lists the old copy is BLOCKED (P68).

#### ID-JI11: SKILL ID inner spaces split one item in two
- **Observed failure:** a twin row with "SK  1" or a no-break space against "SK 1" here was shown twice and listed to
  add. Review `wf_3471f311-1a5` (nit, pre-existing).
- **Reproduction:** 4 checks fail on `0a5cfaf`.
- **Root cause:** two keys normalised a SKILL ID differently.
- **Workflow:** record, merge plan.
- **Repair:** `8c3123a`: one shared key, `skillItemKeyV1_`.
- **Verification:** review `wf_a6a73b6e-4b4`: correct.
- **Status:** Fixed, reviewed (`wf_a6a73b6e-4b4`).

#### ID-JI12: An empty status column let another book's master through
- **Observed failure:** review `wf_a6a73b6e-4b4` (medium; low per the skeptic). A book with a stray status column
  and an empty status column that lined up was read with every row active.
- **Reproduction:** 6 checks fail on `8c3123a`.
- **Root cause:** JI10 checked only that some status column lined up.
- **Workflow:** trainee lists.
- **Repair:** `17eebaa`: a known status label that does not line up leaves the master out, with a warning naming it.
- **Verification:** review `wf_0c5fd60e-1b9`: correct. It found unknown status labels still kept (pre-existing),
  which led to JI17, then JI20, then JI22, then JI26.
- **Status:** Fixed, reviewed (follow-ups JI17, JI20, JI22 and JI26 reviewed, the last in `wf_02e8306d-591`).

#### ID-JI13: A book with two status columns
- **Observed failure:** review `wf_a6a73b6e-4b4` (low). A book lined up with this book's second status column was
  left out.
- **Reproduction:** 4 checks fail per build on `17eebaa`.
- **Root cause:** only the first status column was compared.
- **Workflow:** trainee lists.
- **Repair:** `0712e29`: a column that lines up with any status column here counts.
- **Verification:** review `wf_0c5fd60e-1b9`: correct.
- **Status:** Fixed, reviewed (`wf_0c5fd60e-1b9`).

#### ID-JI14: The left-out warning had no remedy
- **Observed failure:** review `wf_a6a73b6e-4b4` (nit). The warning said "Tell the owner of this portal." The report
  refusal did not say which books were not searched.
- **Reproduction:** 4 checks fail per build on `0712e29`.
- **Root cause:** wording.
- **Workflow:** warnings, report.
- **Repair:** `e12354d`: the warning ends with what the owner does (rename the status column, or take the book out of
  the list). The report refusal adds "Not searched:". The book is named by its place in the list, never by file id.
- **Verification:** review `wf_0c5fd60e-1b9`: no file id. Its wording edges led to JI19. The latest review found the
  rename text can still be given for an empty or unknown column on the JI10 path (JI23).
- **Status:** Fixed, reviewed (follow-ups JI19, JI23, JI28 and JI29 reviewed, the last in `wf_02e8306d-591`).

#### ID-JI15: An urgent concern for a name on no master was hidden from the Division
- **Observed failure:** the Division desk reaches a concern only through a person. An open urgent concern for a
  misspelt name, or a name on no master, was shown only to the Medical Director. Found by diagnosis for check 7.
- **Reproduction:** 5 checks fail on `e12354d`. Synthetic world: 5 concerns; the Division saw neither the misspelt
  name nor the name on no master.
- **Root cause:** no Division list of concerns.
- **Workflow:** urgent concerns, Division desk.
- **Repair:** `02c9f79`: a read-only Decide-tab section "Open urgent concern for a name on no trainee master". It uses
  rule U, as the Medical Director's list does.
- **Verification:** review `wf_0c5fd60e-1b9` led to JI16 (badge and headline) and JI18 (read failures). Production:
  this list is empty; the Medical Director's list has 1 open concern, for a name on the archive.
- **Status:** Fixed, reviewed (`wf_0c5fd60e-1b9`; follow-ups JI16, JI18 and JI25 reviewed, the last in
  `wf_f037c050-f89`).

#### ID-JI16: The Decide badge ignored the new urgent list
- **Observed failure:** review `wf_0c5fd60e-1b9` (low, new in JI15). The badge and the "Nothing waiting" headline
  ignored the JI15 list.
- **Reproduction:** 3 checks fail per build on `02c9f79`.
- **Root cause:** the count did not include the new list.
- **Workflow:** Division desk.
- **Repair:** `f5e3b69`: the badge counts the list; the headline says "Not known" when `04` could not be read.
- **Verification:** review `wf_bfeafa83-12c`: the badge is right in all 50 combinations tested.
- **Status:** Fixed, reviewed (`wf_bfeafa83-12c`).

#### ID-JI17: An unknown status label was still kept
- **Observed failure:** review `wf_0c5fd60e-1b9` (low, pre-existing). A status column under a label the portal did
  not know was not treated as a stray.
- **Reproduction:** 6 checks fail per build on `f5e3b69`.
- **Root cause:** only known labels counted.
- **Workflow:** trainee lists.
- **Repair:** `f55fe86`: a label whose letters contain PROGRAMSTATUS or SETSTATUS, or are STATUS, counts.
- **Regression found by review:** review `wf_bfeafa83-12c` (JI17-FALSE-LEFT-OUT; medium, low per the skeptic). The
  "contains" rule left out clean books with labels such as "Program status date". Its rename advice could have made a
  cleared trainee active. JI20 fixed it.
- **Status:** Fixed, reviewed (fixed in JI20; JI20's follow-ups JI22 and JI26 reviewed, the last in
  `wf_02e8306d-591`).

#### ID-JI18: The urgent list's read failures
- **Observed failure:** review `wf_0c5fd60e-1b9` (nit). When `17` or `04`'s trainee column could not be read, the list
  did not say so.
- **Reproduction:** 3 checks fail per build on `f55fe86`.
- **Root cause:** read failures were not passed to the page.
- **Workflow:** urgent concerns, Division desk.
- **Repair:** `1388fc9`: the section says the archive was not read, or "Not listed here" with the reason.
- **Verification:** review `wf_bfeafa83-12c`: no leak. Its Division sentence was the Medical Director's; JI21 fixed
  it. Review `wf_8784c2c5-923` found "Not known" is shown when `04` has no trainee column even with nothing open
  (nit, pre-existing in JI18). That led to JI25.
- **Status:** Fixed, reviewed (`wf_bfeafa83-12c`; follow-ups JI21 and JI25 reviewed in `wf_8784c2c5-923` and
  `wf_f037c050-f89`).

#### ID-JI19: The remedy did not fit every book
- **Observed failure:** review `wf_0c5fd60e-1b9` (nit). The rename advice was given to a book with no status column,
  and to a book with an empty stray column.
- **Reproduction:** 2 checks fail per build on `1388fc9`.
- **Root cause:** one remedy for every case.
- **Workflow:** warnings.
- **Repair:** `adb3d66`: "adds a status column" when the book has none; "removes that book's empty column" for an
  empty stray. The lead kept the JI14 rename text for the JI12 shape (2026-12-03, DECISIONS.md).
- **Verification:** review `wf_bfeafa83-12c`: fits. Review `wf_8784c2c5-923` (JI23, nit) found the remedy choice on
  the JI10 path still ignores whether the column is known or holds values.
- **Status:** Fixed, reviewed (follow-ups JI23, JI28 and JI29 reviewed, the last in `wf_02e8306d-591`).

#### ID-JI20: A status label is a status and nothing more
- **Observed failure:** the JI17 regression above.
- **Reproduction:** 17 checks fail on `adb3d66`.
- **Root cause:** a "contains" rule.
- **Workflow:** trainee lists, sign-in.
- **Repair:** `8dca4bc`: after trailing punctuation and one trailing bracketed qualifier are removed, the letters
  must be exactly STATUS, PROGRAMSTATUS or SETSTATUS. `b2fba6c` (JI20b) pins four label-only worlds as left out
  ("Status" holding other values, "Status:", "STATUS (old)", an empty "Program status (mirror)"). The lead decided
  these stay left out (fail closed).
- **Regression found by review:** review `wf_8784c2c5-923` (JI20-BRACKET-WHOLE-LABEL, low). The bracket rule also
  removes a bracket around the whole label, so "(Status)" and "[Status]" are no longer caught. `04b4315` caught them.
  Production has neither label. JI22 fixed it at `a5bd6f4`, and JI26 closed the rest at `b0c4885`.
- **Status:** Fixed, reviewed (follow-ups JI22 and JI26 reviewed, the last in `wf_02e8306d-591`).

#### ID-JI21: The Division desk used the Medical Director's sentence
- **Observed failure:** review `wf_bfeafa83-12c` (nit). When `04` had no trainee column, the Division desk showed
  the Medical Director's sentence, which is not true for the Division.
- **Reproduction:** 3 checks fail on `b2fba6c`.
- **Root cause:** the JI18 test pinned the wrong sentence.
- **Workflow:** Division desk.
- **Repair:** `8f53907`: the Division gets its own sentence. This changed one existing assertion, which the lead
  approved: `test/portal-joint-ident.test.js:1550-1552` (the JI18 check from `1388fc9`, never released).
- **Verification:** review `wf_8784c2c5-923`: both Division sentences are true; the Medical Director's view is
  unchanged.
- **Status:** Fixed, reviewed (`wf_8784c2c5-923`).

---

**Later items: TR41 to TR49, PT-PJ28 to PT-PJ36, ID-JI22 to ID-JI29.** One line each. A finding is named by the
review's own id. Each commit message gives the fix's tests. Production counts (read-only): tab 20 has 0 OPEN rows and
0 blank or duplicate REQUEST IDs, `18` has no v20.8 liveness rows, and neither export has a master label of the shapes
JI22 to JI29 handle.

| ID | Found by | What was wrong | Change | Status |
| --- | --- | --- | --- | --- |
| TR-TR41 | `wf_b2cb1678-b34` RVTR6-LOCKS-2 (low) | A busy lock while tagging one row of the stranded-decision migration (TR34) stopped the whole run: no summary, no `18` row, later rows not tried | `ae70047`: only that row fails, "(nothing written)"; the run goes on to its summary and its `18` row | Fixed, reviewed (`wf_f53dd73a-837`; follow-up TR49 reviewed in `wf_55c0965c-dcd`) |
| TR-TR42 | `wf_b2cb1678-b34` RVTR6-LIVE-1 (low) | The TR38 HOME guard did not count another build's run by hand. With the web app left on an earlier build, a refused call could rewrite HOME clean while this build's daily job was not running | `2e26add`: the guard counts another build's run by hand, as TR37 does; this build's own runs by hand are passed over | Fixed, reviewed (`wf_f53dd73a-837`; residual RT-26) |
| TR-TR43 | `wf_b2cb1678-b34` RVTR6-LIVE-2 (nit) | A run of the earlier build that was still going at the paste made the guard take that build for the one the triggers run | `8b0ff44`: the guard is true only when the other build started after this one and then completed a job | Fixed, reviewed (`wf_f53dd73a-837`; its regression is fixed by TR47, reviewed in `wf_55c0965c-dcd`) |
| TR-TR44 | `wf_15bdd56b-b0a` RV40-L1 (low; nit per the skeptic) | The RECORD tick and `recordPending` did not check that DECISION DATE and EXPIRATION were still as read | `3a749ff`: a changed date is refused and nothing is recorded | Fixed, reviewed (`wf_f53dd73a-837`; residual RT-23) |
| TR-TR45 | `wf_b2cb1678-b34` RVTR6-LOCKS-3 and `wf_15bdd56b-b0a` RV40-N1 (nits) | Two code comments said more than the locks cover | `f55d7be`, comments only: the tracker's lock does not cover the portal's own writes (PT-PJ31) | Fixed, reviewed (`wf_f53dd73a-837`) |
| TR-TR46 | `wf_b2cb1678-b34` RVTR6-LOCKS-1 (the skeptic found no defect; hardening asked for) | The entries TR34 locked showed an alert while holding the script lock | `67a4a3c`: the message is built under the lock and shown after it; a busy lock at the start of a guided loop says "nothing was written" | Fixed, reviewed (`wf_f53dd73a-837`; residual RT-24) |
| TR-TR47 | `wf_f53dd73a-837` RVTR41-LIVE-1 (low; a regression in TR43) | After a RELEASE step 6 rollback from a build whose runs were all refused, with the web app left on that build, the guard stayed false for good. Each forged job call to that build rewrote HOME from its stale count | `8bf08cd`, merged as `b37d353` (build `615507e8`): the guard is also true once the other build completes a job by its trigger more than 30 minutes after this build's start | Fixed, reviewed (`wf_55c0965c-dcd`; residuals RT-25 and RT-27) |
| TR-TR48 | `wf_f53dd73a-837` RVTR41-LIVE-2 (nit; introduced by TR42) | A declared residual named too few conditions and called the behaviour unchanged | No code change: the suggested guard change broke TR42's own case. The residual is corrected (RT-26) | Residual |
| TR-TR49 | `wf_f53dd73a-837` RV41-L1 (low; nit per the skeptic) and RV41-N1 (nit) | When `fixPhantoms` reached a refused stranded run, it said "Run this again", which does nothing; the reopened rows stayed OPEN with no record. The TR41 catch took every error for a busy lock | `f762b31`, merged as `b37d353`: `fixPhantoms` counts the reopened rows not recorded and names the call that records them; any other error is thrown | Fixed, reviewed (`wf_55c0965c-dcd`; residuals RT-28 and RT-29) |
| PT-PJ28 | `wf_56547ff8-d57` PJ22-SLIVER (low, pre-existing) | A late link answer took focus when only a sliver of the card showed, or the card was under the sticky bar, and the page jumped back | `f1e0a05`: focus moves only when the link or note is wholly on the screen, without scrolling; otherwise the status line says how the call ended | Fixed, reviewed (`wf_6e285be8-002`; residuals RP-18 and RP-19) |
| PT-PJ29 | `wf_56547ff8-d57` (nit) | The PJ20 sentence named `12` even when only `17` failed | `4bccd2e`: the sentence names no tab | Fixed, reviewed (`wf_6e285be8-002`; residual RP-20) |
| PT-PJ30 | `wf_56547ff8-d57` (nit) | The PJ23 test passed when a wait was not awaited | `5e324c3`: each wait in `idle()` and `settle()` must be awaited | Fixed, reviewed (`wf_6e285be8-002`) |
| PT-PJ31 | `wf_b2cb1678-b34` RVTR6-LOCKS-3 (pre-existing; also in the deployed portal-2.11.0) | A portal sign-off wrote to the queue row number it first read. A tracker sort in between could put the decision on another request's row, and the portal still said "queue closed" | `13fd381`: after the permanent row on `21`, the portal finds the request again by REQUEST ID, writes only that row while it is OPEN with a blank DECISION, reads it back, and says "queue row NOT closed" when it cannot | Fixed, reviewed (`wf_6e285be8-002` accepted it with fixes PJ32 to PJ35, which `wf_a827eb2d-a94` reviewed; residuals RP-21 to RP-28; owner question P71) |
| PT-PJ32 | `wf_6e285be8-002` RVPJ31-1 (low per the skeptic) and RVPJ31-2 (nit) | The "NOT closed" answer said nothing in the tracker closes the row, but after an approval the tracker's queue refresh cancels the row or alerts on every rebuild; the advice for marking it by hand was incomplete | The answer says what to enter by hand, or that the request was decided meanwhile | Fixed, reviewed (`wf_a827eb2d-a94`, ACCEPT_WITH_FIXES; findings kept as residuals RP-24 to RP-28) |
| PT-PJ33 | `wf_6e285be8-002` RVPJ31-3 (low; a regression against `31e4adb`) | A REQUEST ID already on two queue rows was caught only after the permanent row was written | Refused before anything is written, in the tracker's words (as TR36) | Fixed, reviewed (`wf_a827eb2d-a94`, ACCEPT_WITH_FIXES; findings kept as residuals RP-24 to RP-28) |
| PT-PJ34 | `wf_6e285be8-002` RVPJ31-5 (nit) | Whether the row closed was judged by reading back a row number that a sort may have moved | Judged by finding the request again by REQUEST ID | Fixed, reviewed (`wf_a827eb2d-a94`, ACCEPT_WITH_FIXES; findings kept as residuals RP-24 to RP-28) |
| PT-PJ35 | `wf_6e285be8-002` RVPJ31-4 (nit per the skeptic) | The audit detail read the same when nothing was written and when another request's row was written; a comment said the race was closed | The audit names what happened on the queue; the race is described as narrowed | Fixed, reviewed (`wf_a827eb2d-a94`, ACCEPT_WITH_FIXES; findings kept as residuals RP-24 to RP-28) |
| PT-PJ36 | `wf_3123761e-b8e` RVW-1 (docs review) | In the staging demo, the due-time figures depended on the viewer's browser time zone; in Eastern time nothing showed as overdue | Demo data at fixed Eastern-time instants, checked to read the same in UTC and Eastern time | Fixed, reviewed (`wf_a827eb2d-a94`, ACCEPT_WITH_FIXES; the staging README claim corrected in `6ca45b9`; residuals RP-29 to RP-31) |
| ID-JI22 | `wf_8784c2c5-923` JI20-BRACKET-WHOLE-LABEL (low; a regression in JI20) | "(Status)" and "[Status]" were no longer read as status labels | `8f479e3`: a bracket around the whole label is not a qualifier | Fixed, reviewed (`wf_f037c050-f89`; follow-up JI26 reviewed in `wf_02e8306d-591`) |
| ID-JI23 | `wf_8784c2c5-923` JI10-REMEDY-STEERS (nit per the skeptic) | On the JI10 path the advice said "renames" even for a stale or empty column | `94ed62e`: "renames" only for a known label that holds values; otherwise the advice states the condition | Fixed, reviewed (`wf_f037c050-f89`; follow-ups JI28 and JI29 reviewed in `wf_02e8306d-591`) |
| ID-JI24 | `wf_8784c2c5-923` (nit) | A very long label was read slowly (about 2.7 s for 50,000 characters) | `72b083b`: one pass from the end of the label, with the same answers | Fixed, reviewed (`wf_f037c050-f89`) |
| ID-JI25 | `wf_8784c2c5-923` (nit; pre-existing in JI18) | "Not known" when `04` has no trainee column, even with nothing open | `160e7a0`: with nothing open, the desk says "Nothing waiting" | Fixed, reviewed (`wf_f037c050-f89`) |
| ID-JI26 | `wf_f037c050-f89` JI22-LEADING-MARK (low) | A quote, a mark or an invisible character before a whole-label bracket still hid a status label | `8f6d2b1`: the qualifier is dropped only when a letter or digit comes before it | Fixed, reviewed (`wf_02e8306d-591`; residual RI-21) |
| ID-JI27 | `wf_f037c050-f89` DUP-LINED-STATUS-LAST-WINS (low; pre-existing, also in the deployed 2.11.0 line) | With two columns of another book lined up with one status column here, the later one won row by row, with no warning | `5932729` and `1c32e92`: when both hold values, that book's master is left out, with a line naming both labels | Fixed, reviewed (`wf_02e8306d-591`; residual RI-22) |
| ID-JI28 | `wf_f037c050-f89` JI23-FIRST-LABEL (nit) | The advice depended on column order | `eccbbc7`: it goes by the first known status label that holds values | Fixed, reviewed (`wf_02e8306d-591`; residual RI-23) |
| ID-JI29 | `wf_f037c050-f89` JI23-EMPTY-IGNORES-INVISIBLE (nit) | A known status column of zero-width characters counted as holding values | `22376e3`: "empty" uses rule U's cleaning | Fixed, reviewed (`wf_02e8306d-591`; residual RI-24) |

---

#### Residuals after rounds 4 to 6

These are known limits the fixers and reviewers recorded and left as they are. Each was either judged acceptable,
left for an owner decision, or is not reachable with production data today. Residuals recorded before round 4 are
in section 3.7, "Left open after Phase 3b". "Hand-back" numbers (R1, R2 …) are the
identity fixer's numbers. The lead's notes used R6 to R9 for four other items; both numbers are given where they
differ.

**Tracker.**

| ID | Residual | Impact |
| --- | --- | --- |
| RT-1 | Running `restartLivenessAfterRollbackV20_8` at the wrong time | Delays a real BLOCKER by up to one window |
| RT-2 | Two overlapping first runs at a log-chunk edge count from the later start row; two colliding `systemLog_` writes can overwrite one | Seconds apart; liveness is unaffected |
| RT-3 | TR22/TR31 apply only to a closure typed "Training + Medical Director" | Other hand closures are judged as before |
| RT-4 | A name that TR23 drops cannot be chosen on the Decision Record | Its item stays open and the daily check keeps reporting it |
| RT-5 | A draft typed into tab 20 by hand can race a guided session | The single writer refuses a changed draft; nothing wrong is recorded |
| RT-6 | Another decider can tick RECORD on a guided session's visible draft (pre-existing) | Same request and decision; the ticking decider is recorded as the actor |
| RT-7 | TR28 and TR37 rest on the TR1 assumption that only this project's real trigger id passes the clock gate | A caller holding a real trigger id could pass it |
| RT-8 | TR30 rewrites only the HOME status line | Other HOME cells wait for the next refresh |
| RT-9 | With many problems, the session summary is a long alert | Cosmetic |
| RT-10 | A rationale that Sheets turns into a date or number fails the draft comparison | Fails closed: "no longer your draft"; finish with RECORD |
| RT-11 | A sub-millisecond window inside the lock; hand edits and sorts take no lock | Only a hand edit can land there |
| RT-12 | A DECISION pick whose fill lands after the tick is refused | Tick RECORD again |
| RT-13 | A duplicate REQUEST ID is still offered in the guided loops; the typed reason is not kept | The skip names the duplicate; production has 0 duplicates |
| RT-14 | The guided refusals do not say a draft stays on tab 20 (DEC-3, second half) | The FAILED line says it |
| RT-15 | An owner's run by hand through a pinned web app of another build restarts the window early | Can delay a BLOCKER by up to one window |
| RT-16 | A pinned pre-TR38 build keeps the old behaviour. Before the build the triggers run first completes a job (by its trigger, or run by hand, TR42), a refused call still refreshes HOME | No pre-TR38 v20.8 build is deployed |
| RT-17 | After LIVENESS NOT RESTARTED, the `93` EDITOR-ONLY ACTION row is still written | As for every editor-only action |
| RT-18 | `recordPending` records every filled-in OPEN draft its read sees, under the account running it | By design; the typed name is kept as "(typed: …)"; policy question P69 |
| RT-19 | A pending row with no REQUEST ID that moved is skipped on this run | The next run finds it; production has 0 blank IDs |
| RT-20 | The stranded-draft migration still passes row numbers | Only a re-sort by another run between two locks can reach it |
| RT-21 | The RECORDED row alone at row 2085 of tab 20 | Reconciliation preview item 6; layout left as directed |
| RT-22 | `getUi` and LockService behaviour live | BLOCKED: no live Apps Script |
| RT-23 | TR44: the guided loops pass no dates; their own draft writes today's DECISION DATE, and a date typed over between their draft and their record is recorded | As before TR44; production has 0 OPEN rows |
| RT-24 | TR46: the single writer's rebuild (guided sessions, a RECORD tick, `recordPending`, the stranded migration), `closeTraineeV20_1` and `syncNewTraineeV19_` still alert while holding their lock | Pre-existing; Google documents that the lock does not last across the alert |
| RT-25 | TR47: after a RELEASE step 6 rollback with the web app left on the refused build, there is a window before the rolled-back build's first completion by its trigger, as on `38ea2ef`. A forged call to the refused build rewrites HOME from its stale count. A run by hand does not end the window | HOME only; RELEASE.md says this under "Pair every paste" |
| RT-26 | TR48: with step 4 skipped and the web app left on another v20.8 build, after the head has completed any job, one owner call through the pinned web app (from the browser console only) keeps the guard true for the head until its next completion by its trigger. The head's refused runs then leave HOME alone. Introduced by TR42; on `38ea2ef` the BLOCKER showed | HOME is refreshed by an open of the spreadsheet, a form submission or the head's next trigger completion: up to a week if `dailyChecks` is the refused job. The health check is unaffected |
| RT-27 (R-TR47b) | After a rollback to an earlier v20.8 build from a build that completed no job, that build is pasted again and `restartLivenessAfterRollbackV20_8` is run. Its refused clock runs then leave HOME alone until a spreadsheet open, a form submission or its first job completed by its own trigger | The health check still shows the BLOCKER, and the next-morning check in RELEASE step 6 opens the workbook, so it catches it. Cannot occur in this release: the rollback target v20.7.1 writes no build-stamped rows. Fix for a later release: treat this build's restart row as a boundary in the HOME guard (`triggersRunAnotherBuildV20_8_`) |
| RT-28 | TR49: a busy reopen lock in `fixPhantoms` still throws before anything is written | Pre-existing, outside TR41; nothing is written; production has nothing to reopen |
| RT-29 (R-TR49b) | `fixPhantoms`'s line "Reopened but not recorded: N. Run applyStrandedDecisionsV20_1(…)" also counts rows held by PROGRAM STATUS or blocked by the evidence gate. The named call skips or blocks those rows again | Message accuracy only. The real reason is printed lower in the same message; resolve it first |

**Portal.**

| ID | Residual | Impact |
| --- | --- | --- |
| RP-1 | PJ19: two live regions for one trainee | A screen reader may announce twice |
| RP-2 | PJ20: on a throw the portal leaves the list, the tracker rewrites it | Deliberate; the portal stays on the safe side |
| RP-3 | PJ22: the paint counter cannot be tested on its own; focus may stay off-screen | Cosmetic |
| RP-4 | PJ24: not tested with a real screen reader | Unknown until tested live |
| RP-5 | PJ25: the two active lists differ where they read status differently | Declared F1 worlds only; production 0 |
| RP-6 | PJ26: the portal always uses the LIVE rule; the tracker uses TEST rules in TEST mode | ZZ TEST names differ while TEST holds |
| RP-7 | PJ27: names on two active rows are listed twice, as the tracker does | Matches the tracker |
| RP-8 | PJ27: cleaning drops the letter "Â" from a real name (lead's R9) | The form shows the name without it; records still join to the right row; production 0 such names; owner note P70 |
| RP-9 | Other listed books are offered by the portal only, not by the tracker | See P68 |
| RP-10 | A double Space on the link slot scrolled the page (pre-existing) | Resolved by `40f5157` (merged at `c6f2345`, reviewed in `wf_6e285be8-002`) |
| RP-11 | PJ14: a cached link with no filled-in fields shows no "not filled in" note; the Medical Director's cards too | Cosmetic |
| RP-12 | PJ15: the wording does not mention a date serial number in column E | Cosmetic |
| RP-13 | PJ16: the notice strip under the bar is not counted in the padding | Cosmetic |
| RP-14 | PJ18: the sync cannot read the tracker's delivery mode | See RP-6 |
| RP-15 | Duplicate form choices with the real `setChoiceValues` | BLOCKED: no live Google Forms |
| RP-16 | PJ6: lower-case Cyrillic and Greek look-alikes, and other look-alike letters, are not folded; only the listed capitals and blank letters are | A reason that is only the marker typed with those letters is not recognised as the marker |
| RP-17 | PJ18: with `12 DECISION QUEUE` missing, the tracker keeps no name silently; the portal keeps none and adds one note | Wording only |
| RP-18 | PJ28: the browser's scroll anchoring can still move the page a little (about 20 px) when the answer arrives | Cosmetic; focus no longer moves the page |
| RP-19 | PJ28: the walkthrough checks the card-under-the-bar cases on the phone only | Test coverage; the unit test also covers a taller bar at 320 px |
| RP-20 | PJ29: only the Division's sentence changed; the sync's own note, with the error text, is unchanged | Wording only |
| RP-21 | PJ31: SOURCE QUEUE ROW on `21` holds the row number of the first read, which a sort may have changed | The REQUEST ID on the same `21` row names the request |
| RP-22 | PJ31: after "queue row NOT closed", the portal still runs its matrix step and writes its audit row | The permanent record on `21` stands; the Division checks the queue row (PJ32 corrects the advice) |
| RP-23 | PJ31: the tracker sorts tab 20 and the portal cannot share its lock, so a sort in the instant between the portal's fresh read and its write can still put the cells on another request's row | Narrowed, not closed; the answer names that row (PJ35 makes the audit say so); owner question P71 |
| RP-24 | RVPJ32-1: the NOT-closed answer warns about the tracker's next matrix rebuild only after an Approve. After a Return the queue sweep can also cancel or refuse the OPEN row, and neither answer says what to do once the row is already CANCELLED : CRITERIA CHANGED | Only in the narrowed race (P71); the permanent record on `21` stands; the Division keeps the queue row in step by hand |
| RP-25 | RVPJ32-2: when the cells landed on another request's row, the answer names that row but does not say to put its cells back. The tracker's phantom-repair preview would then offer to record it for the other trainee | Only in the narrowed race. Recording it needs a separate editor-only, token-gated `fixPhantomsNowV20_1("FIX PHANTOMS")` run after a read-only preview: put such a row's cells back by hand instead of repairing it as a phantom |
| RP-26 | RVPJ32-3: answer (b) says the request was "decided or cancelled meanwhile, so 21 now also holds this decision" also when the row holds only another decider's unrecorded draft, or was cancelled by the sweep | Wording; nothing is written wrongly |
| RP-27 | RVPJ32-4: when the read-back fails, or the trainee is renamed between the write and the read-back, the answer says "does not show this decision" rather than "could not confirm" | The safe direction; the hand-entry instruction applies only while the row is OPEN |
| RP-28 | RVPJ32-5: when the request's row now names a different trainee (a hand edit), the answer still says to enter the decision there, and the tracker's reconcile matches on REQUEST ID and DECISION only | Pre-existing; needs a hand edit in the seconds between two reads; check the trainee on the row before entering anything |
| RP-29 | RVPJ36-1, RVPJ36-2: demo only. The Overdue/Breached word, the missed-window sentence and the dates follow the viewer's time zone: between UTC+5 and UTC+8 an item can read Breached early, and from UTC+8 eastward the dates read one day late | Demo only; the staging README says so (`6ca45b9`); production uses the script's time zone |
| RP-30 | RVPJ36-3: staging server mode started as the README shows runs at 10:00 ET, while the Clock option label says 14:00 ET | Staging labels only |
| RP-31 | RVPJ36-4: hours past due are rounded up (`Math.floor` of a negative number), so an item 2 h 0 min late reads "3 H PAST DUE" | Pre-existing (also in the deployed portal); display only; the overdue and breached rules and the overdue count are unaffected |

**Identity.**

| ID | Residual | Impact |
| --- | --- | --- |
| RI-1 (R1) | A blank status cell in a listed book whose status column lines up reads as active | Same rule as this book's own master |
| RI-2 (R2) | JI15 lists names on no master only | Concerns for archived or released names are reached through the person's record; production has 1 such concern |
| RI-3 (R3) | Non-status columns line up through `matchHeaderV1_` only | Other books' rows may lose email or FTO in display |
| RI-4 (R4) | Reviewer probes filter on the JI10 wording | Probe counts only; no code impact |
| RI-5 (R5) | The rule reads labels, not cells; an empty stray status column leaves a readable book out | Fails closed, with its own remedy (JI19) |
| RI-6 (R6) | JI17 scope: a status-like label that lines up with a non-status column is not a stray | Narrow |
| RI-7 (R7) | With `17` unread, archive-only names are listed too | By design; the page says so |
| RI-8 (R8) | The Division's warnings list has no `04` warning | The section and the headline show it |
| RI-9 (R9; lead's R8) | The label-only rule cannot tell a qualifier such as "(old)" or "(mirror)" from "(current)", so such labels are left out | Fails closed, with safe advice; the lead decided to keep it |
| RI-10 (R10) | Only the first of two stray columns is named | The second is named once the first is fixed |
| RI-11 (R11) | A stray of invisible characters only gets the rename text | Wording only |
| RI-12 (lead's R7) | "Training Status", "Current status", "Prog. Status", "Set St." and look-alikes are still kept beside an empty "Program status" | Pre-existing nit per the skeptic |
| RI-13 (lead's R6) | JI19(b): the wording could say "remove the empty column first" | Production's twin gets the plain rename remedy, which is right for it |
| RI-14 | Other tabs of a listed book lose aliased labels | Display only; counts read this book's `19` |
| RI-15 | The Division's staged list shows 6 entries from the twin's `20` for the 3 archived names when the twin is listed | Gone when the twin is not listed (P68) |
| RI-16 | Per-card report wording (JI4) and partial-name header writers (JI5) | Pre-existing; not addressed |
| RI-17 | "Reload the page and try again." does not add "Nothing was written." | The page reads again anyway |
| RI-18 | 27 twin rows with no response id are not de-duplicated | Display only |
| RI-19 | Two listed books with the same name could collide in the JI4 key | No such books today |
| RI-20 | A skill sign-off, coaching note or acknowledgement is accepted for a name whose only master row is in another listed book | Policy question P67; production 0 such names |
| RI-21 | JI26: an unbalanced label such as "Status [(current)" is read as it was at `160e7a0` | Kept so that no status label becomes a non-status one; production has no such label |
| RI-22 | JI27: the line says "both hold values" when the second column holds only spaces | Wording only; the master is left out either way |
| RI-23 | JI28: when the "renames" advice is chosen, it names no column. With two status-like columns and a stale known one, it can steer the owner to rename the stale one | Advice text only; the book stays left out until the owner acts; production has 1 status-like label per master |
| RI-24 | JI29: the "empty" test for the advice does not cover U+2060 or U+00AD | Advice text only; production has 0 such cells |

### 3.9 Phase 3c: independent re-verification of the released code (2026-12-05)

**What Phase 3c was.** After the owner released `6ca45b9` on 2026-12-05, six independent verifiers re-checked the
acceptance table from their own detached checkouts, a critic rated each check, and one refuter per PASS tried to
break it (19 agents). They used stubs, the staging emulator, Chromium, read-only Drive metadata and read-only
exports (counts only). The results are in [ACCEPTANCE.md](ACCEPTANCE.md). Checks 1, 2, 3, 5, 6, 11 and 12 FAIL.
Every item below was reproduced; none has changed or lost a production record so far. "Older" means the same fault
is in the deployed line `a0d3996`; "new" means this release introduced it.

**Confirmed fixed by Phase 3c (re-run, not assumed):** ID-PR1, ID-JI5, P3B-7 (TR-TR33), P3-D11, I4 (portal write
locks), D8, D2, the clinical-disagreement closure (TR-TN1), the C3 false roll-back alarm, TR-TN7, TR-TN8, ID-I7,
P3B-8.

#### P3C-T1: A skills form submission that meets a busy lock is not processed and leaves no trace
Severity: Medium (refuter, check 5) · Workflow: skills ingestion · **Status: Fixed on the repair branch in fix round 9 (tracker v20.8.1; current build `a54952e9` after round 9b), independently reviewed and re-verified; released on 2026-12-05 (RELEASE-FIX.md)**
- **Was wrong:** the four skills forms share one handler that waits 30 seconds for the tracker's lock. If the lock stays busy, the response stays on its form tab but is never copied to `19`, and no ledger row, log row or mail says so. The health check and the exception report do not show it; only the editor-only reconcile does. B-04 fixed this for the hub forms only. Production `18 SYSTEM LOG` holds 36 lock time-outs (August 2026), so the lock has been busy that long before. Older.
- **Fix:** the same trace as B-04 (a FAILED ledger row, an ERROR row and the ACTION REQUIRED notice through the TEST-mode helpers), and the health check and exception report name skills responses that are not in the ledger. No automatic re-ingestion.
- **As built:** a busy lock writes a FAILED `91` row with the response ID and its replay call, logs `FORM NOT PROCESSED : LOCK BUSY` and sends the ACTION REQUIRED notice (TEST mode). The health check, the exception report (new "NOT IN LEDGER" section) and `dailyChecks` (one WARN, `SKILLS RESPONSES NOT PROCESSED`) name skills responses with no ledger row. Nothing is re-ingested automatically. With no readable response ID, no ledger row is written and the ERROR still is. The FAILED row itself is appended outside the lock, as B-04's is (residual RF9-1).
- **Found by:** check 5 refuter, `skills-vs-hub-lockbusy.js`

#### P3C-T2: The TRAINEES "Concerns" column and the trainee file read the wrong column of tab 04
Severity: Medium (refuter, check 12) · Workflow: tracker screens and the release file · **Status: Fixed on the repair branch in fix round 9 (tracker v20.8.1; current build `a54952e9` after round 9b), independently reviewed and re-verified; released on 2026-12-05 (RELEASE-FIX.md)**
- **Was wrong:** both match urgent concerns by the fourth column of `04 URGENT CONCERNS RAW`, which is the reporter's role; the trainee is in the fifth. A trainee with an urgent concern shows a blank Concerns cell, and the file built by the Open file and Release ticks says "Urgent concerns: None filed". The repository test passed because its fixture put the trainee in the fourth column. Older (since v20.3).
- **Fix:** read the trainee column by its header, as the urgent-concern alerts already do; the test fixture uses the production layout and checks that the trainee's own concern appears.
- **As built:** both read the column headed "Trainee" (fallback: the fifth column). The test fixture now uses the production layout, with another trainee's name in a Role cell on purpose.
- **Found by:** check 12 refuter, `trainee-file-urgent.js`

#### P3C-T3: The TRAINEES Release tick can close a different trainee, or log a release that did not happen
Severity: Medium (refuter, check 9) · Workflow: trainee lifecycle · **Status: Fixed on the repair branch in fix round 9 (tracker v20.8.1; current build `a54952e9` after round 9b), independently reviewed and re-verified; released on 2026-12-05 (RELEASE-FIX.md)**
- **Was wrong:** the tick calls the close routine with the ticked name, but that routine takes no name and asks for one again. A different typed name is the one archived and cleared; a blank or cancelled prompt closes nobody, yet the log says "TRAINEE RELEASED VIA CONSOLE" for the ticked trainee. Production has 11 live Release tick boxes and 0 such events. Older.
- **Fix:** the tick acts on the ticked trainee only, after a Yes/No confirmation that names them, and the event is written only after the close succeeded. Whether a tracker close should also require a typed reason, as the portal's does, is owner question P73.
- **As built:** the tick asks one Yes/No question that names the ticked trainee, closes only that trainee and writes `TRAINEE RELEASED VIA CONSOLE` only after the close. On No, a refused close or a busy lock, the box is unticked, a WARN `CONSOLE RELEASE NOT DONE` says why, and the person is told. If the close fails part way (after the archive row was written), nothing is undone: an ERROR `TRAINEE CLOSE INCOMPLETE` / `CONSOLE RELEASE INCOMPLETE` says what was done and what was not, and the dialog says "Release incomplete". The menu item keeps its own name prompt. No reason is asked (P73).
- **Found by:** check 9 refuter, `probeC.js`

#### P3C-T4: A tracker override approval can be recorded with no reason of the decider's own
Severity: Low to medium (refuter, check 9) · Workflow: sign-off decisions · **Status: Fixed on the repair branch in fix round 9 (tracker v20.8.1; current build `a54952e9` after round 9b), independently reviewed and re-verified; released on 2026-12-05 (RELEASE-FIX.md)**
- **Was wrong:** the tracker accepts a reason that is only the "[THRESHOLD OVERRIDE]" marker, or one letter, for an approval made against the evidence gate. The portal refuses the same input. Production has 0 such reasons. Older.
- **Fix:** the tracker applies the portal's existing reason rule to every path into `21`.
- **As built:** the portal's sign-off reason rule (at least 8 letters or digits in the decider's own words; the marker alone does not count; invisible characters removed) is ported to the tracker and applied by the single writer to `21`, so every tracker path is covered. The prompts check the reason before anything is drafted. The tracker's "Revoke sign-off" now meets the same standard (a tightening; owner question P74). Historical rows are not changed.
- **Found by:** check 9 refuter, `probe9.js` A1

#### P3C-T5: A forged trigger call with an object id is refused without a log row
Severity: Low (critic, check 2) · Workflow: access log · **Status: Fixed on the repair branch in fix round 9 (tracker v20.8.1; current build `a54952e9` after round 9b), independently reviewed and re-verified; released on 2026-12-05 (RELEASE-FIX.md)**
- **Was wrong:** converting the id to text throws before the refusal is logged, in all 10 trigger entry points. Nothing unauthorised runs, and only spreadsheet editors can reach it (the tracker has no web app). New with TRK-SEC.
- **Fix:** the check never throws; the call is refused and logged to `93` and `18` like any other bad id.
- **As built:** as planned; the refusal is logged to `93` and `18`.
- **Found by:** verifier v1 and the critic, `c2-objuid.js`

#### P3C-T6: The handover-card handler writes the ledger without the lock
Severity: Low (refuter, check 5) · Workflow: ingestion ledger · **Status: Fixed on the repair branch in fix round 9 (tracker v20.8.1; current build `a54952e9` after round 9b), independently reviewed and re-verified; released on 2026-12-05 (RELEASE-FIX.md)**
- **Was wrong:** a handover card processed at the same moment as a locked skills or hub submission can be given the same `91` row, so one ledger entry is overwritten. Older.
- **Fix:** the handler takes the lock, with the same busy-lock trace as P3C-T1.
- **As built:** when the lock is busy the card is not sent until someone replays the response. The requester gets a neutral "request received" notice and the Training Division gets ACTION REQUIRED with the replay call (owner question P75). Before, the card was always sent but its ledger row could be lost.
- **Found by:** check 5 refuter, `ledger-handover-race.js`

#### P3C-T7: A tracker append can overwrite a portal row written at the same instant
Severity: Low (refuter, check 5) · Workflow: shared tabs 17, 20, 21, 92 · **Status: Fixed on the repair branch in fix round 9 (tracker v20.8.1; current build `a54952e9` after round 9b), independently reviewed and re-verified; released on 2026-12-05 (RELEASE-FIX.md)**
- **Was wrong:** the tracker finds the last row and then writes below it; the portal appends to the same tabs under its own project's lock. A portal append landing between the two steps is overwritten. On `21` that loses a permanent sign-off the portal has already reported as written. Separate from the queue sort race (P71). Older.
- **Fix:** single-row appends to the shared tabs use the spreadsheet's own append, which is atomic; the portal does the same (P3C-P6).
- **As built:** single-row appends to `17`, `20`, `21` and `92` use the spreadsheet's own append. The multi-row queue refresh on `20` is unchanged (residual RF9-2, under P71).
- **Found by:** check 5 refuter, `xproject-21-append.js`

#### P3C-T8: A renamed trainee master makes the tracker's HOME show zeros
Severity: Low (critic, checks 1 and 11) · Workflow: HOME and the health check · **Status: Fixed on the repair branch in fix round 9 (tracker v20.8.1; current build `a54952e9` after round 9b), independently reviewed and re-verified; released on 2026-12-05 (RELEASE-FIX.md)**
- **Was wrong:** if `01 TRAINEE MASTER` is renamed or its header row loses the trainee column, the daily job writes 0 active trainees to HOME and the health check says nothing. The portal already reports this shape as an error. Older.
- **Fix:** no counters are written from an unreadable master; an ERROR names the tab and the health check shows it first.
- **As built:** an unreadable `01` writes no counters, logs an ERROR naming the tab and the fix, and the health check shows it first. The daily overdue notice still goes out, saying "FTO: not known" and why (owner question P76). A renamed `22 FTO ROSTER` still gives no health-check line (residual RF9-3).
- **Found by:** the Phase 3c critic

#### P3C-T9: Recent activity can label a row "NOT COUNTED : ACCEPTED"
Severity: Nit (verifier v3) · Workflow: skill views · **Status: Fixed on the repair branch in fix round 9 (tracker v20.8.1; current build `a54952e9` after round 9b), independently reviewed and re-verified; released on 2026-12-05 (RELEASE-FIX.md)**
- **Was wrong:** a `19` row whose result is "ACCEPTED" with a stray space is rightly not counted, but the label reads as a contradiction and does not say why. Production has 0 such rows.
- **Fix:** wording only.
- **As built:** the row's label says the result has a stray space and is not counted. The section header wording still counts such rows under "not accepted" (residual RF9-8).
- **Found by:** verifier v3, `view-dump.js`

#### P3C-P1: A renamed sign-off queue tab shows the Training Division an all-clear
Severity: Medium (refuter, check 1) · Workflow: portal Division desk · **Status: Fixed on the repair branch in fix round 9 (portal-2.12.1, build `193ea250`), independently reviewed and re-verified; released on 2026-12-05 (RELEASE-FIX.md)**
- **Was wrong:** if `20 SKILL VALIDATION QUEUE` is renamed or missing, the desk says "No sign-off waiting" and "Ready to clear for the truck", and the trainee and FTO waiting counts read 0, with no warning. Production has the tab. Older.
- **Fix:** a warning that names the tab and the fix, and "Not known" instead of counts, as PJ3 did for tab `12`.
- **As built:** the Division desk reads "Sign-offs waiting: not known" and never "Ready to clear for the truck"; each release card says the waiting sign-offs are not known; trainee and FTO screens show a "Not read" notice naming the tab. A release is still allowed, with that caution (owner question P77).
- **Found by:** check 1 refuter, `browser-renamed.js`

#### P3C-P2: A renamed evaluation tab shows trainees, FTOs and supervisors zeros
Severity: Low (refuter, check 1) · Workflow: portal screens · **Status: Fixed on the repair branch in fix round 9 (portal-2.12.1, build `193ea250`), independently reviewed and re-verified; released on 2026-12-05 (RELEASE-FIX.md)**
- **Was wrong:** if `02 FTO SHIFT EVAL RAW` (or `PORTAL COACHING`) is renamed, trainees see "No evaluation on file yet", FTOs see every trainee "NEVER EVALUATED", supervisors see every trainee "hot", and the Medical Director loses "What raised it", with no warning; only the Division desk warns. Production has the tabs. Older.
- **Fix:** those screens get the warning and show "Not known", as PT-PJ9 did for `05`.
- **As built:** as planned, for `02` and `PORTAL COACHING`, on the trainee, FTO, supervisor and Medical Director screens.
- **Found by:** check 1 refuter, `browser-renamed.js`, `deep.js`

#### P3C-P3: After the portal's rename tool renames a trainee, their skill evidence stops counting
Severity: Medium (verifier v2, check 3) · Workflow: names and identity · **Status: Fixed on the repair branch in fix round 9 (portal-2.12.1, build `193ea250`), independently reviewed and re-verified; released on 2026-12-05 (RELEASE-FIX.md)**
- **Was wrong:** the owner tool "fix a name everywhere" renames the person on `01`, `02`, `03`, `05`, `19`, `20`, `21` and the coaching tab, but not on `90 PERSON REGISTRY`. Since this release both projects join `19` rows that carry a person ID through the registry, so those rows now belong to the old name: the trainee's portal record loses its evidence section and the tracker matrix counts 0. 251 of 358 production `19` rows carry a person ID; the tool has so far renamed only FTOs. **New in this release.**
- **Fix:** the rename also updates the one matching registry row, refuses an ambiguous match instead of guessing, shows the registry change in its preview and logs it; the portal's checks warn when a registry name used on `19` is on no master, archive or roster.
- **As built:** the rename follows the one TRAINEE or FTO registry row of the old name (blank-ID rows ignored), shows it in the preview, logs it, and `undoRename` reverses it. It refuses two rows of the old name, and a new name that already belongs to another registry person. It also refuses a rename when the registry knows the person under another name (a person ID on `19` or the roster email). A person with no registry row at all is renamed as before, and the run says so (owner question P78; production has 2 such trainees). Open `12 DECISION QUEUE` items keep the old name (owner question P80).
- **Found by:** verifier v2, `rename.js`, `t-rename-matrix.js`

#### P3C-P4: Some portal reasons can be made of invisible characters
Severity: Low (refuter, check 9) · Workflow: portal decisions · **Status: Fixed on the repair branch in fix round 9 (portal-2.12.1, build `193ea250`), independently reviewed and re-verified; released on 2026-12-05 (RELEASE-FIX.md)**
- **Was wrong:** only sign-off reasons ignore zero-width characters. Advance, release, close, settle and a few others count any 8 characters, so 8 zero-width spaces pass and an invisible reason is stored under the decider's name. The tracker side is DEC-6. Older.
- **Fix:** every portal reason counts visible characters the same way; no minimum length changes.
- **As built:** advance, release, close, settle, clearing a form response, acknowledgement and coaching no longer count zero-width and other invisible characters, control characters, lone combining marks or blank-looking letters. The minimum stays 8. The sign-off rule itself is unchanged; it still counts the blank-looking Hangul filler as a letter (owner question P79).
- **Found by:** check 9 refuter, `probe9.js` B1 and B2

#### P3C-P5: The printed report drops a category without saying so
Severity: Low (refuter, check 12) · Workflow: portal report · **Status: Fixed on the repair branch in fix round 9 (portal-2.12.1, build `193ea250`), independently reviewed and re-verified; released on 2026-12-05 (RELEASE-FIX.md)**
- **Was wrong:** when a source tab is missing, or has no trainee column, its whole section is left out of the Division's printed report with no note, while the footer says nothing was edited. Older.
- **Fix:** a "Not in this report" line names the category and the tab, as the skills matrix already does.
- **As built:** as planned.
- **Found by:** check 12 refuter

#### P3C-P6: Portal writes to 17 and 92 can overwrite, or be overwritten by, a tracker row
Severity: Low (refuter, check 5) · Workflow: shared tabs · **Status: Fixed on the repair branch in fix round 9 (portal-2.12.1, build `193ea250`), independently reviewed and re-verified; released on 2026-12-05 (RELEASE-FIX.md)**
- **Was wrong:** the portal writes `92 ASSIGNMENT HISTORY` and `17 TRAINEE ARCHIVE` at the last row plus one, the same race as P3C-T7. Older.
- **Fix:** the spreadsheet's atomic append.
- **As built:** as planned.
- **Found by:** check 5 refuter

#### P3C-ID1: The portal names no visitor but the owner (inferred)
Severity: High if confirmed (critic, checks 2, 7 and 8) · Workflow: portal sign-in · **Status: Owner decision (OWNER-QUESTIONS.md P72); not a code defect**
- **Was wrong:** the portal is deployed to run as the owner, with access for anyone with a Google account. Google then gives the portal an empty address for any visitor using a personal account other than the owner's, and the portal correctly grants nothing and shows "Google is not telling this portal which account you are signed in with". `PORTAL AUDIT` names one account in 50 rows, and no Medical Director access has ever been logged. The deployed line behaves the same way; the release did not cause it.
- **Fix:** none yet: the choices are in P72. The Medical Director's first visit confirms or rules it out.
- **Found by:** the Phase 3c critic and verifiers v1 and v4

#### P3C-D1: The release notes did not name the catalog re-layout
Severity: Nit (docs; refuter, check 0) · Workflow: release notes · **Status: Documented here; behaviour unchanged**
- **Was wrong:** the first accepted skills submission after the paste rebuilds `05`, re-sorts `20` (both in RELEASE.md step 5) and also re-applies the `15 SKILL CATALOG` layout: frozen columns go from 1 to 3 and its drop-down rules are set again. v20.7.1 does the same.
- **Fix:** none needed in code.
- **Found by:** verifier v6, `refute0-probe.js B`

#### P3C-D2: The release notes did not say that opening the sheet rewrites HOME H3
Severity: Nit (docs; verifier v6) · Workflow: release notes · **Status: Documented here; it happened in production as expected**
- **Was wrong:** onOpen refreshes the HOME status line (H3:J3) and, on a first run, writes the liveness row. Both appear in the export taken after the paste.
- **Fix:** none needed in code.
- **Found by:** verifier v6, export diff

#### Fix round 9 (2026-12-05): how the fixes were checked, and what is left

**Checks.** Two implementers fixed the tracker items (P3C-T1 to T9) and the portal items (P3C-P1 to P6) in separate
worktrees. An independent reviewer per group reproduced each defect and tried to break each fix. Every real finding was
fixed in a fix-up round (tracker: one major, the Release tick reporting "Nothing was closed" after a partial close, and
three minor), and a separate verifier re-ran everything. Both verdicts: PASS. The merged branch then passed the full
suite (99 files, 10,717 assertions, 0 failed) and the walkthrough (1,271 checks, 0 failed, 0 console errors). An
integration check ran the two new pieces together and with the live versions (every mix of old and new on the shared
tabs; none is worse than live), fuzzed the tracker's and the portal's sign-off reason rules with 367,521 inputs (0
differences), confirmed that no public function or trigger name changed, and dry-ran the new tracker on a read-only
copy of the live workbook (no new warning; matrix preview ALL KEPT). It found two gaps, each confirmed by two
skeptics; both are fixed in round 9b below.

**Round 9b.** RF9-A: the tracker's own "[migrated v20.1]" tag counted toward the 8-letter minimum, so the editor-only
stranded-decision migration could still record a too-short reason. RF9-B: the new "not in ledger" check stayed silent,
and the exception report said "None", when the skills forms could not be opened. **Status: Fixed on the repair branch
in fix round 9b (tracker v20.8.1, build `a54952e9`, merged at `d7214da`), independently reviewed and re-verified; released
on 2026-12-05 (RELEASE-FIX.md).**
- **As built (RF9-A):** the tag is a constant next to the "[direct entry]" tag, and every reason check (the single
  writer, the stranded migration and its preview, and the four pre-checks that promise "nothing was written") removes
  both tags before counting. The migration no longer writes the tag first: the single writer adds it, under its own
  lock, only after every check passes (reason, authority, evidence gate, dates, REQUEST ID still on the row). A refused
  row is left exactly as it was, and the run says so for that row.
- **As built (RF9-B):** the "not in ledger" check also returns what it could not check. The health check gives one WARN
  line, the daily run writes one `SKILLS LEDGER CHECK NOT MADE` warning row (no email), and the exception report adds a
  NOT CHECKED line and a qualified closing line. When every skills form is readable, all three outputs are byte for byte
  the same as round 9. `reconcileIngestionV20_1` is unchanged.
- **How it was checked:** an implementer, then an independent reviewer (ACCEPT with six findings, RV9B-1 to RV9B-6: two
  minor, four nits), a fix-up of all six, and a separate verifier (PASS). Each defect and finding was reproduced on the
  round 9 build and shown fixed on the new one with the verifier's own probes. 46 new assertions fail on the round 9
  build and pass now; 13 controls pass on both. On production-shaped data with readable forms, the health check,
  exception report, reconcile and daily-run rows are identical to round 9. The merged branch passed the full suite (99
  files, 10,776 assertions, 0 failed) and the walkthrough (1,271 checks, 0 failed, 0 console errors, 399 screenshots (the same checks as the round 9 merge)). One review probe printed part of one email
  address from a production export in its own tool output; it was not stored, repeated or sent anywhere.

**Left as residuals (recorded, not fixed in this round):**

| ID | What | Why it is left / guard |
| --- | --- | --- |
| RF9-1 | The FAILED ledger row a busy lock writes is appended outside the lock, so a locked `91` write at the same instant can overwrite it | The ERROR row and the ACTION REQUIRED notice still go out; for skills the "not in ledger" check names the response. Same as the hub forms since B-04 |
| RF9-2 | The tracker's multi-row refresh of `20 SKILL VALIDATION QUEUE` writes below the last row in one step; a portal row appended to `20` at that instant can be overwritten | Unchanged from live; part of P71. Single-row appends are fixed (P3C-T7) |
| RF9-3 | A renamed `22 FTO ROSTER` gives no health-check line | P3C-T8 covered `01` only |
| RF9-4 | After a portal rename, open `12 DECISION QUEUE` items keep the old name | Owner question P80 |
| RF9-5 | Other portal-owned logs (rename, roster, retire, add-FTO, settlements, imports) still write at the last row plus one | The portal's lock guards them and the tracker never writes them |
| RF9-6 | Older `START` and `CHECK_EVERYTHING` blocks still swallow their own errors; only the new rename-check blocks report a failure | Older than this release |
| RF9-7 | One of 68 historical `21` rows has a reason that the new standard would refuse (blank, from portal-2.10.1, 2026-08-31, B-06) | Historical rows are never rewritten or re-validated |
| RF9-8 | The Recent activity header still counts a spaced "ACCEPTED" under "not accepted" | Wording; the row label explains it; production has 0 |
| RF9-9 | The visible letter Â (U+00C2) is treated as a stray encoding character by every reason rule | Kept to catch broken non-breaking spaces; production has 0 |
| RF9-10 | With `20` unreadable, the Division "Decide" badge counts only the items it could read | The desk headline says "not known" |
| RF9-11 | `START` says nothing when `17 TRAINEE ARCHIVE` is missing for the registry-name check | `CHECK_EVERYTHING` says it; production has `17` |
| RF9-12 | Gendered pronouns remain in older test descriptions and synthetic test data | Text-only clean-up later; some are matched by assertions |
| RF9-13 | Both sign-off reason rules accept a reason made of blank-looking Hangul filler letters | Changing it is an approval-rule change: owner question P79; production has 0 |
| RF9-14 | A plain tracker approval on a READY skill keeps a typed "[THRESHOLD OVERRIDE]" as typed | Already recorded under PT-I6; unchanged |
| RF9-15 | The new "not in ledger" check opens all nine stored forms and reads every response of each (the hub forms too, which it does not use) on each health check and daily run (estimated 5 to 15 seconds) | Not measured live; the forms hold under 50 responses each, and a Forms error inside the check still lets `dailyChecks` complete. RELEASE-FIX.md step 4 names the timeout sign |
| RF9-16 | The tracker's reason rule has fallbacks for a runtime without Unicode patterns; they differ from the portal on rare inputs | The tracker runs on the V8 runtime (RELEASE-FIX.md asks the owner to confirm, look only) |
| RF9-17 | While only one of the two pieces is updated, the write races on `17`, `21` and `92` stay open in one direction | No mix is worse than live; RELEASE-FIX.md says to paste both the same day |
| RF9-18 | When the stranded migration refuses an OPEN row that had no REQUEST ID, a new REQUEST ID is still written to that `20` row, although the message says "Nothing written" | Same as live; the reason and decision are untouched; production has 0 OPEN rows on `20` |
| RF9-19 | If a skills form title has no stored form at all and some other stored form cannot be read and has no title on record, the check warns that the unreadable form "may be that skills form" | It cannot tell this apart from a real unreadable skills form; owner question P81; does not fire on production (9 of 9 forms stored) |
| RF9-20 | A decider's reason that itself contains the text "[migrated v20.1]" stops the migration from adding its own tag | Same as live; the reason is still counted without the tag |
| RF9-21 | A witnessed skill refused for something other than the reason (for example authority or the evidence gate) still leaves its OPEN row on `20` | Same as live; round 9b closes the reason part only |
| RF9-22 | 20 of the 22 historical `20` rows tagged "[migrated v20.1]" in 2026-08 were never recorded on `21` (now CANCELLED : CRITERIA CHANGED) and keep the tag | Historical rows are not rewritten; owner question P82 (a preview would come first) |
| RF9-23 | A request that moves off its row between the migration's two locks is listed under "Recorded/attempted" as not recorded, not under "Skipped" | Wording only; nothing is written |

---

## 4. Production actions and open policy questions

### 4.1 Production actions still required (owner actions)

No production write has been made by the repair agents. The owner released `6ca45b9` on 2026-12-05; the rest of this
register is not deployed. Each step below is for the owner or another person they name.

| # | Action | Related IDs |
| --- | --- | --- |
| 1 | The workbook was restored on 2026-12-02 (F1). On 2026-12-03 the daily job on the production tracker ran at 12:34 UTC in TEST mode, still on v20.7.1: 5 notices went to the test inbox, and the analytics and HOME counters were refreshed. No new submissions arrived since the restore, and no other tab changed its row count. Still to confirm: the runs in Executions, the Monday batch on 2026-12-07 and `monthlySnapshot` on 2027-01-01. The trigger list itself can be read only in the live editor (action 25). | OPS-1, A-R01, P3B-2 |
| 2 | Run a read-only reconciliation of each of the 9 forms' responses against the ledger and RAW tabs for responses after 2026-11-11. Confirm each form's destination link and response count (no one has checked these through the Forms API), and that the four skills-form triggers are installed. | OPS-1, A-D10, A-R02, check 14 |
| 3 | Leadership decides the delivery mode (TEST since 2026-08-13). | OPS-2 |
| 4 | Decide what happens to the twin workbook, which is out of the trash and has its own scheduled jobs: re-trash it, or remove its triggers, and keep it out of use. | OPS-3, OPS-4 |
| 5 | Human review of urgent concern `04` row 201, and of the decision-queue closures with no matching decision record (22 by the Phase 1 count; the preview lists 21). | A-D03, A-D05, A-R11 |
| 6 | Human review of the Advanced EMT cleared in Phase 4 on a Division Chief filing alone. Nothing was corrected automatically. | B-02 |
| 7 | The post-3b fixes are integrated on `claude/scems-tracker-restore-zi7ouh` at `6ca45b9`. The rounds after Phase 3b are merged up to `b37d353`, and every delta review of them has reported. The tracker code is frozen (build `615507e8`, merged at `b37d353`). The portal follow-ups PJ32 to PJ36 are merged at `873c9ac` and reviewed (DEFECTS.md section 3.8). The code is frozen at the final commit. With with the owner's approval and the one owner item at the top of RELEASE.md (P68), paste tracker `Code.gs` (v20.8.0 build `615507e8`) and the portal one-file build (portal-2.12.0 build `b7fd621a`) from that same final commit, following RELEASE.md. Deploy the portal as a new version of the existing deployment. Page and server ship together, and both projects carry the same rules. The first accepted Skills Quick Log submission, RECORD tick on `20` or name typed on `01` after the tracker paste rebuilds the skill matrix and re-sorts the queue with no further approval (P3B-1). So run the matrix preview straight after the paste (RELEASE.md step 5), and decide the order with action 13: if the portal goes LIVE before the matrix is rebuilt, every approval needs a typed override. | all; REV3-U1, P3-D3, P26, P3B-1, TR-TR5 |
| 8 | Before the portal deploy, follow RELEASE.md step 0 and portal step 2. First copy every `PORTAL_*` script property, name and value, into the private ROLLBACK Doc; never put the values in the repository or a chat. Check whether `PORTAL_OTHER_SPREADSHEET_IDS` is set: this is the one owner item the release waits for. If it lists the old copy of the tracker (`1q7On…`), stop before the deploy and report that it does; do not change it (P68). Check that `PORTAL_MODE` reads LIVE (empty now means read-only) and that `PORTAL_MEDICAL_EMAILS` holds the Medical Director's sign-in address, consistent with the tracker's `CONFIG.MD_EMAIL` (the two are separate sources of truth). Setting either property is a change that is listed in the approval request. Confirm that `90 PERSON REGISTRY` lists the current Medical Director with ROLE "Medical Director" and ACTIVE Y, and the Division Chief of Training on an active LEADER row with exactly that title. Review every `PORTAL_*` property and `PORTAL AUDIT` for values set through B-01: report a value nobody remembers setting, and do not change or delete it unless the owner approves that change separately. Run `authorizePortalNow`, then `warmFormCache` once so the Medical Director's FILED BY prefill works. If either reports a Spreadsheet or Forms error, stop and report the line; do not follow its advice. | B-01, B-11, B-09, B-03, P3-D1, P3-D6, P3-D11, P68, ID-JI10 |
| 9 | Write the rollback steps into the release notes (RELEASE.md step 0 and "Tracker rollback"; the liveness advice points there). The Triggers check before the paste is action 25, and the next-morning check is action 27. If this same v20.8 code is pasted again after a rollback, run `restartLivenessAfterRollbackV20_8` once from the editor right after the paste, as RELEASE.md says. It writes one start row and one script property, and changes no trigger. Without it, HOME and the health check would falsely report the jobs as NOT COMPLETING. Run it only then: at any other time it delays a real warning by up to one window. Rolling a later v20.8 build back to this one needs no step (TR-TR21). | TRK-SEC, REV2-T3, P3-D13, TR-TR21 |
| 10 | **Done 2026-12-05:** the tracker project has no web-app deployment (owner's screenshot of Manage deployments). Nothing to archive. | TRK-SEC |
| 11 | Turn on verified email collection on the Training Decision Record form; try it on a copy of the form first. Since the post-3b fixes, the tracker reads that form by question title, so the new Email Address column no longer stops filings. The address counts for the Medical Director key only on the live submission (TR-TN2). Until then, the Medical Director key is matched on a typed name. | B-08, A-D06, P3-D6, Q8, TR-TN2 |
| 12 | Run `previewDecisionQueueHeaderV20_8()`. Then, with approval, run the header-only repair (row 4 only). | A-D04 / B-13 |
| 13 | Run the read-only previews `reconciliationPreviewV20_8()`, `skillShiftDateReportV20_8()` and `previewSkillMatrixRebuildV20_8()`. Decide the corrections: settlements, superseding evidence rows, re-validation with Training Division approval, phantom RECORDED rows. Approve and run the governed matrix rebuild, with a backup first. The tracker also rebuilds the matrix by itself at the first skills event after the paste (P3B-1), so decide the corrections and take the backup before the paste. | A-D05 to A-D14, A-D08, A-D09, A-D21, AC-6, P3-D3 |
| 14 | Approve the governed queue step (back up, then delete rows 99-2084 and record the moved REQUEST ID), or choose to leave the queue as it is. | B-15 / A-D13 |
| 15 | Approve the `10 TRAINING DIVISION DASH` formula edit, and optionally re-run `installRosterBoard`. Decide whether to extend the status engine's column-N SKILLS READY formula past row 44. | AC-11.dash, AC-11 |
| 16 | Restore the monthly backups for 2026-09-01, 2026-10-01 and 2026-11-01 from the Drive trash before Drive deletes them. Then verify that the monthly backup runs and logs success or failure. | OPS-5, A-D19 |
| 17 | Decide whether to backfill the one portal sign-off row with a blank reason. | B-06 |
| 18 | After the deploy, confirm the served builds. `portalPasteCheck` must print `portal-2.12.0, build b7fd621a`, and the tracker's version report and health check must print `v20.8.0 build 615507e8`. Both must equal the hashes built from the final commit `6ca45b9`. These hashes are out of date: `c891508e` and `4fb98e47` (`54f36cc`), `a7fd1620` (Phase 3), and the tracker round builds `4ba78e1b`, `22d56561`, `4de2e08e`, `64a576f4`, `beb95caf`, `93ef0ed5` and `cb155e37`. Any build code other than `615507e8` and `b7fd621a` is out of date. Before the paste, `node tools/build-tracker.js --check` and `node tools/build-one-file.js --check` on the final commit must both report up to date. The first run of the new tracker code writes one liveness start row and one script property, and that run may be the health check (TR-TR13). Also make the live checks the emulator cannot: the Drive-trash warning, the Medical Director's "Record your decision" link and prefill, the Division's "Get the Decision Record link" button, the error-message prefixes, and real phones and tablets. | AC-15, P3-D16, B-03, B-09, C-D6, PT-PJ4, TR-TR13 |
| 19 | Decide whether the repository stays public, how to handle names left in earlier commits, and schedule the name scrub of the production routing configuration, the decider fallback and the deployment documents. | HYG-2, HYG-3, OPS-6 |
| 20 | Fill in the shift supervisors on the control tab (M5:N8), or decide that the digest uses the configured shift map. | P3-D10, P38 |
| 21 | Training Division review of the production records the build cannot associate (P3B-3): the one Skills Quick Log response with a blank trainee and FTO; one trainee name that matches nothing on the master, archive or registry (three words, first seen 2026-07-08 on `02`; Phase 3b counted 1 UNMATCHED row on `02` and 1 on `12`); and the rows whose name is found only in the archive (`02` 13, `03` 13, `04` 1, `16` 5, `19` 71, `20` 34, `21` 34, `12` 13). On `19`, 107 of 358 rows have no PERSON ID. Also review the 9 Skills Quick Log responses marked HIST- RECONCILED that have no evidence on `19`; the recovery tools now list them with CHECK FIRST (TR-TR4). None of these is merged or replayed automatically. | P3-D4, A-D16, P3B-3, TR-TR4 |
| 22 | Check the tracker Apps Script project's time zone. | REV5-T2, A-D08 |
| 23 | Before running the editor-only backfill cleanup ("CLEAN BACKFILL"), run its preview and have a person review each item it would close. Since the round 8b cleanup it never closes a Medical Director item, but the closures it lists are still permanent. On the 2026-12-02 export it would close 0 items. | P3-O2, CT-T10 |
| 24 | In each live form's Responses settings, check whether any form still sends to `Form Responses 21` or `Form Responses 31` (the Trainee Handover Card layout). The tracker classifies neither tab: a submission there is logged as an error and copied nowhere, though it stays on its tab. Production `31` holds 1 response, which the portal now pairs with its `93` HANDOVER CARD row; `21` holds 0. | P3B-5, ID-JI6 |
| 25 | Before the tracker paste, open the tracker project's Triggers page and read the Function column; look, do not change anything (RELEASE.md, "Tracker triggers check"). The expected names are `dailyChecks`, `systemHeartbeat`, `weeklyRollup`, `traineeStatusCards`, `supervisorDigest`, `monthlySnapshot`, `onSheetEdit`, `onHubFormSubmit`, `onHandoverSubmitV19` and `onSkillsGridSubmitV20`. If a trigger names one of the helpers v20.8.0 makes private (listed in RELEASE.md), or any other name, stop and report the list of names. No code in the repository installs such a trigger, but one could have been added by hand. | P3B-9, TRK-SEC, TR-TR15 |
| 26 | The twin workbook (`1q7On…`) still runs its own scheduled jobs and form triggers, so a second tracker processed the same submissions. Scheduled jobs: seen at 12:10 UTC on 2026-12-03, including one BREACH notice to the test inbox. Form triggers: on its export, 171 rows of `19 SKILL EVIDENCE LOG` with a response id (August 2026) are all also on production, with 0 shared EVENT IDs, written a median of 1.8 seconds after production's; and its `18 SYSTEM LOG` has a form-trigger row on 2026-10-25, seconds after production received the one handover-card response. Whether its form triggers are still installed can be read only in the live editor (BLOCKED). Decide soon with action 4 how to stop it processing submissions: re-trash it, or remove its triggers after looking at them as in action 25. Also see action 8 and P68: since JI10 the portal leaves the twin's trainee master out if it is listed, but still reads its other tabs. | P3B-6, OPS-3, OPS-4, ID-JI2, ID-JI10, P68 |
| 27 | The morning after the tracker paste, after about 9 AM, follow RELEASE.md step 6 on `18 SYSTEM LOG`; look, do not change. **Good:** a `SCHEDULED JOB COMPLETED` row whose detail starts `dailyChecks \| by its trigger \| build 615507e8`, shortly after 7 AM. **Roll back the tracker the same day** if `dailyChecks` instead has either of these around 7 AM: a `CLOCK JOB CALL REFUSED` row whose detail says "matches no trigger of this project", "is the trigger of" or "could not be checked"; or a `SCHEDULED JOB COMPLETED` row that says "run by hand, not by its trigger". **Harmless:** a refusal whose detail says "no triggerUid"; that is a call from outside. Also expect one `SCHEDULED JOB LIVENESS STARTED` row for the build (rarely two; the earliest counts). Executions shows a refused run as Completed, so it cannot tell them apart. Check the Monday jobs after the first Monday and `monthlySnapshot` after the 1st. If HOME or the health check later shows `BLOCKER : SCHEDULED JOB NOT COMPLETING`, report the line and do not change the triggers. | TR-TR1, TR-TR13 to TR-TR16, TR-TR20, TR-TR26 |

### 4.2 Open policy questions

The conservative option is in place until each question is answered. D-1 and D-2 are already decided (D-2 answered the first question, Q1, on the Advanced EMT two-key scope). Q2 to Q8 are in the lead's decision log, and Q10 in the round-8 contract; there is no Q9.

| # | Question | What the code does now | Related IDs |
| --- | --- | --- | --- |
| Q2 | Should only the Medical Director close a "Clinical disagreement : Medical Director review" item? | Only a Medical Director filing closes it. Since the round 8b cleanup the editor-only backfill cleanup never closes one either (P3-O2) | B-10, P3-O2 |
| Q3 | Should only DECISION "Approved" or "Released" count as a release key? | Only these two count | B-02, B-08 |
| Q4 | Should the Medical Director's view show all evaluations of a trainee with a routed item, or only the one that raised it? | All of them | B-09 |
| Q5 | Should a blank or unreadable CURRENT PHASE on a two-key level require both keys, as a blank LEVEL does? | The tracker treats it as not Phase 4 and closes the item on one filing; the portal's own Phase 4 gate still refuses the release. Production has no blank CURRENT PHASE | REV5-T3 / REV6-T2 |
| Q6 | Should an Advanced EMT Phase-4 Advancement item close only on a Division Chief of Training filing? | Any role's filing closes it, including the Medical Director's alone | REV3-T7, P4 |
| Q7 | Confirm that a later "Reviewed : No Action" by the same role withdraws that role's key (the newest filing decides). | Yes | B-02, B-08 |
| Q8 | Turn on verified email collection on the Training Decision Record form, so the Medical Director key can be checked by address? | The key counts only for the Medical Director on record, matched by typed FILED BY because the form has no email column | B-08, P3-D6, P2 |
| Q10 | Should the Division key also require the filer to be the Division Chief of Training on record, once the registry is corrected? Today 0 of 9 production Division filings' FILED BY match the registry row (3 distinct values; counts only). | Unchanged: typed FILED BY and the chosen role | P3-D6, A-D06 |
| P1 | Should the delivery mode move from TEST to LIVE? This is for leadership. | TEST, reported on HOME and in the health check | OPS-2 |
| P2 | Should the Medical Director key require a verified email? (Same as Q8.) | Typed FILED BY matched to the Medical Director on record; distinct filers enforced | B-08, P3-D6 |
| P3 | Should the Medical Director get an in-portal decision or co-sign action? | Not built; the screen links to the Training Decision Record form | B-09 |
| P4 | For a one-key release (EMT, Advanced EMT), should a Division Chief filing on `16` be required? Should the tracker close the item only on that filing? | Portal: the Division user's release is the key. Tracker: any role's filing closes the item | REV3-P6, REV3-T7, Q6 |
| P5 | Should "Never evaluated" or an open urgent concern block a release? | Shown as cautions; they do not block | C-D9 |
| P6 | Which readiness states should need `[THRESHOLD OVERRIDE]`? | Since round 8, every state except READY FOR VALIDATION, including plain SIGNED OFF (P27). Since the round 8b cleanup, any non-blank SIGN-OFF counts as signed except EXPIRED, the tracker's revalidation state | REV1-P2, P3-D3, CP-P6d, CP-F3 |
| P7 | For a REQUEST ID already on the log, should the portal refuse any later decision, or record a contradicting one as SUPERSEDES the way the tracker does? | Refuses any later decision | B-07 |
| P8 | If the audit entry fails after a change, should the page show an error or a success with a warning? | An error saying the change was made | AC-6.a-c |
| P9 | Should an Advancement review for a trainee the tracker cannot find require two keys? | Yes (fails closed) | B-08 |
| P10 | When a lock-busy urgent concern is later backfilled, should the alert be sent now (and again then) or only later? | Sent now; a backfill sends it again | B-04 |
| P11 | Should the tracker's own web app be retired? | Still served, with editor-only refusals | TRK-SEC |
| P12 | Should cleared and closed trainees be excluded from the `06` engine itself? | Not done | AC-11 |
| P13 | When `12 DECISION QUEUE` cannot be read, should the portal fail closed? (The rule reads the queue by position, and the tracker fails closed; the round-4 parity probe with a queue header in the wrong layout shows the two disagree.) | It uses the wider Phase 4 window and shows a caution | B-02, REV2-P6 |
| P14 | While the page is out of date, should it hold every write, or only writes that depend on what the screen showed? | Since round 5, every write is held, but the screen and the typed text are kept | REV4-U1 |
| P15 | After a failed refresh, should the page hide the out-of-date desk, or show it with a warning? Should read-only hints say "the server is not accepting writes"? | Hides the desk; uses that wording | REV1-U3, REV1-P7 |
| P16 | Is the interface C comparison right: phase only for advance, status only for release and close? Should date-only text read as the local day everywhere in the portal? | Yes to both, as implemented | REV3-U1, B-02 |
| P17 | Should a trainee who opens their own record see the urgent-concern section, including the reporter's name and the narrative? | Yes, unchanged | C (Phase 1 policy note) |
| P18 | Should the decider fallback and the prose mentions name a role instead of a person? Should de-identification also cover git history? Should first names in the `portal-unprocessed` test fixtures that also occur in production become synthetic too? | Unchanged; employee ID replaced at HEAD | HYG-3, OPS-6 |
| P19 | Should the governed queue step be approved, or should the padding be left in place? | Appends land below the padding | B-15 |
| P20 | The urgent concern open since 2026-07-13 needs human review. | Open; nothing is closed automatically | A-D03 |
| P21 | Which registry ROLE titles mean Training Division? | Only "Division Chief of Training" on an active LEADER row; any other title grants nothing | P3-D1 |
| P22 | Registry ACTIVE: should "Inactive", "FALSE", "0" or "Left" also mean inactive, or should only "N" or "No"? Both round 8b cleanups raised this again. (Production uses only Y and N.) | "N" or "No", in any case and after NFKC and removing format and combining characters, is inactive; everything else, including a blank cell, is active. This is the same in both projects for roles and for DECIDED BY PERSON ID. The portal also reads the cell the earlier way and treats it as inactive when either reading says so; for an exact "N" or "No" the two rules agree. The Medical Director key is stricter: only blank, "y" or "yes" is active. On production, all 64 ACTIVE cells (23 on the FTO roster, 41 on the registry) read the same in every reading | P3-D1, P3-D6, AC-9, CT-T9, CP-P3, P51, TR-A3, PT-S1 |
| P23 | Should a zero-width character that is the only separator between two words of a title read as a space? | It is removed, so such a title does not match (fails closed); production has none | P3-D1 |
| P24 | One configured address is on two registry rows (a LEADER row and an FTO row with a blank ROLE). Should that person hold the FTO role, and which PERSON ID should their decisions record? | Both roles, as before; their sign-offs record the email, not a guessed PERSON ID | P3-D1, AC-9 |
| P25 | Should the 19 maintenance and recovery runners labelled WORK QUEUE stay open to the Medical Director? | Open, unchanged | P3-D12 |
| P26 | Production has 0 READY FOR VALIDATION rows, so every portal approval needs a typed override until the governed matrix rebuild runs. Should the rebuild run before the portal deploy, or after it? | The gate opens only on READY FOR VALIDATION or the override; the rebuild has not run | P3-D3, AC-6 |
| P27 | Should re-approving a skill whose matrix row is SIGNED OFF need the override? (This reverses the round-3 choice in REV2-P5, to match the tracker.) | Needs the override; 31 production rows are SIGNED OFF | P3-D3, REV1-P2 |
| P28 | When the page showed a REQUEST ID and the live queue row has none, should the portal allow the decision if the trainee and skill still match? | Refuses (stricter than rule V) | P3-D2 |
| P29 | Should `20 SKILL VALIDATION QUEUE` and `21 SKILL SIGN-OFF LOG` get an identity-tier column (a schema change)? | The tier is recorded only in `PORTAL AUDIT` | AC-9 |
| P30 | Duplicate master names: should a PROGRAM STATUS of "Inactive" mean inactive? Is reading a LEVEL disagreement as an unrecognised level the intended scope? | "Inactive" counts as active; a LEVEL disagreement needs two keys in Phase 4; a name with no single active row needs two keys and nothing counts | P3-D5 |
| P31 | The portal also reads `16 DECISIONS RAW` headers named YOUR NAME, NAME, ITEM, DECISION TYPE, DATE, TRAINEE NAME, YOUR ROLE and PHASE; the tracker reads only the production headers. Should the tracker accept them, or the portal drop them? | They differ; production uses the standard headers | P3-D6 |
| P32 | Should a FILED BY that is only a title (for example "Dr.") count as blank, for both keys? (Rule K said the Division key would not change this round.) | Blank, so not a key, in both projects | P3-D6 |
| P33 | Should the intake width guard compare the response tab's question titles instead of counting trailing answers? | Counts trailing non-blank answers, unchanged as instructed | P3-D4 |
| P34 | Should a replay of a refused response skip the alerts and queue items the ledger says were already sent? | A replay sends them again, as the urgent and lock-busy paths already do | P3-D4, B-04, P10 |
| P35 | Should a reused write id with different content count as a new write? | Counts as a repeat ("Already saved"); the key is cut to 240 characters | P3-D8 |
| P36 | Should an acknowledgement of the same finding by the same account within 15 minutes count as new if the note or days differ? | Counts as a repeat | P3-D8 |
| P37 | A supervisor whose own shift cannot be read used to see "All shifts", with every name; this was never documented. Should they see every shift, or nobody? | Nobody; the screen says to have the supervisor list fixed | P3-D10 |
| P38 | Supervisor shifts: should the digest use the configured shift map while the control tab's M5:N8 is blank? When an FTO's roster rows disagree on SHIFT, or the FTO is inactive, what is the trainee's shift? Should rule S also apply to the overdue reminder (it would start mailing supervisors)? | Digest goes to the Training Division copy; a disagreement means unknown; an inactive FTO's shift is still used; the reminder is unchanged | P3-D10 |
| P39 | Rule U note: are the closing words (closed, resolved, complete, completed, done, case closed, no action) and negations (not, never, open, opened, reopen, reopened, re-opened, pending, and words ending in n't) right, including the hyphen and apostrophe readings? The note is information only. | The lead's list. Since the round 8b cleanup both projects use one definition of a word (0 differences in 222,818 cases) | P3-D9, CT-U, CP-P4, P50 |
| P40 | When `04 URGENT CONCERNS RAW` has no RESOLUTION column, is a note (every concern treated as open) the right severity? | A note; every concern is open | P3-D9 |
| P41 | Invisible characters. ACTIVE cells: since the post-3b fixes, both projects read an ACTIVE cell after NFKC normalisation and after removing every format and combining character, so U+200E, U+200F, U+180E, U+2063, U+034F and a fullwidth "N" no longer keep a role. One ACTIVE gap is left: "N" followed by U+0301 composes to a single accented letter and reads active, the same in both projects. Elsewhere the set is unchanged: U+200B to U+200D, U+2060, U+FEFF, U+00C2 and U+00AD are removed when a PROGRAM STATUS is read for the write guard, from a sign-off reason and (tracker) from a queue item's Medical Director words. Two gaps remain there. (1) Name normalisation in both projects still keeps U+2060 and U+00AD and does not remove U+200E or U+200F, so two FILED BY values that differ only by one of them count as two people. (2) A PROGRAM STATUS reading "Closed" with U+200E, U+200F, U+2061 to U+2064, U+034F, U+180E, U+061C, U+FE00 or U+2028 inside is not in doubt, so a release, close or advance goes ahead. Should these be removed everywhere? | As described, in both projects; production has none of these characters in the cells checked | P3-D14, P3-D5, REV5-T4 / REV5-P3, REV5-T1, CT-F10, TR-A3, PT-S1 |
| P42 | Medical Director key details: when the form has an email column the email alone decides; any active Medical Director row matches, so an acting Medical Director counts; the newest Medical Director filing by someone not on record leaves no key, and an older valid one is not used; the FILED BY prefill is offered only when exactly one active Medical Director is on the registry; the distinct-filers rule also compares the title-stripped name and a shared verified email; a readable registry name column is needed even when the email decides. Confirm. | As described | P3-D6 |
| P43 | Archived list: one entry per person (newest row); opening an archived record writes the usual "RECORD OPENED" audit line; the Medical Director gets no archive list. Confirm. | As described | A-D16 |
| P44 | Should the override button appear on every not-ready skill, or only where the counts meet the bars? Should a same-name matrix row with a different SKILL ID ever be used for the gate? | Only where counts meet the bars; never | P3-D3 |
| P45 | Catch-up and replay validate a response against today's roster, level and catalog, and stamp today's TIMESTAMP. Is that acceptable for future recoveries? | As described | P3-D4 |
| P46 | Release-key edges the rule leaves open: a Raised cell holding only a time (read as 1899), an unreadable TIMESTAMP on the newest "Reviewed : No Action", a queue DECISION cell holding only an invisible character. Each leans toward failing open. | As rule v3 states | REV5-T4 / REV5-P3 |
| P47 | Text typed on a coaching note's own sheet while the note is sending is discarded; the same text is kept if the FTO steps away first. Keep this? | Discarded | REV5-U2 / REV6-U3 / REV7-U2 |
| P48 | Smaller choices to confirm: the first page load starts read-only until the role is known; supervisors see a count of trainees with no recorded shift but no names; two active master rows of one name are reported to the Training Division copy with the reason (in the digest, and since the round 8b cleanup for status cards). | As described | P3-D17, P3-D10, CT-T6 |
| P49 | Should the Training Division be told how many master or roster rows have a name made only of spaces or invisible characters? | Such rows are left out of every list without notice | P3-D14 |
| P50 | Rule U note: a quoted 'not' (for example "Closed 'not' sure") is one word with its apostrophes, so it is not a negation, and the note "Marked closed, but no resolution is recorded" shows. Is that intended? Both cleanups asked. The note is information only. | The note shows, in both projects (the tracker at `8f5ad76` stripped edge apostrophes and did not show it) | P3-D9, CT-U, CP-P4, P39 |
| P51 | FTO roster ACTIVE: the tracker reads only "N" or "No" as inactive, and a blank cell as active. The portal's roster reader also treats words such as "Inactive", "Retired", "False", "0", "X" and "Left" as inactive (access refused); it too reads a blank as active. Which list should both projects use, and should a blank roster ACTIVE stay active? | The projects differ for those words; production's roster holds 22 Y and 1 N, with no blanks (counts only) | CT-T9, CP-P8b, P22 |
| P52 | Should VALIDATION RESULT be compared as written, so that "ACCEPTED" with spaces around it does not count, as in the tracker? (The cleanup instruction for P9 said trimmed.) | As written, in both projects; production has 109 exact values and 0 that match only after trimming | P3-O1, CP-P9 / CP-P10 |
| P53 | The Division's "Sync matrix from evidence" now writes the counts the tracker's governed rebuild would write. On production, counts that rested on blank-result or LEGACY IMPORT rows, a blank OUTCOME or STAGE, a skill-name match or TIMESTAMP dates move to the tracker's values wherever at least one ACCEPTED successful row remains. Is it acceptable that a Division user can do this before the governed rebuild? Smaller choices left as they are: the sync keeps the old LAST DATE where the tracker would blank it, and writes into every matrix row with the key, duplicate rows included. | A Division user can run it; a row with no ACCEPTED successful row is left as it is and reported; a log missing a column the count reads makes it write nothing | P3-O1, CP-P9 / CP-P10, AC-6, P26 |
| P54 | The tracker's overdue reminder still mails the shift supervisor and the TCO (and sets the snooze date) for a trainee whose PROGRAM STATUS is in doubt. Should it be held like the writers that record decisions and evidence? | Not held: it is a reminder, not a record. Holding it is a one-line change | CT-F1, CT-T8c |
| P55 | The intake writers are not held for a name whose PROGRAM STATUS is in doubt, by design: evaluation flags still add decision-queue items, a filing that is not a release still closes its queue item, raw form rows are still mirrored, and skill-queue and matrix rows are still rebuilt, as for a closed trainee. Holding them would lose filings. Confirm. | Not held | CT-F1 |
| P56 | On the RECORD checkbox of `20 SKILL VALIDATION QUEUE`, the Chief and Assistant Chief (COMMAND) may record permanent skill sign-off decisions, alongside the Training Division and the Medical Director. This is the deployed line's behaviour (`a0d3996`); the action matrix does not list it either way. Should COMMAND keep it? | Kept; since the post-3b fix every grant and refusal on that path is written to `93 ACCESS LOG` | Phase 3b check 2, TR-A1 |
| P57 | The portal records its own grants and refusals in `PORTAL AUDIT`, not in the tracker's `93 ACCESS LOG`. Should the portal also write to `93`? | `PORTAL AUDIT` only | Phase 3b check 2 |
| P58 | A visitor whose Google account gives no address gets an empty error code: the page shows the "not set up" screen and every write is refused. Should the message name the cause? Cosmetic. | Empty code; writes refused. The same holds when the portal points at a book that is not the tracker (ID-PR1) | Phase 3b check 2, P3-D17, ID-PR1 |
| P59 | In LIVE mode the portal appends one `PORTAL AUDIT` row when someone opens a record ("RECORD OPENED") or pulls a report ("REPORT PULLED"). This access log is deliberate and older than 2.12.0, but it is a workbook write on a read. Keep it? | Kept; PRODUCTION mode writes nothing | Phase 3b (verifier v6) |
| P60 | Screen loads cache form links in script properties, also in PRODUCTION mode (no workbook write). Keep caching successful lookups? | Successes are cached; a failure is no longer stored as empty and is tried again after ten minutes | Phase 3b (verifier v6), ID-I5, ID-N3 |
| P61 | Closing a trainee in the tracker (CLOSE TRAINEE) now leaves the trainee's clinical-disagreement items open, as the portal's close already did; every other item closes as before. Confirm. | As described; a WARN row names each item left open | Phase 3b check 10, TR-TN3, TR-TR6, Q2 |
| P62 | The matrix states "SIGNED OFF - REVIEW REQUIRED" and "LEGACY SIGN-OFF REVIEW REQUIRED" are on the tracker's hold list, so the tracker's `23 TRAINEE SKILLS` views show them as ON HOLD, while the portal's record counts them as signed. Which is right? | The two projects differ until answered; production has 0 rows in either state | TR-TN6 |
| P63 | Form-link lookups that failed before this release were cached as empty, and page loads still honour them. RELEASE.md runs `warmFormCache` once after the paste, which reads every form again. Should page loads also re-check those old empty entries? | Honoured on page load; `warmFormCache` reads them again | ID-I5 |
| P64 | The Settle list counts a second write of the same response only when it is more than 1 second after the first or repeats an EVENT ID; a group with an undated row is raised. Is 1 second the right window? | 1 second; production batches span at most 21 ms | ID-I7, ID-L2, ID-JI7 |
| P65 | Forged clock calls: every forged call to a scheduled job's function writes one `93 ACCESS LOG` row, and `18 SYSTEM LOG` gets at most one WARN per job per 10 minutes. The tracker's web app exposes every public function to the page's script interface. Is one `93` row per forged call acceptable, or should the tracker web app be retired or restricted (action 10, P11)? | One `93` row per call; `18` de-duplicated per job for 10 minutes | TR-TR1, TRK-SEC, P11 |
| P66 | A clinical-disagreement item stays open when the Medical Director on record cannot file it, for example when no active Medical Director row is on `90 PERSON REGISTRY`, and the daily BREACH mail continues. How should such an item be settled? Note: the portal's own form-choice sync now keeps that name on the Decision Record too, by the tracker's rule (PT-PJ12, PT-PJ18, PT-PJ20, PT-PJ25) | No new closing route; a hand closure is listed as unbacked by the reconciliation preview; production has 0 such items | TR-TR18, PT-PJ12, PT-PJ18 |
| P67 | A trainee whose only master row is in another listed book: advance, close and release refuse ("bring them onto this tracker"), but a skill sign-off, a coaching note and a finding acknowledgement are accepted and written to this book. Should those three also refuse until the trainee is on this tracker's master? | Accepted, unchanged (existing behaviour). Production: 0 such names, with or without the old copy listed (after JI10) | joint identity review, ID-JI10, P68 |
| P68 | Should `PORTAL_OTHER_SPREADSHEET_IDS` list only books still in use? If it lists the old copy of the tracker (`1q7On…`), the portal also reads that copy. That copy has had no form data since 2026-08-13 and still runs its own jobs. On the 2026-12-02 exports it added 3 current-trainee names (7 instead of 4): trainees cleared on the old copy and archived on the live tracker. Since JI10 to JI20 the portal leaves out another book's trainee master when its status column does not line up, with a warning that says what to do, so the list stays at 4. The old copy's other tabs are still read for display: with it listed, the Division's staged list shows 6 entries from its `20` for the 3 archived names. | **Answered 2026-12-05:** the owner checked before the deploy; the old copy is not listed. Fails closed (JI10 to JI20) in any case. Recommended: list only books still in use | ID-JI10, ID-JI12 to ID-JI20, P67, P3B-6 |
| P69 | "Record pending decisions" on the tracker (run from the script editor only) records every complete OPEN draft its read saw under the account that runs it, even when the draft's DECIDED BY was typed by another decider: DECIDED BY reads "<runner> (typed: <other>)" and DECIDED BY PERSON ID is the runner's (identity rule TR3). TR40 narrows this to drafts the run actually read; it does not widen it. Should the runner skip drafts whose typed DECIDED BY names someone else? | Recorded under the runner, unchanged. Production `20 SKILL VALIDATION QUEUE`: 0 OPEN rows | TR40 review RV40-I1 |
| P70 | A trainee name that really contains the letter "Â" (for example a Portuguese name) is offered on the forms without that letter. The tracker has done this since v20.7.1, and the portal does the same since PJ27, so both offer one spelling. Records still join to the right person. Should both projects remove "Â" only where a no-break space follows it (the usual copy-paste fault)? That is a joint change to the name rule in both projects. | Removed everywhere, in both projects. Production has 0 names with this letter (counts only) | PT-PJ27, residual RP-8 (DEFECTS.md 3.8) |
| P71 | The tracker re-sorts `20 SKILL VALIDATION QUEUE` after decisions and skills submissions. The portal is a separate script and cannot share the tracker's lock, so a sort landing in the instant between the portal's read and its write can still move rows under it. PJ31 narrows this to that instant: the portal finds the request again by REQUEST ID and says plainly when the queue row was not closed. The full fix is to stop physically sorting tab 20 and use a filter view for the ordering. Should the tracker stop re-sorting tab 20? | Sorting unchanged. Production has used the portal sign-off path once (1 of 68 sign-offs) | RVTR6-LOCKS-3, RVPJ31-4, PT-PJ31, TR-TR34 |
| P72 | The portal runs as the owner ("Execute as: Me") with access for anyone with a Google account. In that set-up Google gives the portal an empty address for every visitor whose personal account is not the owner's, so the portal grants nothing and shows "Google is not telling this portal which account you are signed in with" (by design: a guessed identity could hand out every record). `PORTAL AUDIT` names one account in 50 rows. Choices: (a) keep the portal for the owner only, and others keep using the forms; (b) run the portal from a Google Workspace account in the same domain as its users (only that domain's accounts would be named); (c) add a separate sign-in step that confirms each visitor's Google account without sharing the tracker (new code, a design change for the owner to approve, tried in staging first); (d) "Execute as: User accessing the web app" is not recommended: every user would need direct access to the tracker spreadsheet, which shows every record. Which way? | Unchanged: in practice only the owner is named. Not yet confirmed live: the Medical Director's first visit confirms or rules it out | P3C-ID1, checks 2, 7 and 8 |
| P73 | A trainee close or release made in the tracker records no reason, while the portal's close and release require one and record who and why. Should the tracker's close also ask for a typed reason? (P3C-T3 fixes which trainee is closed; it does not add a reason.) | No reason asked in the tracker, unchanged | P3C-T3, Phase 3c check 9 |
