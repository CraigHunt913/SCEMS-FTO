#!/usr/bin/env python3
"""Read-only daily health check of the live tracker, from an .xlsx export of the workbook.

usage: python3 -I tools/ops/daily_check.py <export.xlsx> [--date YYYY-MM-DD] [--build 615507e8]

It reads the export only and prints system event names, counts and verdicts. It never prints names,
email addresses or narratives (any address that appears in a printed line is masked).

Verdict (last line):
  OK                  dailyChecks completed by its own trigger on the given date, under the given build.
  WATCH               something to look at (no completion row yet, errors, a job not seen when due).
  ROLL BACK TRACKER   RELEASE.md step 6: dailyChecks was refused as not this project's trigger, or ran
                      "by hand, not by its trigger", or a v20.7.1 stamp reappears after the release.
"""
import sys, re, datetime, collections

EMAIL = re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}')
BAD_REFUSALS = ('matches no trigger of this project', 'is the trigger of', 'could not be checked')
WEEKLY = ('systemHeartbeat', 'weeklyRollup', 'traineeStatusCards', 'supervisorDigest')
INTAKE = re.compile(r'^(02 |03 |04 |12 |16 |19 |Form Responses)')


def mask(s):
    return EMAIL.sub('<email>', str(s))


def main(argv):
    import openpyxl
    path = argv[1]
    day = None
    build = '615507e8'
    if '--date' in argv:
        day = datetime.date.fromisoformat(argv[argv.index('--date') + 1])
    if '--build' in argv:
        build = argv[argv.index('--build') + 1]
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    names = wb.sheetnames
    out = []
    say = out.append

    log = list(wb['18 SYSTEM LOG'].iter_rows(values_only=True)) if '18 SYSTEM LOG' in names else []
    hdr = next((i for i, r in enumerate(log[:10]) if r and str(r[0]).strip().upper() == 'TIMESTAMP'), None)
    rows = [r for r in log[(hdr + 1 if hdr is not None else 0):] if r and isinstance(r[0], datetime.datetime)]
    if day is None:
        day = max(r[0] for r in rows).date() if rows else datetime.date.today()
    say('DAILY CHECK for %s (build %s), from %d system log rows' % (day, build, len(rows)))

    def ev(r): return str(r[2] or '').strip()
    def de(r): return str(r[3] or '')
    today = [r for r in rows if r[0].date() == day]

    verdict = 'OK'
    def worse(v):
        nonlocal verdict
        order = ['OK', 'WATCH', 'ROLL BACK TRACKER']
        if order.index(v) > order.index(verdict):
            verdict = v

    # 1. dailyChecks on the day
    good = [r for r in today if ev(r) == 'SCHEDULED JOB COMPLETED' and de(r).startswith('dailyChecks | by its trigger | build ' + build)]
    byhand = [r for r in today if ev(r) == 'SCHEDULED JOB COMPLETED' and de(r).startswith('dailyChecks') and 'run by hand, not by its trigger' in de(r)]
    refused = [r for r in today if ev(r) == 'CLOCK JOB CALL REFUSED' and 'dailyChecks' in de(r)]
    bad_ref = [r for r in refused if any(p in de(r) for p in BAD_REFUSALS)]
    harmless = [r for r in refused if 'no triggerUid' in de(r)]
    if good:
        say('dailyChecks: COMPLETED by its trigger at %s' % good[0][0].strftime('%H:%M'))
    if byhand:
        say('dailyChecks: completed "run by hand, not by its trigger" at %s' % byhand[0][0].strftime('%H:%M'))
        worse('ROLL BACK TRACKER')
    if bad_ref:
        say('dailyChecks: CLOCK JOB CALL REFUSED (%s) at %s' % (
            next(p for p in BAD_REFUSALS if p in de(bad_ref[0])), bad_ref[0][0].strftime('%H:%M')))
        worse('ROLL BACK TRACKER')
    if harmless:
        say('outside call refused as designed ("no triggerUid"): %d' % len(harmless))
    if not (good or byhand or bad_ref):
        say('dailyChecks: no completion row on this date')
        worse('WATCH')

    # 2. weekly jobs on Mondays, monthly snapshot on the 1st: latest completion of each
    for job in WEEKLY + ('monthlySnapshot',):
        last = [r for r in rows if ev(r) == 'SCHEDULED JOB COMPLETED' and de(r).startswith(job + ' |')]
        if last:
            r = last[-1]
            how = 'by its trigger' if (' | by its trigger | build ' + build) in de(r) else mask(de(r).split('|')[1].strip() if '|' in de(r) else '?')
            say('%s: last completed %s (%s)' % (job, r[0].strftime('%Y-%m-%d %H:%M'), how))
        due = (job in WEEKLY and day.weekday() == 0) or (job == 'monthlySnapshot' and day.day == 1)
        if due and not any(r[0].date() == day for r in last):
            say('%s: due today, no completion row yet' % job)
            worse('WATCH')

    # 3. liveness warnings, errors and blockers on the day (event names only)
    home = wb['HOME'] if 'HOME' in names else None
    if home is not None:
        flagged = any('SCHEDULED JOB NOT COMPLETING' in str(c) for row in home.iter_rows(values_only=True) for c in row if c)
        if flagged:
            say('HOME shows "SCHEDULED JOB NOT COMPLETING"')
            worse('WATCH')
    sev = collections.Counter((str(r[1]), ev(r)) for r in today if str(r[1]) in ('ERROR', 'BLOCKER'))
    for (s, e), n in sorted(sev.items()):
        say('%s %s x%d' % (s, e, n))
        worse('WATCH')
    notmade = sum(1 for r in today if ev(r) == 'SKILLS LEDGER CHECK NOT MADE')
    if notmade:
        say('WARN SKILLS LEDGER CHECK NOT MADE x%d (a skills form or the ledger could not be read for the not-in-ledger check)' % notmade)
        worse('WATCH')

    # 4. version stamps after the release: an old stamp means the old code ran again
    old = [r for r in today if 'v20.7.1' in de(r)]
    if old:
        say('rows stamped v20.7.1 today: %d (the old tracker code ran)' % len(old))
        worse('ROLL BACK TRACKER' if not good else 'WATCH')

    # 5. mail delivery mode and intake
    mails = collections.Counter(ev(r) for r in today if ev(r) in ('MAIL ROUTED TO TEST INBOX', 'MAIL SENT'))
    say('mail today: %s' % (dict(mails) or 'none'))
    say('forms processed today: %d' % sum(1 for r in today if ev(r) == 'FORM PROCESSED'))
    newest = None
    for t in names:
        if INTAKE.match(t):
            for r in wb[t].iter_rows(values_only=True):
                for c in r[:3]:
                    if isinstance(c, datetime.datetime) and c.year >= 2026 and (newest is None or c > newest):
                        newest = c
    say('newest form submission in the workbook: %s' % (newest.strftime('%Y-%m-%d %H:%M') if newest else 'none'))

    # 6. portal use and the sign-off queue
    if 'PORTAL AUDIT' in names:
        st = collections.Counter(m for r in wb['PORTAL AUDIT'].iter_rows(values_only=True) for c in r if c is not None
                                 for m in re.findall(r'portal-\d+\.\d+\.\d+', str(c)))
        say('portal audit rows by version: %s' % dict(st))
    if '20 SKILL VALIDATION QUEUE' in names:
        q = list(wb['20 SKILL VALIDATION QUEUE'].iter_rows(values_only=True))
        h = next((i for i, r in enumerate(q[:8]) if r and 'REQUEST ID' in [str(c).strip().upper() for c in r if c]), None)
        if h is not None:
            cols = [str(c).strip().upper() if c else '' for c in q[h]]
            qi = cols.index('REQUEST ID')
            si = next((k for k, v in enumerate(cols) if v in ('RECORD STATUS', 'STATUS')), None)
            body = [r for r in q[h + 1:] if r and r[qi] not in (None, '')]
            dup = sum(1 for v in collections.Counter(str(r[qi]).strip() for r in body).values() if v > 1)
            openn = sum(1 for r in body if si is not None and str(r[si] or '').strip().upper() == 'OPEN')
            say('queue 20: %d requests, %d OPEN, %d duplicate REQUEST IDs' % (len(body), openn, dup))
            if dup:
                worse('WATCH')

    for line in out:
        print(mask(line))
    print('VERDICT: ' + verdict)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
