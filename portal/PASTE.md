# Paste this into Apps Script

> **Release 2.12.0 is not approved yet.** Do not paste it until the owner has approved the release in
> [`docs/restoration-2026-12/RELEASE.md`](../docs/restoration-2026-12/RELEASE.md). That file has the full
> steps, the checks to make before you start, and rollback. This page is the short version.

**File:** [`portal/SCEMS_PORTAL_ONE_FILE.gs`](./SCEMS_PORTAL_ONE_FILE.gs)

**Version:** `portal-2.12.0`, build `b7fd621a`. Both appear near the end of the file, and `portalPasteCheck`
prints them after a paste.

## From GitHub

1. Open this repository on GitHub, switch to the approved commit `6ca45b9`
   (paste it into the branch/tag box, or append `/blob/6ca45b9/portal/SCEMS_PORTAL_ONE_FILE.gs`
   to the repository's address), and open `portal/SCEMS_PORTAL_ONE_FILE.gs`.
2. Click **Raw** → select all → copy.
3. In the portal Apps Script `Code.gs`: select all → paste → Save.
4. Deploy → **Manage deployments** → Edit the active deployment → Version: **New version** → Deploy.
   Never use "New deployment": it creates a different URL and breaks the QR codes.

## After paste

- Run `portalPasteCheck`. It should print `The paste is complete. portal-2.12.0, build b7fd621a ...`.
- Run `warmFormCache` once. It reads the forms and changes none of them. It saves each form's address and fields in
  the portal's script properties (`PORTAL_FORM_URL_…` and `PORTAL_FORM_FIELDS_…`), and lets the Medical Director's
  decision link prefill FILED BY.
- Check that the `PORTAL_MODE` script property reads `LIVE`. In 2.12.0 an empty mode means read-only.
- Reload any portal tab that was open before the deploy. Until it is reloaded, an approve or return from that tab is
  refused with "Reload the page and try again. Nothing was written."

## What changed in 2.12.0 that people will notice

- **Skill approvals.** These need READY FOR VALIDATION on the matrix, or a typed override reason of at least 8
  letters or digits. The reason is stored with `[THRESHOLD OVERRIDE]` in front of it. Counts alone no longer open
  the gate (documented rule R8).
- **Repeats and stale screens.**
  - A double tap or a repeat saves once and shows "Already saved".
  - If the record changed after the screen opened, nothing is written and the page says so.
- **Medical Director.** The screen shows the decisions routed to them, and the open urgent concerns.
- **Supervisors.** They see trainees on their own shift. Trainees with no known shift are counted, and are named only
  to the Training Division.
- **Problems are reported.** An unreadable or trashed tracker is reported as an error, never as zeros.

## PDF reports (since 2.11.0)

Trainee **Print / save PDF** uses county letterhead, a status strip, and Field Training type. Same print dialog → Save as PDF.

## Short portal address (since 2.11.0)

Hand the crew a short link, not the long `/macros/s/…` URL:

1. Deploy the web app; copy the deployment URL.
2. Embed that URL on the Sites Hub (or a county redirect):  
   `https://sites.google.com/view/scemsfieldtraininghub/home`
3. In the portal editor, run:

```
setPortalShortAddress("https://sites.google.com/view/scemsfieldtraininghub/home")
```

4. `portalAddress()` shows what to give people. Division **Menu** can copy the same link.

## Faster load (since 2.10.0)

Division **Decide / Moves / People** open from master + queue only. Inbox (forms waiting, Settle) and a trainee’s skills/forms load **after** the desk is up — that is intentional so first paint is not stuck on FormApp.

## Monday emails (tracker, not portal)

Weekly trainee cards, the roll-up and supervisor digests are sent by the **tracker** Apps Script project. Delivery
mode is **TEST** (since 2026-08-13): those emails go to the test inbox.

- Switching to live mail (`goLive` in the tracker) is an **owner decision**. It is **not** part of the 2.12.0 / v20.8.0
  release.
- Do not run `goLive`, `installTriggers` or `repairAllTriggersNow` as part of a paste. The scheduled jobs keep their
  names across a paste and do not need reinstalling.
- Portal `goLive()` is different: it only opens the desk for writing. It is the same as setting `PORTAL_MODE` to `LIVE`.

Only **Active** trainees get status cards. Use **End training / close** on a trainee record (or Clear for the truck) so Cleared / Closed people leave the Monday list.

## Division Home (tabs)

- **Decide** — sign-off queue + ready for the truck  
- **Moves** — need a look / holding  
- **People** — open any trainee  
- **Inbox** — forms waiting + Settle + file something (loads after first paint)  
- **Menu** — portal link, add trainee, add FTO, sync matrix, refresh queue, released reports
