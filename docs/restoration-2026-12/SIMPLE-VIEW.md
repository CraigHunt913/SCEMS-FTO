# Simple view: fewer tabs in the tracker (proposal, 2026-12-05)

Status: **PROPOSED, NOT APPLIED.** The owner decides; the owner does it by hand. Nothing is deleted, renamed, emptied
or moved between workbooks. It changes only which tabs show in the tab bar, and every step can be undone.

**Why.** The tracker has 59 tabs and 23 show in the bar (read-only export of 2026-12-05 16:20 UTC). People use five of
them most days. The owner said the tracker had become "too complex and complicated, messy, a lot of tabs and rows".

**How it was checked.** One agent mapped how the code uses every tab (reads, writes, what opens or re-shows a tab);
one mapped what people use each tab for; one wrote this plan; a safety skeptic and a usability skeptic then tried to
break it. Both verdicts: safe with changes. Their changes are folded in below.

## The five tabs that stay

| Position | Tab | Why it stays |
| --- | --- | --- |
| 1 | TRAINEES | One row per trainee. Its Open file and Release ticks only work while it shows. The SCEMS menu item "Trainees — start here" always puts it first. |
| 2 | HOME | The four numbers, the action list and the status line checked after a release. |
| 3 | 01 TRAINEE MASTER | The record people correct by hand; typing a new name in column A only works while it shows. |
| 4 | 20 SKILL VALIDATION QUEUE | Skills are still signed off here (DECISION and the RECORD tick) for almost every sign-off so far. |
| 5 | 13 AUDIT - EXCEPTION LOG | Flags are worked here; HOME sends people here for each FLAG. |

After hiding, these five are already in this order; nothing needs moving.

## The 18 tabs to hide (by hand, no code release)

PORTAL SETTLEMENTS, PORTAL COACHING, PORTAL ACKNOWLEDGEMENTS, 00 README - CONTROL, 05 SKILLS PROGRESS,
12 DECISION QUEUE, 22 FTO ROSTER, 02 FTO SHIFT EVAL RAW, 19 SKILL EVIDENCE LOG, 21 SKILL SIGN-OFF LOG,
Form Responses 34, 31, 24, 23, 7, 1, 2 and 3.

Steps (owner, in a browser on a computer):
1. Before hiding `00 README - CONTROL`, bookmark the Decision Record form link it holds (row 25). The portal's copy of
   that link works only for the owner today (owner question P72).
2. For each tab above: right-click the tab name → **Hide sheet**. Never Delete. If Delete is clicked by mistake, press
   Cmd+Z (Ctrl+Z) at once. Tabs scrolled off to the right are reached with the arrows at the right end of the tab bar,
   or the ☰ button at the bottom left.
3. To use a hidden tab later: View → Hidden sheets → click its name. When done: right-click → Hide sheet.

Undo exactly: View → Hidden sheets → click each of the 18 names. (SCEMS → More → Show every tab shows all 59, not
today's 23.)

## What still needs care

- **Rows are left alone.** Hiding the ~2,000 blank tick-box rows on `20` is unsafe: the next sort moves real requests
  into them and new requests would arrive out of sight. The long blank area on `20` needs a code change (DEFECTS.md
  B-15 / RT-21), decided separately.
- **TRAINEES is out of date.** It was last built on 2026-09-28 and its counts disagree with `01` and HOME. Hiding tabs
  does not refresh it. SCEMS → More → Refresh the trainee list rebuilds that view only and changes no record; that is
  a separate owner decision.
- **Do not press** "Make this spreadsheet simple", "Hide the clutter", "Full polish pass" or "My sheets look wrong —
  fix them" afterwards: they re-show four of the hidden tabs, and the last three also rewrite pages.
- **Hidden tabs drift back** when people unhide one and do not re-hide it (on 2026-08-28 nine tabs showed; today 23).
  Check the bar weekly. A future "Simple view / Show all tabs" menu item (a tracker release, with tests, review and the
  owner's approval) would make re-applying one click.
- **For anyone but the owner, the portal does not work yet** (P72). Division members who read evaluations (`02`), the
  decision queue (`12`), the roster (`22`) or skills progress (`05`) will open those with View → Hidden sheets. Ask
  them first; keep a tab showing if someone uses it weekly.
- **The urgent concern open since 2026-07-13** is closed on hidden tab `04 URGENT CONCERNS RAW` (View → Hidden sheets,
  fill RESOLUTION, DATE CLOSED and OWNER, then hide it again).
- `19` and `21` are protected so only the owner can edit them; the owner should do the hiding.
- New tabs arrive visible (a new portal log, or a Google Form relinked to a new response tab). Hide them the same way.
