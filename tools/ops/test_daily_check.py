#!/usr/bin/env python3
"""Self-test for tools/ops/daily_check.py on small synthetic workbooks (no real data).
usage: python3 -I tools/ops/test_daily_check.py"""
import os, sys, subprocess, tempfile, datetime
import openpyxl

HERE = os.path.dirname(os.path.abspath(__file__))
D = datetime.datetime


def book(rows, path, home=''):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = '18 SYSTEM LOG'
    for _ in range(3):
        ws.append([None])
    ws.append(['TIMESTAMP', 'SEVERITY', 'EVENT', 'DETAIL', 'EXECUTED BY'])
    for r in rows:
        ws.append(r)
    h = wb.create_sheet('HOME')
    h.append([home])
    wb.save(path)


def verdict(path, day, *extra):
    out = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'daily_check.py'), path, '--date', day] + list(extra),
                         capture_output=True, text=True).stdout
    return out.strip().splitlines()[-1].replace('VERDICT: ', ''), out


CASES = [
    ('good run', [[D(2026, 12, 6, 7, 34), 'INFO', 'SCHEDULED JOB COMPLETED', 'dailyChecks | by its trigger | build 615507e8', 'x@example.invalid']], '', 'OK'),
    ('refused as not this project', [[D(2026, 12, 6, 7, 34), 'WARN', 'CLOCK JOB CALL REFUSED', 'dailyChecks : triggerUid matches no trigger of this project', '']], '', 'ROLL BACK TRACKER'),
    ('run by hand', [[D(2026, 12, 6, 7, 34), 'INFO', 'SCHEDULED JOB COMPLETED', 'dailyChecks | run by hand, not by its trigger | build 615507e8', '']], '', 'ROLL BACK TRACKER'),
    ('no row yet', [[D(2026, 12, 5, 7, 34), 'INFO', 'SCHEDULED JOB COMPLETED', 'dailyChecks | by its trigger | build 615507e8', '']], '', 'WATCH'),
    ('outside call only plus good run', [[D(2026, 12, 6, 7, 30), 'WARN', 'CLOCK JOB CALL REFUSED', 'dailyChecks : no triggerUid', ''],
                                         [D(2026, 12, 6, 7, 34), 'INFO', 'SCHEDULED JOB COMPLETED', 'dailyChecks | by its trigger | build 615507e8', '']], '', 'OK'),
    ('HOME blocker', [[D(2026, 12, 6, 7, 34), 'INFO', 'SCHEDULED JOB COMPLETED', 'dailyChecks | by its trigger | build 615507e8', '']], 'BLOCKER : SCHEDULED JOB NOT COMPLETING', 'WATCH'),
    ('skills ledger check not made', [[D(2026, 12, 6, 7, 34), 'INFO', 'SCHEDULED JOB COMPLETED', 'dailyChecks | by its trigger | build 615507e8', ''],
                                      [D(2026, 12, 6, 7, 34), 'WARN', 'SKILLS LEDGER CHECK NOT MADE', '1 skills form(s) could not be checked', '']], '', 'WATCH'),
    ('Monday without weekly jobs', [[D(2026, 12, 7, 7, 34), 'INFO', 'SCHEDULED JOB COMPLETED', 'dailyChecks | by its trigger | build 615507e8', '']], '', 'WATCH'),
]

fails = 0
with tempfile.TemporaryDirectory() as tmp:
    for name, rows, home, want in CASES:
        p = os.path.join(tmp, 'b.xlsx')
        book(rows, p, home)
        day = rows[-1][0].date().isoformat() if name != 'no row yet' else '2026-12-06'
        got, out = verdict(p, day)
        ok = got == want and '@example.invalid' not in out
        fails += not ok
        print(('PASS' if ok else 'FAIL'), name, '->', got)
print('%d passed, %d failed' % (len(CASES) - fails, fails))
sys.exit(1 if fails else 0)
