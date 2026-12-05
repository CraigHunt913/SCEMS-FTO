#!/usr/bin/env node
/*
 * Playwright walk of every role on desktop, tablet and phone against the
 * local staging server (real portal code, emulated Google, synthetic data).
 *
 *   node staging/walkthrough.js --out /path/to/shots [--devices desktop,tablet,phone] [--real-clock]
 *
 * Besides every role's main journey it walks, on each device: the Medical
 * Director's decision queue against the production-shaped 12 DECISION QUEUE
 * (fixtures prod-urgent + md-decisions), the two-key release (dual-keys),
 * and the tracker book in the Drive trash / unopenable / not configured, or
 * opening but not the tracker - 01 TRAINEE MASTER renamed, or pointed at
 * another invented spreadsheet (no-master / not-tracker, Phase 3b PR1)
 * (Staging controls > Tracker book). Round 8 adds: rule U on the urgent
 * concerns (prod-urgent), rule S for shifts (prod-shift: supervisors see a
 * count, the Division the names), the Division's read-only 17 TRAINEE
 * ARCHIVE list (archive), a listed other spreadsheet in the trash /
 * unopenable / unconfirmed (other-book, POST /__staging/otherbook) on every
 * role's screen, and mayWrite false for no named role or an error (LIVE and
 * STAGING, every book state). The cleanup round adds (fixture gate-override):
 * rule G on a desk card, the decision screen and the person screen for a skill
 * the matrix does not call READY FOR VALIDATION (approval only as an
 * override, stamped [THRESHOLD OVERRIDE]; a marker-only or invisible-only
 * reason refused), rule V after Staging controls > Move queue rows changes
 * the queue under the page, and rule W "Already saved" for a reflection, a
 * coaching note and an acknowledgement sent again from a second tab. The
 * review fixes add (fixtures gate-not-ready-now, signoff-expired): a plain
 * approval prepared on a READY card whose words mention "threshold override",
 * refused as changed when the matrix stops calling the skill READY (nothing
 * written, the desk read again); an override's words kept verbatim after the
 * one marker; and a READY skill whose SIGN-OFF reads EXPIRED offered and
 * recorded as a plain approval (a revalidation). P11+ round 2 (I6R1-a): a
 * plain approval whose reason carries the [THRESHOLD OVERRIDE] marker is sent
 * and the server's answer shown: I6 while the skill is READY (the screen and
 * the reason kept), the rule V refusal once the matrix stops calling it READY
 * under the page (the desk read again). PR3 (check 7): with md-decisions the
 * Division's Decide tab lists every open 12 DECISION QUEUE item under
 * "Decisions due" (the server's count, the tracker's), with raised, due and
 * the deadline (due / overdue / breached), the items routed to the Medical
 * Director read only and labelled so, and no link while form links are off.
 * PR4: every *-no-sideways-scroll check measures each element's right edge
 * against .app's and the screen's (the page scrollWidth alone could not see
 * past 700 px, where .app clips); the check is shown to catch a 1600 px
 * block on every device, and the top bar stays on screen while a long page
 * scrolls.
 * The post-3b addendum adds (fixture
 * dup-names): rule K1 on each device - the two Kai Ferns, their officer and the A
 * supervisor see a red "Record held back" notice and nothing of either enrolment (on
 * screen, inside the width, no sideways scroll), the Training Division's person sheet
 * and record and the Medical Director's concern and record carry the "Two people, one
 * name" caution, writes keyed by the name refuse and write nothing; the re-enrolled
 * Alex Bramble's home reads their ACTIVE row and the officer on their cleared row cannot
 * open their record (I2); a 19 row's PERSON ID decides whose record holds it (I3); and
 * the Inbox Settle list leaves out a combined skills-log response while still listing
 * one written twice (I7). Phase 3c (P1, P2): with 20 SKILL VALIDATION QUEUE, then
 * 02 FTO SHIFT EVAL RAW, renamed (POST /__staging/tab), every screen that reads it
 * says so - "Not known" / "Not read", the tab and the fix - and none shows an
 * all-clear or zeros; put back, each reads as before. Checks that depend on the server side
 * of CONTRACT.md fail against a server that predates it; the report says
 * what the screen showed.
 *
 * Starts its own server on a free port with a throwaway state directory,
 * resets the sandbox before each device pass, and writes:
 *   <out>/*.png                   screenshots (deviceScaleFactor 1)
 *   <out>/walkthrough-report.json every check, dialog, console error,
 *                                 blocked external request and tripwire
 * Uses require('playwright') and the installed Chromium; installs nothing.
 * Exit code 1 if any check failed.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { fork } = require('child_process');
const { chromium, devices } = require('playwright');
const GE = require('./core/gas-emulator.js');

function argv(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  if (i < 0) return dflt;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
}
const OUT = path.resolve(String(argv('out', path.join(__dirname, '.state', 'shots'))));
const DEVICES = String(argv('devices', 'desktop,tablet,phone')).split(',');
const SANDBOX_CLOCK = argv('real-clock', false) ? '' : '2026-08-19T10:00:00-04:00';
fs.mkdirSync(OUT, { recursive: true });

const ID = {
  trainee: 'jamie.rivers@staging.invalid', trainee2: 'alex.bramble@staging.invalid',
  trainee3: 'sam.ledger@staging.invalid', fto: 'dana.whitlock@staging.invalid',
  fto2: 'marcus.vane@staging.invalid', division: 'division.lead@staging.invalid',
  supervisor: 'supervisor.a@staging.invalid', medical: 'medical.director@staging.invalid',
  supervisorb: 'supervisor.b@staging.invalid',
  traineek1: 'kai.fern.one@staging.invalid', traineek2: 'kai.fern.two@staging.invalid',
  stranger: 'stranger@staging.invalid', unnamed: ''
};

const report = { started: new Date().toISOString(), clock: SANDBOX_CLOCK || 'real', checks: [], dialogs: [],
                 console: [], external: [], popups: [], tripwires: [], screenshots: [], timings: [], notes: [] };
let CUR = { device: '', role: '', step: '' };
function check(id, pass, detail) {
  report.checks.push({ id, device: CUR.device, role: CUR.role, step: CUR.step, pass: !!pass, detail: detail || '' });
  console.log((pass ? '  PASS ' : '  FAIL ') + CUR.device + ' ' + CUR.role + ' ' + id + (detail ? ' — ' + String(detail).slice(0, 160) : ''));
}
function note(msg) { report.notes.push({ device: CUR.device, role: CUR.role, step: CUR.step, msg }); }

function startServer(stateDir) {
  return new Promise((resolve, reject) => {
    const child = fork(path.join(__dirname, 'server.js'),
      ['--port', '0', '--fresh', '--state-dir', stateDir, '--quiet'].concat(SANDBOX_CLOCK ? ['--clock', SANDBOX_CLOCK] : []),
      { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    child.on('message', m => { if (m && m.port) resolve({ child, port: m.port }); });
    child.on('exit', code => reject(new Error('server exited ' + code)));
    child.stderr.on('data', d => process.stderr.write('[server] ' + d));
  });
}

async function main() {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scems-staging-walk-'));
  let { child, port } = await startServer(stateDir);
  const BASE = 'http://127.0.0.1:' + port;
  const browser = await chromium.launch();

  const DEV = {
    desktop: { viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1 },
    tablet: Object.assign({}, devices['iPad (gen 7)'], { deviceScaleFactor: 1 }),
    phone: Object.assign({}, devices['iPhone 13'], { deviceScaleFactor: 1 })
  };
  Object.keys(DEV).forEach(k => { delete DEV[k].defaultBrowserType; });

  async function newCtx(dev) {
    const ctx = await browser.newContext(Object.assign({}, DEV[dev], { timezoneId: 'America/New_York', locale: 'en-US' }));
    await ctx.route('**/*', route => {
      const u = route.request().url();
      if (u.startsWith(BASE) || /^(data|about|blob):/.test(u)) return route.continue();
      report.external.push({ device: CUR.device, role: CUR.role, url: u });
      return route.abort();
    });
    return ctx;
  }
  async function api(ctx, p, body) {
    const r = await ctx.request.post(BASE + p, { headers: { 'x-staging': '1', 'content-type': 'application/json' },
                                                data: JSON.stringify(body || {}) });
    return r.json();
  }
  async function serverState(ctx) {
    const r = await ctx.request.get(BASE + '/__staging/state', { headers: { 'x-staging': '1' } });
    return GE.decodeState(await r.text());
  }
  function tabRows(state, name) {
    const target = state.scriptProperties.PORTAL_TARGET_SPREADSHEET_ID;
    const sd = state.books[target].sheets.find(s => s.name === name);
    if (!sd) return null;
    const headers = (sd.grid[3] || []).map(String);
    const rows = sd.grid.slice(4).filter(r => r && r.some(v => v !== '' && v != null));
    return { headers, rows, col: h => headers.indexOf(h) };
  }
  /* A step may act while a dialog is still open - the page's script is
     paused on it - e.g. to make the call that follows it fail. */
  let dialogHook = null;
  function wire(page) {
    page.on('dialog', async d => {
      report.dialogs.push({ device: CUR.device, role: CUR.role, step: CUR.step, type: d.type(), message: d.message() });
      if (dialogHook) { try { await dialogHook(d); } catch (e) { note('dialog hook: ' + e.message); } }
      try { await d.accept(); } catch (e) {}
    });
    page.on('console', m => {
      if (m.type() === 'error' || m.type() === 'warning') {
        const t = m.text();
        if (/allow-scripts and allow-same-origin/.test(t)) return;           // the harness's own sandbox notice
        if (/Failed to load resource: net::ERR_FAILED/.test(t)) return;       // blocked Google Fonts (recorded as external)
        report.console.push({ device: CUR.device, role: CUR.role, step: CUR.step, type: m.type(), text: t });
      }
    });
    page.on('pageerror', e => report.console.push({ device: CUR.device, role: CUR.role, step: CUR.step, type: 'pageerror', text: e.message }));
    page.on('popup', async pop => {
      try {
        await pop.waitForLoadState('domcontentloaded');
        await pop.waitForTimeout(400);
        const file = name('popup-' + (CUR.step || 'report'));
        await pop.screenshot({ path: file, fullPage: true });
        // U3-a: the report's own controls (Print / Save as PDF), measured.
        const controls = await pop.locator('.noprint button').evaluateAll(bs => bs.map(b => {
          const r = b.getBoundingClientRect();
          return { t: b.innerText.trim(), h: Math.round(r.height * 10) / 10, w: Math.round(r.width) };
        })).catch(() => []);
        // Joint review UI-PRE-2: does the report window scroll sideways (a phone: the skills table)?
        // Measured against the device's own width: on a phone the browser widens the layout to fit
        // what overflows (innerWidth grows with it), so innerWidth alone cannot see it.
        const width = await pop.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: window.innerWidth,
          tables: [...document.querySelectorAll('table')].map(t => Math.round(t.getBoundingClientRect().width)) })).catch(() => null);
        if (width) width.device = (pop.viewportSize() || {}).width || null;
        report.popups.push({ device: CUR.device, role: CUR.role, step: CUR.step, title: await pop.title(), file, controls, width });
        report.screenshots.push(file);
        await pop.close();
      } catch (e) { note('popup error ' + e.message); }
    });
  }
  let shotN = 0;
  function name(slug) {
    shotN++;
    return path.join(OUT, [CUR.device, CUR.role, String(shotN).padStart(3, '0'), slug].join('-')
      .replace(/[^A-Za-z0-9._-]+/g, '_') + '.png');
  }
  function F(page) { return page.frameLocator('#stg-app'); }
  function appFrame(page) { return page.frames().find(f => f.parentFrame() === page.mainFrame()); }
  async function settle(page, timeout) {
    const t0 = Date.now();
    await page.waitForFunction(() => document.documentElement.getAttribute('data-stg-loaded') === '1', null, { timeout: timeout || 20000 });
    await F(page).locator('#view').waitFor({ timeout: timeout || 20000 });
    await page.waitForFunction(() => {
      const fr = document.getElementById('stg-app');
      const d = fr && fr.contentDocument;
      if (!d) return false;
      const v = d.getElementById('view');
      if (!v) return false;
      const txt = v.innerText || '';
      const h = d.documentElement;
      return !/Opening…|Loading Field Training|Starting…/.test(txt) &&
             document.documentElement.getAttribute('data-stg-inflight') === '0' &&
             (h.getAttribute('data-stg-sent') || '0') === (h.getAttribute('data-stg-answered') || '0');
    }, null, { timeout: timeout || 20000 });
    await page.waitForTimeout(250);
    return Date.now() - t0;
  }
  /* Review PJ11: no call in flight is not enough on its own. The shell counts
     a call only when the page's message reaches it, and clears the count
     before the answer reaches the page, so straight after a click (or on a
     busy machine) it can read 0 before the call is counted or before the
     page has shown the answer. The page's own marker (gsr-shim.js) says how
     many calls it has sent and how many have been answered with their
     handler run; idle waits until those agree as well. */
  async function idle(page) {
    await page.waitForFunction(() => {
      if (document.documentElement.getAttribute('data-stg-inflight') !== '0') return false;
      const fr = document.getElementById('stg-app');
      const h = fr && fr.contentDocument && fr.contentDocument.documentElement;
      return !h || (h.getAttribute('data-stg-sent') || '0') === (h.getAttribute('data-stg-answered') || '0');
    }, null, { timeout: 20000 });
    await page.waitForTimeout(250);
  }
  /* Wait for the thing a check reads - a dialog, a line of text - for up to
     ms, then let the check read it as before. Never throws: if it does not
     come, the check fails as it always did. */
  async function waitFor(page, cond, ms) {
    const t0 = Date.now();
    for (;;) {
      let ok = false;
      try { ok = await cond(); } catch (e) {}
      if (ok || Date.now() - t0 >= (ms || 20000)) return ok;
      await page.waitForTimeout(100);
    }
  }
  /* U3 (v5): the Back control on every screen a screenshot is taken of, by
     device, so each device can check it is a 44 px target on all of them. */
  const BACKS = {};
  async function measureBacks(page) {
    const fr = appFrame(page);
    if (!fr) return;
    const got = await fr.evaluate(() => [...document.querySelectorAll('.back')]
      .filter(b => b.offsetParent !== null)
      .map(b => { const r = b.getBoundingClientRect(); return { t: b.innerText.replace(/\s+/g, ' ').trim(), w: Math.round(r.width), h: Math.round(r.height * 10) / 10 }; }))
      .catch(() => []);
    got.forEach(b => (BACKS[CUR.device] = BACKS[CUR.device] || []).push(Object.assign({ role: CUR.role, step: CUR.step }, b)));
  }
  async function shot(page, slug, full) {
    const file = name(slug);
    try { await measureBacks(page); } catch (e) {}
    if (full) {
      const h = await page.evaluate(() => {
        const d = document.getElementById('stg-app').contentDocument;
        return Math.max(d.documentElement.scrollHeight, d.body ? d.body.scrollHeight : 0);
      });
      await page.evaluate(h => {
        document.documentElement.style.setProperty('--stg-capture-h', h + 'px');
        document.documentElement.setAttribute('data-stg-capture', '1');
      }, h);
      await page.waitForTimeout(200);
      await page.screenshot({ path: file, fullPage: true });
      await page.evaluate(() => document.documentElement.removeAttribute('data-stg-capture'));
      await page.waitForTimeout(100);
    } else {
      await page.screenshot({ path: file });
    }
    report.screenshots.push(file);
    return file;
  }
  async function viewText(page) { return F(page).locator('#view').innerText(); }
  /** Nothing on the app page is wider than the screen (no sideways scroll). */
  /* No sideways scroll, and nothing cut off at the side (PR4). The page's
     scrollWidth alone could not see past 700 px wide, where .app clips its
     own overflow: content wider than the screen was cut off, not scrolled,
     and the check still passed. Now every rendered element inside .app must
     end at or before .app's right edge and the screen's; a fixed box is
     measured against the screen. Joint review UI-PR4-2: every text run too
     (its Range rects), and a box that clips its content (overflow-x hidden or
     clip: a card) must not cut any of it off (scrollWidth past clientWidth),
     and what it holds is measured against its own inner edge. Only a box
     that scrolls its content on purpose (overflow-x auto or scroll: the tab
     strip, a wide table) is measured itself, not what it holds. The first
     offender goes in the notes. */
  async function noSideways(page) {
    const bad = await sidewaysOffender(page);
    if (bad) note('sideways: ' + bad);
    return !bad;
  }
  async function sidewaysOffender(page) {
    return appFrame(page).evaluate(() => {
      const vw = window.innerWidth, sw = document.documentElement.scrollWidth;
      if (sw > vw + 1) return 'the page scrolls sideways (scrollWidth ' + sw + ' > ' + vw + ')';
      const app = document.querySelector('.app');
      if (!app) return '';
      const ar = app.getBoundingClientRect();
      if (ar.right > vw + 1) return '.app ends at ' + Math.round(ar.right) + ', past the screen (' + vw + ')';
      const name = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') +
        (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : '');
      const words = t => { const w = t.replace(/\s+/g, ' ').trim(); return w.length > 24 ? w.slice(0, 24) + '...' : w; };
      const walk = (el, limit) => {
        const visible = getComputedStyle(el).visibility !== 'hidden';
        for (const c of el.childNodes) {
          if (c.nodeType === 3) {                                  // a text run
            if (!visible || !c.textContent.trim()) continue;
            const rg = document.createRange();
            rg.selectNodeContents(c);
            for (const rr of rg.getClientRects()) {
              if (rr.width > 0 && rr.right > limit)
                return 'text "' + words(c.textContent) + '" in ' + name(el) + ' ends at ' + Math.round(rr.right) +
                  ', past ' + Math.round(limit - 1);
            }
            continue;
          }
          if (c.nodeType !== 1) continue;
          const cs = getComputedStyle(c);
          if (cs.display === 'none') continue;
          const lim = cs.position === 'fixed' ? vw + 1 : limit;
          const r = c.getBoundingClientRect();
          if ((r.width > 0 || r.height > 0) && cs.visibility !== 'hidden' && r.right > lim)
            return name(c) + ' ends at ' + Math.round(r.right) + ', past ' + Math.round(lim - 1);
          if (cs.overflowX === 'auto' || cs.overflowX === 'scroll') continue;   // scrolls on purpose
          let inner = lim;
          if (cs.overflowX !== 'visible') {                         // hidden or clip: cuts off what it holds
            if (c.scrollWidth > c.clientWidth + 1 && c.clientWidth > 0)
              return name(c) + ' cuts off its content (scrollWidth ' + c.scrollWidth + ' > clientWidth ' + c.clientWidth + ')';
            inner = Math.min(lim, r.right - (parseFloat(cs.borderRightWidth) || 0) + 1);
          }
          const bad = walk(c, inner);
          if (bad) return bad;
        }
        return '';
      };
      return walk(app, Math.min(vw, ar.right) + 1);
    });
  }
  async function openPersonByName(page, who) {
    await F(page).getByRole('tab', { name: /People/ }).click();
    await page.waitForTimeout(150);
    const opts = await F(page).locator('#pick-person option').allTextContents();
    const i = opts.findIndex(o => o.indexOf(who) === 0);
    if (i < 1) return false;
    await F(page).locator('#pick-person').selectOption({ index: i });
    await idle(page);
    return true;
  }
  async function setLatency(page, ms) {
    await page.evaluate(ms => { const s = document.getElementById('stg-latency'); s.value = String(ms); s.dispatchEvent(new Event('change')); }, ms);
  }
  async function as(ctx, page, who) {
    await api(ctx, '/__staging/identity', { email: ID[who] });
    await page.goto(BASE + '/');
    const ms = await settle(page);
    report.timings.push({ device: CUR.device, role: who, what: 'first paint after doGet+refreshV1', ms });
  }
  async function rpcIn(page, fn, args) {
    const fr = appFrame(page);
    return fr.evaluate(({ fn, args }) => new Promise(res => {
      const r = google.script.run.withSuccessHandler(v => res({ ok: true, v }))
        .withFailureHandler(e => res({ ok: false, m: e.message }));
      r[fn].apply(r, args);
    }), { fn, args });
  }
  async function step(label, fn) {
    CUR.step = label;
    try { await fn(); }
    catch (e) {
      check('step-completed:' + label, false, e.message.split('\n')[0]);
      try { await shot(arguments[2] || globalPage, 'ERROR-' + label); } catch (e2) {}
    }
  }
  let globalPage = null;

  for (const dev of DEVICES) {
    CUR = { device: dev, role: '', step: '' };
    console.log('\n=== ' + dev + ' ===');
    const ctx = await newCtx(dev);
    await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
    const page = await ctx.newPage();
    globalPage = page;
    wire(page);
    await setLatency(page, 0).catch(() => {});

    /* ------------------------------ trainee ------------------------------ */
    CUR.role = 'trainee';
    await step('loading-state', async () => {
      await api(ctx, '/__staging/identity', { email: ID.trainee });
      await page.goto(BASE + '/');
      await setLatency(page, 4000);
      await page.reload();
      await page.waitForFunction(() => document.documentElement.getAttribute('data-stg-loaded') === '1');
      await F(page).locator('.hero h1').waitFor();
      await page.waitForTimeout(600);
      const t = await viewText(page);
      check('trainee-loading-state-visible', /Opening…|Loading/.test(t), t.slice(0, 80));
      await shot(page, 'loading-opening');
      await settle(page, 30000);
      await setLatency(page, 0);
    });
    await step('home', async () => {
      await as(ctx, page, 'trainee');
      const t = await viewText(page);
      check('trainee-home-name', /Jamie Rivers/.test(t), '');
      check('trainee-home-only-own-record', !/Alex Bramble|Priya Okafor|Sam Ledger|Theo Marsh/.test(t), 'no other trainee names on the trainee home');
      check('trainee-home-waiting-on-you', /Waiting on you/i.test(t), '');
      check('trainee-home-no-raw-date-strings', !/GMT[+-]\d{4}/.test(t), (t.match(/[^\n]*GMT[+-]\d{4}[^\n]*/) || [''])[0]);
      await shot(page, 'home');
      await shot(page, 'home-full', true);
    });
    await step('record', async () => {
      await setLatency(page, 1500);
      await F(page).getByRole('button', { name: /My whole record/ }).click();
      await page.waitForTimeout(300);
      const t1 = await viewText(page);
      check('record-loading-state', /Reading the record/.test(t1), t1.slice(0, 80));
      await shot(page, 'record-loading');
      await idle(page);
      await setLatency(page, 0);
      const t = await viewText(page);
      check('record-opens', /The whole record/i.test(t) && /Jamie Rivers/.test(t), '');
      await shot(page, 'record', true);
      await F(page).getByRole('button', { name: /Back/ }).first().click();
      await page.waitForTimeout(300);
      check('record-back-returns-home', /My Line/i.test(await viewText(page)), '');
    });
    await step('ack-coaching', async () => {
      const before = await F(page).locator('button.go-btn', { hasText: 'Got it' }).count();
      const cards = await F(page).locator('button.card.act', { hasText: 'Coaching from' }).count();
      note('trainee home: ' + before + ' "Got it" buttons and ' + cards + ' coaching cards for the same unacknowledged note(s)');
      await setLatency(page, 1500);
      const st0 = await serverState(ctx);
      const audit0 = tabRows(st0, 'PORTAL AUDIT').rows.filter(r => r[1] === 'COACHING ACKNOWLEDGED').length;
      check('ack-offered-once-per-note', cards === 0 || before === 0, before + ' "Got it" + ' + cards + ' coaching cards');
      // A real thumb on a phone at end of shift: two taps.
      const ackBtn = F(page).locator('button.go-btn').filter({ hasText: /Got it|Saving/ }).first();
      await ackBtn.dblclick();
      await page.waitForTimeout(300);
      await shot(page, 'ack-in-flight');
      const btnTxt = await ackBtn.textContent().catch(() => null);
      const disabled = await ackBtn.isDisabled().catch(() => null);
      check('ack-button-shows-busy-while-saving', disabled === true && /Saving/.test(btnTxt || ''),
            'disabled=' + disabled + ' text=' + btnTxt);
      await idle(page); await idle(page); await idle(page);
      await setLatency(page, 0);
      const after = await F(page).locator('button.go-btn', { hasText: 'Got it' }).count();
      check('ack-removes-move-after-write', after === before - 1, before + ' -> ' + after);
      await shot(page, 'after-ack');
      const st = await serverState(ctx);
      const coach = tabRows(st, 'PORTAL COACHING');
      const jr = coach.rows.filter(r => r[coach.col('TRAINEE')] === 'Jamie Rivers');
      check('ack-persisted-YES', jr.every(r => r[coach.col('ACKNOWLEDGED')] === 'YES'), JSON.stringify(jr.map(r => r[coach.col('ACKNOWLEDGED')])));
      const audit1 = tabRows(st, 'PORTAL AUDIT').rows.filter(r => r[1] === 'COACHING ACKNOWLEDGED').length;
      check('double-tap-ack-writes-once', audit1 - audit0 === 1, 'audit rows added: ' + (audit1 - audit0));
    });
    await step('reflection', async () => {
      const hasFile = await F(page).locator('button.go-btn', { hasText: 'File it' }).count();
      check('reflection-move-offered', hasFile > 0, 'File it buttons: ' + hasFile);
      if (!hasFile) return;
      await F(page).locator('button.go-btn', { hasText: 'File it' }).first().click();
      await page.waitForTimeout(200);
      await shot(page, 'reflection-form');
      check('blank-reflection-submit-disabled', await F(page).locator('#send').isDisabled(), '');
      await F(page).locator('#q1').fill('   ');
      check('whitespace-reflection-submit-disabled', await F(page).locator('#send').isDisabled(), '');
      await F(page).locator('#q1').fill('');
      if (dev === 'desktop') {
        const st0 = await serverState(ctx);
        const n0 = tabRows(st0, '03 SELF-REFLECTION RAW').rows.length;
        await F(page).locator('#send').click({ force: true });   // a disabled button: the tap goes nowhere
        await idle(page);
        const t = await viewText(page);
        const st1 = await serverState(ctx);
        const n1 = tabRows(st1, '03 SELF-REFLECTION RAW').rows.length;
        check('blank-reflection-is-refused', n1 === n0, 'rows ' + n0 + ' -> ' + n1 + '; screen: ' + t.slice(0, 60).replace(/\n/g, ' '));
        await shot(page, 'blank-reflection-result');
        if (/Submitted/.test(t)) {
          await F(page).getByRole('button', { name: /Back to my record/ }).click();
          await settle(page);
          await F(page).locator('button.go-btn', { hasText: 'File it' }).first().click().catch(() => {});
          await page.waitForTimeout(200);
        }
      }
      if (await F(page).locator('#q1').count()) {
        await F(page).locator('#q1').fill('Staging test: the handover felt calmer.');
        await F(page).locator('#q2').fill('Staging test: radio report timing.');
        await F(page).locator('#q3').fill('Staging test: MIST format before keying up.');
        await setLatency(page, 1500);
        await F(page).locator('#send').click();
        await page.waitForTimeout(200);
        const sending = await F(page).locator('#send').textContent().catch(() => '');
        check('reflection-shows-sending-state', /Sending/.test(sending || ''), sending);
        await shot(page, 'reflection-sending');
        await idle(page);
        await setLatency(page, 0);
        const t = await viewText(page);
        check('reflection-receipt', /Submitted/.test(t) && /Saved as RF-/.test(t), t.slice(0, 100).replace(/\n/g, ' '));
        await shot(page, 'reflection-receipt');
        await F(page).getByRole('button', { name: /Back to my record/ }).click();
        await settle(page);
        const h = await viewText(page);
        check('reflection-freshness-updates-after-write', /Self-reflection\s*today/i.test(h), (h.match(/Self-reflection[^\n]*/) || [''])[0]);
      }
    });
    await step('persistence-after-reload', async () => {
      await page.reload();
      await settle(page);
      const h = await viewText(page);
      check('reload-keeps-writes', /Self-reflection\s*today/i.test(h), (h.match(/Self-reflection[^\n]*/) || [''])[0]);
    });
    if (dev === 'desktop') {
      await step('isolation-probes', async () => {
        const a = await rpcIn(page, 'recordV1', ['Alex Bramble']);
        check('trainee-cannot-open-another-record', !a.ok && /not able to open/.test(a.m), JSON.stringify(a).slice(0, 120));
        const b = await rpcIn(page, 'personDetailV1', ['Jamie Rivers']);
        check('trainee-cannot-call-person-detail', !b.ok, JSON.stringify(b).slice(0, 120));
        const st = await serverState(ctx);
        const coach = tabRows(st, 'PORTAL COACHING');
        const alexIdx = coach.rows.findIndex(r => r[coach.col('TRAINEE')] === 'Alex Bramble');
        const c = await rpcIn(page, 'ackCoachingV1', [5 + alexIdx]);
        check('trainee-cannot-ack-anothers-coaching', !c.ok && /someone else/.test(c.m), JSON.stringify(c).slice(0, 120));
        const d = await rpcIn(page, 'divisionInboxV1', []);
        check('trainee-cannot-open-division-inbox', !d.ok, JSON.stringify(d).slice(0, 120));
        await api(ctx, '/__staging/identity', { email: ID.trainee2 });
        const u = await rpcIn(page, 'recordV1', ['Alex Bramble']);
        note('POLICY: trainee Alex Bramble opening own record receives sections ' +
             JSON.stringify(u.ok ? u.v.sections.map(s => s.key) : u.m) + ' (URGENT includes reporter name and narrative)');
        await api(ctx, '/__staging/identity', { email: ID.trainee });
        const e = await rpcIn(page, 'setUpStaging_', []).catch(err => ({ ok: false, m: String(err.message) }));
        check('private-functions-not-callable', !e.ok, JSON.stringify(e).slice(0, 120));
      });
      await step('fault-on-action', async () => {
        await api(ctx, '/__staging/failnext', { n: 1 });
        const nd = report.dialogs.length;
        await F(page).getByRole('button', { name: /My whole record/ }).click();
        await idle(page);
        const t = await viewText(page);
        check('record-failure-shown-inline', /cannot open/i.test(t), t.slice(0, 120).replace(/\n/g, ' '));
        await shot(page, 'record-open-failed');
        await F(page).getByRole('button', { name: /Back/ }).first().click();
        check('no-alert-for-inline-failure', report.dialogs.length === nd, '');
      });
      await step('fault-on-start', async () => {
        await api(ctx, '/__staging/failnext', { n: 1 });
        await page.reload();
        await page.waitForFunction(() => document.documentElement.getAttribute('data-stg-loaded') === '1');
        await page.waitForTimeout(1500);
        const t = await viewText(page);
        check('start-failure-screen', /Could not open/.test(t) && /Try again/.test(t), t.slice(0, 120).replace(/\n/g, ' '));
        await shot(page, 'start-failed');
        await F(page).getByRole('button', { name: /Try again/ }).click();
        await settle(page);
        check('try-again-recovers', /My Line/i.test(await viewText(page)), '');
      });
    }

    /* -------------------------------- FTO -------------------------------- */
    CUR.role = 'fto';
    await step('home', async () => {
      await as(ctx, page, 'fto');
      const t = await viewText(page);
      check('fto-home-tonight', /Tonight/i.test(t), '');
      check('fto-sees-only-own-trainees', /Jamie Rivers/.test(t) && /Alex Bramble/.test(t) && !/Priya Okafor/.test(t), '');
      await shot(page, 'home');
      await shot(page, 'home-full', true);
    });
    await step('trainee-sheet', async () => {
      await setLatency(page, 1500);
      await F(page).locator('button.card.act').first().click();
      await page.waitForTimeout(300);
      const t1 = await viewText(page);
      check('fto-sheet-loading-forms-state', /loading forms/i.test(t1), '');
      await shot(page, 'trainee-sheet-loading');
      await idle(page);
      await setLatency(page, 0);
      const t2 = await viewText(page);
      check('fto-sheet-loaded', !/loading forms/i.test(t2), '');
      await shot(page, 'trainee-sheet', true);
    });
    await step('record-from-sheet', async () => {
      await F(page).getByRole('button', { name: /Their whole record/ }).click();
      await idle(page);
      const t = await viewText(page);
      check('fto-record-opens', /The whole record/i.test(t), '');
      await shot(page, 'record', true);
      await F(page).getByRole('button', { name: /Back/ }).first().click();
      await page.waitForTimeout(300);
      const back = await viewText(page);
      check('fto-record-back-returns-to-sheet', /back to tonight/i.test(back) && /Phase 2/.test(back) && !/loading forms/i.test(back),
            'after Back: ' + back.slice(0, 80).replace(/\n/g, ' '));
      await shot(page, 'after-record-back');
    });
    await step('coaching', async () => {
      const ta = F(page).locator('#coach-note');
      if (!(await ta.count())) { check('fto-coaching-box', false, 'no coaching box'); return; }
      await ta.fill('short');
      check('coaching-button-disabled-under-8-chars', await F(page).locator('#coach-go').isDisabled(), '');
      await ta.fill('Staging test note: slow the primary survey and say findings aloud.');
      await setLatency(page, 1500);
      await F(page).locator('#coach-go').click();
      await page.waitForTimeout(200);
      check('coaching-saving-state', /Saving/.test(await F(page).locator('#coach-go').textContent() || ''), '');
      await shot(page, 'coaching-saving');
      await idle(page); await idle(page);
      await setLatency(page, 0);
      const d = report.dialogs.filter(x => x.device === dev && x.role === 'fto' && x.step === 'coaching');
      check('coaching-confirmation-dialog', d.some(x => /Coaching filed/.test(x.message)), JSON.stringify(d.map(x => x.message)));
      await shot(page, 'after-coaching');
    });
    if (dev === 'desktop') {
      await step('isolation-probes', async () => {
        const a = await rpcIn(page, 'recordV1', ['Priya Okafor']);
        check('fto-cannot-open-other-ftos-trainee', !a.ok, JSON.stringify(a).slice(0, 120));
        const b = await rpcIn(page, 'createCoachingV1', ['Priya Okafor', 'Not my trainee - should be refused.']);
        check('fto-cannot-coach-other-ftos-trainee', !b.ok, JSON.stringify(b).slice(0, 120));
        const c = await rpcIn(page, 'approveSignoffV1', [5, 'FTO trying to approve a sign-off', 'STG-QR-1']);
        check('fto-cannot-approve-signoff', !c.ok, JSON.stringify(c).slice(0, 120));
      });
    }
    CUR.role = 'trainee';
    await step('sees-new-coaching', async () => {
      await as(ctx, page, 'trainee');
      const t = await viewText(page);
      check('trainee-sees-coaching-filed-by-fto', /Staging test note/.test(t), '');
      await shot(page, 'home-after-fto-coaching');
    });

    /* ------------------------------ Division ----------------------------- */
    CUR.role = 'division';
    let stale = null;
    await step('home', async () => {
      await as(ctx, page, 'division');
      const t = await viewText(page);
      check('division-home', /Division desk/i.test(t) && /sign-offs? waiting/.test(t), t.slice(0, 80).replace(/\n/g, ' '));
      await shot(page, 'home');
      await shot(page, 'home-full', true);
      stale = await ctx.newPage();
      wire(stale);
      await stale.goto(BASE + '/');
      await settle(stale);
    });
    await step('decide-approve', async () => {
      const st0 = await serverState(ctx);
      const n0 = tabRows(st0, '21 SKILL SIGN-OFF LOG').rows.length;
      await F(page).getByRole('button', { name: /^Decide$/ }).first().click();
      await page.waitForTimeout(200);
      check('approve-disabled-without-reason', await F(page).locator('#ap').isDisabled(), '');
      await shot(page, 'decide');
      await F(page).locator('#why').fill('Staging test: evidence meets the catalog bar on separate days.');
      await setLatency(page, 1500);
      await F(page).locator('#ap').dblclick();
      await page.waitForTimeout(200);
      await shot(page, 'decide-saving');
      await idle(page); await idle(page);
      await setLatency(page, 0);
      const st1 = await serverState(ctx);
      const n1 = tabRows(st1, '21 SKILL SIGN-OFF LOG').rows.length;
      check('approve-writes-exactly-one-signoff-row', n1 === n0 + 1, n0 + ' -> ' + n1);
      const t = await viewText(page);
      check('queue-refreshes-after-approve', /1 sign-off waiting/.test(t), t.slice(0, 80).replace(/\n/g, ' '));
      await shot(page, 'after-approve');
    });
    await step('stale-tab-approve', async () => {
      if (!stale) return;
      const before = await stale.frameLocator('#stg-app').locator('#view').innerText();
      check('stale-tab-still-shows-old-queue', /2 sign-offs waiting/.test(before), before.slice(0, 60).replace(/\n/g, ' '));
      await stale.frameLocator('#stg-app').getByRole('button', { name: /^Decide$/ }).first().click();
      await stale.frameLocator('#stg-app').locator('#why').fill('Stale tab: approving a row someone already decided.');
      const nd = report.dialogs.length;
      await stale.frameLocator('#stg-app').locator('#ap').click();
      // Review PJ11: wait for the server's refusal itself, then for the desk
      // the page reads again after it, before either is checked.
      await waitFor(stale, () => report.dialogs.length > nd);
      await idle(stale);
      const d = report.dialogs.slice(nd).map(x => x.message);
      check('stale-approve-refused-by-server', d.some(m => /not OPEN|already|moved/.test(m)), JSON.stringify(d).slice(0, 200));
      await waitFor(stale, async () => /1 sign-off waiting/.test(await stale.frameLocator('#stg-app').locator('#view').innerText()));
      await shot(stale, 'stale-tab-after-refusal');
      const after = await stale.frameLocator('#stg-app').locator('#view').innerText();
      check('stale-tab-refreshes-after-refusal', /1 sign-off waiting/.test(after),
            'stale tab after refusal: ' + after.slice(0, 60).replace(/\n/g, ' '));
      await stale.close();
    });
    await step('decide-return', async () => {
      await F(page).getByRole('button', { name: /^Decide$/ }).first().click();
      await F(page).locator('#why').fill('Staging test: needs one more independent rep on a separate day.');
      await F(page).locator('#ret').click();
      await idle(page); await idle(page);
      const t = await viewText(page);
      check('queue-empty-after-return', /nothing waiting|queue clear/i.test(t), t.slice(0, 80).replace(/\n/g, ' '));
      await shot(page, 'after-return');
    });
    await step('tabs-fit', async () => {
      const m = await F(page).locator('.tabs').evaluate(el => {
        const box = el.getBoundingClientRect();
        return [...el.querySelectorAll('button')].map(b => ({ t: b.innerText.replace(/\n/g, ' '),
          visible: b.getBoundingClientRect().left >= box.left - 1 && b.getBoundingClientRect().right <= box.right + 1,
          fits: b.scrollWidth <= b.clientWidth + 1 }));
      });
      const hidden = m.filter(x => !x.visible).map(x => x.t);
      check('division-tabs-all-visible-without-sideways-scroll', !hidden.length, hidden.length ? 'off-screen: ' + hidden.join(', ') : '');
      const clipped = m.filter(x => !x.fits).map(x => x.t);
      check('division-tab-labels-not-clipped', !clipped.length, clipped.length ? 'clipped: ' + clipped.join(', ') : '');
      // U3 (v5, P3-O5): each tab is a 44 px target on a phone and a tablet;
      // on the desktop the strip stays one row of equal tabs.
      const hs = await F(page).locator('.tabs button').evaluateAll(bs => bs.map(b => {
        const r = b.getBoundingClientRect();
        return { t: b.innerText.replace(/\n/g, ' '), h: Math.round(r.height * 10) / 10, w: Math.round(r.width), top: Math.round(r.top) };
      }));
      const minH = Math.min.apply(null, hs.map(x => x.h));
      const sizes = hs.map(x => x.w + 'x' + x.h).join(' ');
      if (dev === 'desktop') {
        check('division-tabs-desktop-one-row', hs.length === 5 && new Set(hs.map(x => x.top)).size === 1 &&
          new Set(hs.map(x => x.h)).size === 1 && minH >= 36, sizes);
      } else {
        check('division-tab-targets-at-least-44px', hs.length === 5 && minH >= 44, sizes);
      }
      await shot(page, 'tabs');
    });
    await step('moves-ack', async () => {
      await F(page).getByRole('tab', { name: /Moves/ }).click();
      await page.waitForTimeout(250);
      await shot(page, 'moves', true);
      const cards = F(page).locator('.pane button.card.act');
      if (!(await cards.count())) { check('moves-has-cards', false, ''); return; }
      await setLatency(page, 1500);
      await cards.first().click();
      await page.waitForTimeout(300);
      check('person-sheet-loading-state', /loading record/i.test(await viewText(page)), '');
      await shot(page, 'person-loading');
      await idle(page);
      await setLatency(page, 0);
      await shot(page, 'person-sheet', true);
      const ackBtn = F(page).getByRole('button', { name: /I have seen this/ });
      if (await ackBtn.count()) {
        await ackBtn.click();
        await F(page).locator('#ackwhy').fill('Staging test: evaluation booked for next shift.');
        await F(page).locator('#ackdays').selectOption('14');
        await shot(page, 'ack-finding');
        await F(page).locator('#ackgo').click();
        await idle(page); await idle(page);
        const t = await viewText(page);
        check('ack-moves-person-to-seen', /Seen, and holding/i.test(t), t.slice(0, 120).replace(/\n/g, ' '));
        await shot(page, 'after-ack-finding');
      }
    });
    await step('people-assign', async () => {
      await F(page).getByRole('tab', { name: /People/ }).click();
      await page.waitForTimeout(200);
      await shot(page, 'people');
      const opts = await F(page).locator('#pick-person option').allTextContents();
      const i = opts.findIndex(o => /Sam Ledger/.test(o));
      if (i < 1) { check('people-picker-has-sam', false, opts.join('|')); return; }
      await F(page).locator('#pick-person').selectOption({ index: i });
      await idle(page);
      await shot(page, 'person-sam', true);
      if (await F(page).locator('#asg-fto').count()) {
        await F(page).locator('#asg-fto').selectOption('Dana Whitlock');
        await F(page).getByRole('button', { name: /Save assignment/ }).click();
        await idle(page); await idle(page);
        const d = report.dialogs.filter(x => x.device === dev && x.step === 'people-assign').map(x => x.message);
        check('assign-fto-succeeds', d.some(m => /now assigned to Dana Whitlock/.test(m)), JSON.stringify(d));
        const t = await viewText(page);
        note('after assign, screen shows: ' + t.slice(0, 80).replace(/\n/g, ' '));
        await shot(page, 'after-assign');
      } else check('assign-control-present', false, '');
    });
    await step('advance-phase', async () => {
      await F(page).getByRole('tab', { name: /People/ }).click();
      const opts = await F(page).locator('#pick-person option').allTextContents();
      const i = opts.findIndex(o => /Jamie Rivers/.test(o));
      await F(page).locator('#pick-person').selectOption({ index: i });
      await idle(page);
      const adv = F(page).getByRole('button', { name: /Advance to Phase/ });
      if (!(await adv.count())) { check('advance-offered', false, ''); return; }
      await adv.click();
      await F(page).locator('#adv-why').fill('Staging test: phase objectives met per FTO evaluations.');
      await shot(page, 'advance');
      await F(page).locator('#adv-go').click();
      await idle(page); await idle(page);
      const st = await serverState(ctx);
      const m = tabRows(st, '01 TRAINEE MASTER');
      const row = m.rows.find(r => r[0] === 'Jamie Rivers');
      check('advance-writes-phase', row && row[m.col('CURRENT PHASE')] === 'Phase 3', row && row[m.col('CURRENT PHASE')]);
    });
    await step('accept-skill', async () => {
      await F(page).getByRole('tab', { name: /People/ }).click();
      const opts = await F(page).locator('#pick-person option').allTextContents();
      const i = opts.findIndex(o => /Alex Bramble/.test(o));
      await F(page).locator('#pick-person').selectOption({ index: i });
      await idle(page);
      const btn = F(page).getByRole('button', { name: /Accept on tracker/ });
      const n = await btn.count();
      note('Alex Bramble person sheet: ' + n + ' "Accept on tracker" buttons');
      await shot(page, 'person-alex', true);
      if (!n) return;
      await btn.first().click();
      await F(page).locator('#acceptWhy').fill('Staging test: accepting from the person sheet.');
      await F(page).locator('#acceptGo').click();
      await idle(page); await idle(page);
      const d = report.dialogs.filter(x => x.device === dev && x.step === 'accept-skill').map(x => x.message);
      check('accept-skill-result', d.length > 0, JSON.stringify(d).slice(0, 200));
    });
    await step('inbox-settle', async () => {
      await setLatency(page, 1500);
      await page.reload();
      await page.waitForFunction(() => document.documentElement.getAttribute('data-stg-loaded') === '1');
      await F(page).locator('.tabs').waitFor({ timeout: 20000 });
      await F(page).getByRole('tab', { name: /Inbox/ }).click();
      await page.waitForTimeout(200);
      const t0 = await viewText(page);
      check('inbox-loading-state', /loading inbox/i.test(t0), t0.slice(0, 120).replace(/\n/g, ' '));
      await shot(page, 'inbox-loading');
      await idle(page); await idle(page);
      await setLatency(page, 0);
      await shot(page, 'inbox', true);
      const sel = F(page).locator('#pick-sameday');
      if (!(await sel.count())) { check('settle-picker-present', false, (await viewText(page)).slice(0, 200)); return; }
      await sel.selectOption({ index: 1 });
      await idle(page);
      await shot(page, 'settle', true);
      const mark = F(page).getByRole('button', { name: /Mark this row as the one that stands/ });
      if (await mark.count()) await mark.last().click();
      await F(page).locator('#settleWhy').fill('Staging test: the second submission corrected the rating.');
      await F(page).locator('#settleWhy').dispatchEvent('input');
      const keep = F(page).locator('#sbKeep');
      if (await keep.count() && !(await keep.isDisabled())) await keep.click();
      else await F(page).locator('#sbBoth').click();
      await idle(page); await idle(page);
      const d = report.dialogs.filter(x => x.device === dev && x.step === 'inbox-settle').map(x => x.message);
      check('settle-recorded', d.some(m => /Settled|stands|recorded/i.test(m)), JSON.stringify(d).slice(0, 200));
      await F(page).getByRole('tab', { name: /Inbox/ }).click();
      await idle(page); await idle(page);
      const t = await viewText(page);
      check('settled-pair-leaves-inbox', !/to settle/.test(t), t.slice(0, 160).replace(/\n/g, ' '));
      await shot(page, 'inbox-after-settle');
    });
    await step('menu-add-trainee', async () => {
      await F(page).getByRole('tab', { name: /Menu/ }).click();
      await page.waitForTimeout(200);
      await shot(page, 'menu', true);
      await F(page).getByRole('button', { name: /Bring someone on/ }).click();
      await page.waitForTimeout(200);
      await shot(page, 'add-trainee-form', true);
      const nd = report.dialogs.length;
      await F(page).locator('#at-go').click();
      await page.waitForTimeout(300);
      check('add-trainee-validates-name', report.dialogs.slice(nd).some(x => /full name/.test(x.message)), '');
      const tw0 = (await serverState(ctx)).tripwires.length;
      await F(page).locator('#at-name').fill('Casey Holt');
      await F(page).locator('#at-email').fill('casey.holt@staging.invalid');
      await F(page).locator('#at-level').selectOption('EMT');
      await F(page).locator('#at-fto').selectOption('Dana Whitlock');
      await F(page).locator('#at-go').click();
      await idle(page); await idle(page);
      const d = report.dialogs.slice(nd).map(x => x.message);
      check('add-trainee-succeeds', d.some(m => /Casey Holt is in Field Training/.test(m)), JSON.stringify(d).slice(0, 200));
      const st = await serverState(ctx);
      const tw = st.tripwires.slice(tw0);
      check('add-trainee-does-not-reach-production-forms', !tw.some(x => x.kind === 'FormApp.openById'),
            tw.length + ' tripwire(s): ' + [...new Set(tw.map(x => x.kind + ' ' + x.detail))].join(', ').slice(0, 300));
      await shot(page, 'after-add-trainee');
    });
    await step('menu-add-fto', async () => {
      await F(page).getByRole('tab', { name: /Menu/ }).click();
      const b = F(page).getByRole('button', { name: /Add an FTO/ });
      if (!(await b.count())) { check('add-fto-offered', false, ''); return; }
      await b.click();
      await F(page).locator('#af-name').fill('Robin Ashe');
      await F(page).locator('#af-email').fill('robin.ashe@staging.invalid');
      await F(page).locator('#af-shift').selectOption('A');
      await F(page).locator('#af-level').selectOption('Paramedic');
      await shot(page, 'add-fto-form');
      const tw0 = (await serverState(ctx)).tripwires.length;
      await F(page).locator('#af-go').click();
      await idle(page); await idle(page);
      const d = report.dialogs.filter(x => x.device === dev && x.step === 'menu-add-fto').map(x => x.message);
      check('add-fto-succeeds', d.some(m => /Robin Ashe/.test(m)), JSON.stringify(d).slice(0, 200));
      const tw = (await serverState(ctx)).tripwires.slice(tw0);
      check('add-fto-does-not-reach-production-forms', !tw.some(x => x.kind === 'FormApp.openById'), tw.length + ' tripwire(s)');
    });
    if (dev === 'desktop') {
      await step('menu-tool-refresh-fails', async () => {
        // The tool works; the refresh after it does not. Review U3: the page
        // used to keep the tool on "Working…" behind an alert.
        await F(page).getByRole('tab', { name: /Menu/ }).click();
        const tool = F(page).getByRole('button', { name: /Refresh sign-off queue/ });
        if (!(await tool.count())) { check('menu-tool-offered', false, ''); return; }
        dialogHook = async d => {
          if (d.type() !== 'alert') return;
          dialogHook = null;
          await api(ctx, '/__staging/failnext', { n: 1 });      // the refreshV1 the page calls next
        };
        const nd = report.dialogs.length;
        await tool.click();
        await idle(page); await idle(page);
        dialogHook = null;
        const t = await viewText(page);
        check('refresh-failure-after-tool-says-so', /could not refresh/i.test(t) && /Try again/.test(t),
              t.slice(0, 160).replace(/\n/g, ' '));
        check('refresh-failure-not-stuck-on-working', !/Working…/.test(t), '');
        // The tool's own alert said what it did - here possibly "Nothing
        // added" - so the screen points back to that message and makes no
        // "saved" claim of its own (review3 UI 3), on the page, not in a
        // second alert.
        check('refresh-failure-claims-no-save', !/saved/i.test(t) && /message you saw just before this/i.test(t) &&
              !report.dialogs.slice(nd).some(x => /could not (be )?refresh|saved is saved/i.test(x.message)),
              JSON.stringify(report.dialogs.slice(nd).map(x => x.message)).slice(0, 200));
        await shot(page, 'refresh-failed');
        await F(page).getByRole('button', { name: /Try again/ }).click();
        await settle(page);
        const back = await viewText(page);
        check('refresh-failure-try-again-brings-desk-back', /Division desk/i.test(back) && !/could not refresh/i.test(back),
              back.slice(0, 80).replace(/\n/g, ' '));
      });
    }
    await step('report-and-release', async () => {
      await F(page).getByRole('tab', { name: /People/ }).click();
      const opts = await F(page).locator('#pick-person option').allTextContents();
      const i = opts.findIndex(o => /Priya Okafor/.test(o));
      if (i < 1) { note('Priya not in people picker'); return; }
      await F(page).locator('#pick-person').selectOption({ index: i });
      await idle(page);
      await shot(page, 'person-priya', true);
      const np = report.popups.length;
      await F(page).getByRole('button', { name: /Print \/ save PDF report/ }).click();
      await idle(page);
      await page.waitForTimeout(1200);
      check('report-opens-popup', report.popups.length > np, '');
      const pc = (report.popups[report.popups.length - 1] || {}).controls || [];
      check('report-print-button-at-least-44px', report.popups.length > np && pc.length === 1 && pc[0].h >= 44,
            JSON.stringify(pc));
      const pw = (report.popups[report.popups.length - 1] || {}).width;
      check('report-no-sideways-scroll', report.popups.length > np && !!pw && !!pw.device &&
            pw.sw <= Math.min(pw.vw, pw.device) + 1, JSON.stringify(pw));
      // Owner decision D-2: Priya is an Advanced EMT in Phase 4, released on
      // the Training Division key alone - the release is offered, with no
      // two-key panel. (Walked to the end in 'aemt-one-key-release'.)
      const pt = await viewText(page);
      check('aemt-release-offered-on-division-key',
            (await F(page).getByRole('button', { name: /Clear Priya for the truck/ }).count()) === 1 &&
            !/Cannot be cleared yet/i.test(pt) && !/Two authorisations/i.test(pt), pt.slice(0, 160).replace(/\n/g, ' '));
      // Theo is a Paramedic in Phase 4: the seed has the Division key on file
      // and not the Medical Director's, so the release must not be offered
      // (CONTRACT item 3, B-02). The two-key release is walked in 'dual-keys-release'.
      await F(page).getByRole('button', { name: /Back/ }).first().click();
      await page.waitForTimeout(200);
      if (!(await openPersonByName(page, 'Theo Marsh'))) { check('people-picker-has-theo', false, ''); return; }
      const t = await viewText(page);
      const rel = F(page).getByRole('button', { name: /Clear Theo for the truck/ });
      check('release-not-offered-without-both-keys', (await rel.count()) === 0 && /Cannot be cleared yet/i.test(t) &&
            /Medical Director/.test(t), t.slice(0, 160).replace(/\n/g, ' '));
      await shot(page, 'person-theo-one-key-of-two', true);
    });

    /* ------------------------------ supervisor --------------------------- */
    CUR.role = 'supervisor';
    await step('home', async () => {
      await as(ctx, page, 'supervisor');
      const t = await viewText(page);
      check('supervisor-sees-own-shift', /My shift/i.test(t) && /Jamie Rivers/.test(t) && !/Priya Okafor/.test(t), '');
      await shot(page, 'home');
      await shot(page, 'home-full', true);
      const r = await rpcIn(page, 'recordV1', ['Jamie Rivers']);
      check('supervisor-cannot-open-training-record', !r.ok, JSON.stringify(r).slice(0, 120));
      // U4 (v5): nothing on the strip or the cards opens (rule R3), so the
      // screen does not tell the supervisor to tap a name.
      const opens = await F(page).locator('#view [onclick]').evaluateAll(els => els
        .filter(e => !/^(setDivTab|retry|reload)/.test(e.getAttribute('onclick') || '')).map(e => e.getAttribute('onclick')));
      const said = /\b(tap|click|press|pick)\b[^.]*\bname/i.test(t);
      check('supervisor-screen-promises-no-tap', !said, said ? (t.match(/[^.\n]*\b(tap|click|press|pick)\b[^.\n]*/i) || [''])[0].slice(0, 100) : '');
      check('supervisor-strip-opens-nothing', !opens.filter(o => /open/i.test(o)).length, opens.slice(0, 3).join(' | '));
    });

    /* --------------------------- medical director ------------------------ */
    CUR.role = 'medical';
    await step('home', async () => {
      await as(ctx, page, 'medical');
      const t = await viewText(page);
      check('md-home', /Clinical review/.test(t), '');
      check('md-sees-open-case', /Alex Bramble/.test(t), '');
      check('md-does-not-see-other-trainees', !/Priya Okafor|Sam Ledger/.test(t), 'trainees with nothing routed to the MD');
      // D-2: the Paramedic's Advancement review waits for the Medical Director; the Advanced EMT's does not exist.
      check('md-home-lists-paramedic-advancement', /Theo Marsh/.test(t) && /Advancement review/.test(t) &&
            /AWAITING MEDICAL DIRECTOR/.test(t), '');
      check('md-home-has-decisions-section', /Decisions waiting for you/i.test(t), '');
      check('md-home-no-false-authority', !/requires your authority/i.test(t), '');
      // Round 8b (H8): the sandbox's own 04 URGENT CONCERNS RAW now has production's RESOLUTION (TCO),
      // DATE CLOSED, STATUS and OWNER, so rule U reads it with no "every one is treated as open" note,
      // and the seeded concern (no resolution) is open.
      check('md-default-sandbox-reads-resolution-column', !/has no RESOLUTION \(TCO\) column/.test(t) &&
            !/could not be read/i.test(t), '');
      await shot(page, 'home');
      await shot(page, 'home-full', true);
    });
    await step('case-record', async () => {
      await F(page).locator('button.card.act').first().click();
      await idle(page);
      const t = await viewText(page);
      check('md-record-opens', /the whole record/i.test(t), '');
      check('md-record-is-partial', /part of the record/i.test(t), '');
      check('md-record-only-urgent', /urgent concern/i.test(t) && !/shift evaluation|self-reflection|coaching note|skill logged/i.test(t), '');
      await shot(page, 'case-record', true);
      await F(page).getByRole('button', { name: /Back/ }).first().click();
      await page.waitForTimeout(250);
      check('md-back-to-list', /Clinical review/.test(await viewText(page)), '');
    });
    if (dev === 'desktop') {
      await step('probes', async () => {
        const a = await rpcIn(page, 'recordV1', ['Sam Ledger']);
        check('md-record-for-non-case-trainee-is-urgent-only', a.ok && a.v.sections.every(s => s.key === 'URGENT'), JSON.stringify(a).slice(0, 160));
        const b = await rpcIn(page, 'personDetailV1', ['Alex Bramble']);
        check('md-cannot-open-person-detail', !b.ok, JSON.stringify(b).slice(0, 120));
        const c = await rpcIn(page, 'traineeReportHtmlV1', ['Alex Bramble']);
        check('md-cannot-pull-full-report', !c.ok, JSON.stringify(c).slice(0, 160));
        const d = await rpcIn(page, 'acknowledgeFindingV1', ['Alex Bramble', 'concern', 'MD acknowledging case', 7]);
        check('md-cannot-acknowledge-finding', !d.ok, JSON.stringify(d).slice(0, 120));
      });
      for (const mode of ['LIVE', 'PRODUCTION']) {
        await step('mode-' + mode, async () => {
          await api(ctx, '/__staging/mode', { mode });
          await page.goto(BASE + '/');
          await settle(page);
          const t = await viewText(page);
          check('md-home-in-' + mode, /Clinical review/.test(t), '');
          await shot(page, 'home-' + mode);
        });
      }
      await api(ctx, '/__staging/mode', { mode: 'STAGING' });
    }

    /* ------------------------------ nobody ------------------------------- */
    CUR.role = 'none';
    await step('stranger', async () => {
      await as(ctx, page, 'stranger');
      const t = await viewText(page);
      check('stranger-not-set-up', /not set up yet/i.test(t), '');
      await shot(page, 'stranger');
    });
    await step('unnamed', async () => {
      await as(ctx, page, 'unnamed');
      const t = await viewText(page);
      check('unnamed-explains-why', /not set up yet/i.test(t) && /Google is not telling/i.test(t), '');
      await shot(page, 'unnamed');
    });

    if (dev === 'desktop') {
      CUR.role = 'division';
      await step('production-mode-readonly', async () => {
        await api(ctx, '/__staging/mode', { mode: 'PRODUCTION' });
        await as(ctx, page, 'division');
        const t = await viewText(page);
        check('division-production-readonly-note', /read only/i.test(t), '');
        await shot(page, 'home-PRODUCTION', true);
        await api(ctx, '/__staging/mode', { mode: 'LIVE' });
        await as(ctx, page, 'division');
        await shot(page, 'home-LIVE', true);
        CUR.role = 'trainee';
        await as(ctx, page, 'trainee');
        await shot(page, 'home-LIVE', true);
        const live = await viewText(page);
        check('trainee-live-no-reflection-button', !/File it/.test(live), '');
        await api(ctx, '/__staging/mode', { mode: 'STAGING' });
      });
    }

    /* ------- Medical Director against the production-shaped urgent tab ------- */
    CUR.role = 'medical';
    {
      const st = await serverState(ctx);
      report.tripwires.push({ device: dev, tripwires: st.tripwires, notes: st.notes.filter(n => n.kind === 'MARSHAL') });
    }
    await step('prod-urgent-fixture', async () => {
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['prod-urgent'] });
      await as(ctx, page, 'medical');
      const all = await viewText(page);
      const at = all.toLowerCase().lastIndexOf('open urgent concerns');   // the section heading, not the hero line
      const t = at < 0 ? all : all.slice(at);   // the urgent-concern cases; decisions above may name the same people
      check('md-prodshape-shows-open-cases', /Alex Bramble/.test(t) && /Priya Okafor/.test(t), '');
      // Rule U (D9): only a recorded resolution closes a concern. Jamie Rivers' has one (hidden); Sam Ledger's
      // says STATUS Resolved with nothing in RESOLUTION (TCO), so it stays open, with that said on it.
      check('md-prodshape-hides-resolved', !/Jamie Rivers/.test(t), '');
      const sam = t.indexOf('Sam Ledger') < 0 ? '' : t.slice(t.indexOf('Sam Ledger'), t.indexOf('Sam Ledger') + 400);
      check('md-prodshape-marked-closed-without-resolution-stays-open',
            !!sam && /Marked closed, but no resolution is recorded/.test(sam), sam.slice(0, 160).replace(/\n/g, ' '));
      check('md-prodshape-open-case-without-mark-has-no-note',
            !/Marked closed/.test(t.slice(t.indexOf('Alex Bramble'), t.indexOf('Alex Bramble') + 300)), '');
      check('md-prodshape-shows-category', /Medication/i.test(t) && /Airway/i.test(t), '');
      check('md-prodshape-newest-first', t.indexOf('Priya Okafor') < t.indexOf('Alex Bramble'), '');
      check('md-prodshape-unnamed-trainee-concern-reaches-md', /nobody is named|blank/i.test(t),
            'a concern with the trainee field blank: ' + (/blank/i.test(t) ? 'shown' : 'NOT shown to the Medical Director'));
      const m = t.match(/(\d+) open cases?/);
      note('MD prod-shape home says: ' + (m ? m[0] : '?'));
      await shot(page, 'prodshape-home');
      await shot(page, 'prodshape-home-full', true);
      await F(page).locator('button.card.act').first().click();
      await idle(page);
      await shot(page, 'prodshape-case-record', true);
      const r = await viewText(page);
      check('md-prodshape-record-shows-status-fields', /category/i.test(r), '');
      await F(page).getByRole('button', { name: /Back/ }).first().click();
      if (dev === 'desktop') {
        await api(ctx, '/__staging/identity', { email: ID.division });
        const d = await rpcIn(page, 'refreshV1', []);
        const pri = d.ok && d.v.data.people.find(x => x.name === 'Priya Okafor');
        // CONTRACT item 3: the clearance criteria do not change; the cautions travel with the offer.
        const w = (pri && pri.clearance && pri.clearance.warnings) || [];
        check('release-offer-carries-open-concern-and-no-evaluation-cautions',
              w.some(x => /urgent concern/i.test(x)) && w.some(x => /never evaluated/i.test(x)),
              pri ? 'Priya Okafor: releaseReady=' + pri.releaseReady + ', warnings ' + JSON.stringify(w) +
                    ', dualAuth ' + JSON.stringify(pri.clearance.dualAuth || null) : 'n/a');
      }
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
    });

    /* ---- the Medical Director's decision queue, production-shaped (CONTRACT item 2) ---- */
    CUR.role = 'medical';
    await step('md-decisions', async () => {
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['prod-urgent', 'md-decisions'] });
      await as(ctx, page, 'medical');
      const t = await viewText(page);
      check('md-decisions-section', /Decisions waiting for you/i.test(t), t.slice(0, 120).replace(/\n/g, ' '));
      const card = who => F(page).locator('div.card', { hasText: who }).first();
      const jamie = await card('Jamie Rivers').innerText().catch(() => '');
      const alex = await F(page).locator('div.card', { hasText: 'Alex Bramble' }).filter({ hasText: 'Clinical disagreement' })
        .first().innerText().catch(() => '');
      const theo = await card('Advancement review').innerText().catch(() => '');
      check('md-decisions-reads-misaligned-prod-header', !!jamie && !!alex && /Theo Marsh/.test(theo),
            'items listed: ' + [jamie && 'Jamie', alex && 'Alex', /Theo Marsh/.test(theo) && 'Theo'].filter(Boolean).join(', '));
      check('md-decision-overdue-emphasised', /OVERDUE/i.test(jamie) && /h past due/i.test(jamie), jamie.slice(0, 120).replace(/\n/g, ' '));
      check('md-decision-hours-left', /\d+ h left/i.test(alex) && !/OVERDUE/i.test(alex), alex.slice(0, 120).replace(/\n/g, ' '));
      check('md-decision-raised-due-status-owner', /Raised Fri Aug 14 2026/.test(jamie) && /due Mon Aug 17 2026/.test(jamie) &&
            /OPEN/.test(jamie) && /Division Chief of Training/.test(jamie), '');
      check('md-decision-evidence-is-the-raising-eval', /Shift evaluation by Dana Whitlock/.test(jamie) &&
            /Clinical disagreement marked Yes/.test(jamie), '');
      check('md-decision-second-key-awaiting-md', /AWAITING MEDICAL DIRECTOR/.test(theo) &&
            /Training Decision Record/.test(theo), theo.slice(0, 160).replace(/\n/g, ' '));
      const lowT = t.toLowerCase();
      const decisionsPart = t.slice(lowT.indexOf('decisions waiting for you'), lowT.lastIndexOf('open urgent concerns'));
      check('md-decision-aemt-not-routed', /Theo Marsh/.test(decisionsPart) && !/Priya Okafor/.test(decisionsPart),
            'D-2: an Advanced EMT\'s release needs no Medical Director key');
      // Sam Ledger's NRT outcome is a Division item. (Since D9 their urgent concern, marked Resolved with no
      // resolution recorded, is listed under Open urgent concerns, so the name is looked for in the decisions only.)
      check('md-decision-not-routed-items-absent', !/NRT outcome/.test(t) && !/Sam Ledger/.test(decisionsPart), '');
      check('md-decision-closed-item-absent', !/Mon Aug 03 2026/.test(t), '');
      const links = await F(page).locator('a.btn', { hasText: 'Record your decision' }).count();
      check('md-decision-form-button-hidden-without-link', links === 0 && /form links are switched off/i.test(t),
            links + ' "Record your decision" link(s) with form links OFF');
      check('md-decision-recorded-on-the-form', /recorded on the Training Decision Record/.test(t) &&
            /closes when the tracker processes/.test(t), '');
      check('md-decision-no-input-controls', (await F(page).locator('#view textarea, #view input, #view select').count()) === 0, '');
      check('md-urgent-cases-still-listed', /Open urgent concerns/i.test(t) && /Airway/i.test(t), '');
      check('md-decisions-no-sideways-scroll', await noSideways(page), '');
      await shot(page, 'md-decisions');
      await shot(page, 'md-decisions-full', true);

      CUR.role = 'division';
      await as(ctx, page, 'division');
      const desk = await viewText(page);
      const heroText = await F(page).locator('#view .hero').first().innerText().catch(() => '');
      // Priya (Advanced EMT, Division key) can be cleared now; Theo (Paramedic)
      // is waiting on the Medical Director's key. Each is counted once, as what it is.
      check('desk-hero-does-not-count-held-release-as-ready',
            /1 ready for the truck/.test(heroText) && /1 waiting on an authorisation/.test(heroText),
            heroText.replace(/\n/g, ' ').slice(0, 160));
      const parts = await appFrame(page).evaluate(() => {
        const out = {};
        document.querySelectorAll('#view h2').forEach(h => {
          let t = '', n = h.nextElementSibling;
          while (n && n.tagName !== 'H2') { t += ' ' + n.innerText; n = n.nextElementSibling; }
          out[h.firstChild ? String(h.firstChild.textContent).trim().toLowerCase() : ''] = t;
        });
        return out;
      });
      const readyPart = parts['ready for the truck'] || '', heldPart = parts['waiting on an authorisation'] || '';
      check('desk-does-not-say-clear-them-for-held-release',
            /Theo Marsh/.test(heldPart) && !/Clear them as an independent partner/.test(heldPart) &&
            /Priya Okafor/.test(readyPart) && !/Theo Marsh/.test(readyPart), '');
      const readyCard = await F(page).locator('button.card.act', { hasText: 'Priya Okafor' }).first().innerText().catch(() => '');
      check('ready-card-shows-caution', /Open urgent concern/.test(readyCard), readyCard.replace(/\n/g, ' ').slice(0, 160));
      check('ready-card-aemt-has-no-key-line', !/authorisation/i.test(readyCard), readyCard.replace(/\n/g, ' ').slice(0, 160));
      const heldCard = await F(page).locator('button.card.act', { hasText: 'Theo Marsh' }).first().innerText().catch(() => '');
      check('ready-card-shows-missing-key', /Medical Director authorisation not on file/.test(heldCard), heldCard.replace(/\n/g, ' ').slice(0, 160));
      await shot(page, 'ready-for-truck-cautions');

      // PR3 (check 7): the 72-hour items in the Division's own queue view. (Chips are upper case on
      // screen, and innerText reads them so.)
      const dv = await rpcIn(page, 'refreshV1', []);
      const serverTotal = dv.ok ? dv.v.data.decisionsTotal : null;
      const ddHead = await appFrame(page).evaluate(() => {
        const h = [...document.querySelectorAll('#view h2')].find(x => /^Decisions due/.test(x.textContent || ''));
        return h ? { n: (h.querySelector('.n') || {}).textContent || '' } : null;
      });
      const ddPart = parts['decisions due'] || '';
      check('division-decisions-due-section', !!ddHead && ddHead.n === '4' && serverTotal === 4,
            'shown ' + (ddHead ? ddHead.n : 'no section') + ', server ' + serverTotal + ' (md-decisions: the tracker counts 4 open)');
      const dcard = (who, what) => F(page).locator('div.card', { hasText: who }).filter({ hasText: 'What raised it' })
        .filter({ hasText: what }).first().innerText().catch(() => '');
      const dSam = await dcard('Sam Ledger', 'NRT outcome'), dJamie = await dcard('Jamie Rivers', 'Clinical disagreement');
      const dAlex = await dcard('Alex Bramble', 'Clinical disagreement'), dTheo = await dcard('Theo Marsh', 'Advancement review');
      check('division-decisions-own-nrt-item', /NRT outcome : extend \/ reassign \/ release/.test(dSam) &&
            /Raised Tue Aug 18 2026/.test(dSam) && /due Fri Aug 21 2026/.test(dSam) && /Due \S \d+ h left/i.test(dSam) &&
            !/Waiting on the Medical Director/i.test(dSam), dSam.slice(0, 160).replace(/\n/g, ' '));
      check('division-decisions-deadline-breached', /Breached \S \d+ h past due/i.test(dJamie) && /missed window/i.test(dJamie),
            dJamie.slice(0, 120).replace(/\n/g, ' '));
      check('division-decisions-md-items-read-only', [dJamie, dAlex, dTheo].every(c => /Waiting on the Medical Director/i.test(c) &&
            /Read only here/i.test(c)) &&
            (await F(page).locator('div.card', { hasText: 'Waiting on the Medical Director' }).locator('a').count()) === 0,
            [dJamie, dAlex, dTheo].map(c => (c ? 'shown' : 'missing')).join(', '));
      check('division-decisions-evidence', /Shift evaluation by Dana Whitlock/.test(dJamie) && /Clinical disagreement marked Yes/.test(dJamie), '');
      check('division-decisions-closed-item-absent', !!ddPart && !/Mon Aug 03 2026/.test(ddPart), '');
      const dLinks = await F(page).locator('a.btn', { hasText: 'Record the decision' }).count();
      check('division-decisions-no-link-while-form-links-off', dLinks === 0 && /form links are switched off/i.test(dSam),
            dLinks + ' "Record the decision" link(s) with form links OFF');
      const decideTab = await F(page).getByRole('tab', { name: /Decide/ }).first().innerText().catch(() => '');
      const qLen = dv.ok ? (dv.v.data.queue || []).length : -1;
      check('division-decide-tab-counts-own-decision', Number((decideTab.match(/\d+/) || ['0'])[0]) === qLen + 1,
            decideTab.replace(/\n/g, ' ') + ' (sign-offs ' + qLen + ' + 1 decision)');
      check('division-decisions-no-sideways-scroll', await noSideways(page), '');
      await shot(page, 'division-decisions-due', true);
      if (await openPersonByName(page, 'Theo Marsh')) {
        const sh = await viewText(page);
        check('person-sheet-shows-two-keys', /Division Chief of Training\s*On file/i.test(sh) && /Medical Director\s*Not on file/i.test(sh),
              (sh.match(/Two authorisations[\s\S]{0,120}/i) || [''])[0].replace(/\n/g, ' '));
        check('person-sheet-release-not-offered', (await F(page).getByRole('button', { name: /Clear Theo for the truck/ }).count()) === 0, '');
        check('person-sheet-no-sideways-scroll', await noSideways(page), '');
        await shot(page, 'person-theo-two-keys', true);
      } else check('people-picker-has-theo', false, desk.slice(0, 80));
    });

    /* ---- PR4: the sideways check itself, and the top bar on a long screen ---- */
    CUR.role = 'division';
    await step('layout-sideways-and-sticky-bar', async () => {
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['md-decisions'] });
      await as(ctx, page, 'division');
      check('no-sideways-check-passes-the-desk', await noSideways(page), '');
      // Content wider than the screen, put into the view: the check must see it on every device.
      await appFrame(page).evaluate(() => {
        const d = document.createElement('div');
        d.id = 'stg-wide-probe'; d.style.cssText = 'width:1600px;height:12px';
        document.getElementById('view').appendChild(d);
      });
      const caught = await sidewaysOffender(page);
      await appFrame(page).evaluate(() => { const d = document.getElementById('stg-wide-probe'); if (d) d.remove(); });
      check('no-sideways-check-catches-content-wider-than-the-screen', !!caught, caught || 'not seen');
      check('no-sideways-check-passes-once-the-probe-is-gone', !(await sidewaysOffender(page)), '');
      // Joint review UI-PR4-2: text runs, and content cut off inside a box that clips. An unbroken token,
      // first in a new line of #view (past .app's edge, which clips from 700 px), then inside the first card.
      const TOKEN = 'STAGINGUNBROKENTOKEN'.repeat(12);
      await appFrame(page).evaluate(t => {
        const p = document.createElement('p');
        p.id = 'stg-text-probe'; p.className = 'sub'; p.textContent = t;
        document.getElementById('view').appendChild(p);
      }, TOKEN);
      const caughtText = await sidewaysOffender(page);
      await appFrame(page).evaluate(() => { const p = document.getElementById('stg-text-probe'); if (p) p.remove(); });
      check('no-sideways-check-catches-unbroken-text-past-the-edge', !!caughtText, caughtText || 'not seen');
      const inCard = await appFrame(page).evaluate(t => {
        const m = document.querySelector('#view .card .m');
        if (!m) return false;
        const s = document.createElement('span');
        s.id = 'stg-card-probe'; s.textContent = ' ' + t;
        m.appendChild(s);
        return true;
      }, TOKEN);
      const caughtCard = inCard ? await sidewaysOffender(page) : '';
      await appFrame(page).evaluate(() => { const s = document.getElementById('stg-card-probe'); if (s) s.remove(); });
      check('no-sideways-check-catches-text-cut-off-inside-a-card', inCard && !!caughtCard, inCard ? (caughtCard || 'not seen') : 'no card');
      check('no-sideways-check-passes-once-the-text-probes-are-gone', !(await sidewaysOffender(page)), '');
      // The top bar (brand and the STAGING / LIVE mode) stays on screen while a long page scrolls.
      const st = await appFrame(page).evaluate(() => {
        const bar = document.querySelector('.bar');
        const before = Math.round(bar.getBoundingClientRect().top);
        window.scrollTo(0, 600);
        const y = Math.round(window.scrollY), after = Math.round(bar.getBoundingClientRect().top);
        const mode = document.querySelector('.bar .mode');
        const modeTop = mode ? Math.round(mode.getBoundingClientRect().top) : null;
        window.scrollTo(0, 0);
        return { before, scrolledBy: y, after, modeTop, appOverflow: getComputedStyle(document.querySelector('.app')).overflowX };
      });
      check('top-bar-stays-on-screen-when-scrolled', st.scrolledBy >= 300 && st.after >= -1 && st.after <= 1 &&
            st.modeTop !== null && st.modeTop >= 0, JSON.stringify(st));
      // Joint review UI-PR4-1 (WCAG 2.2 SC 2.4.11, Focus Not Obscured): Tab down the desk, then Shift+Tab back
      // up it; the sticky bar never covers the control that has keyboard focus. Each stop is measured against
      // the bar's bottom edge: wholly under it, or partly under it.
      const fr = appFrame(page);
      await fr.evaluate(() => { window.scrollTo(0, 0); if (document.activeElement) document.activeElement.blur(); });
      await page.locator('#stg-app').click({ position: { x: 5, y: 5 } }).catch(() => {});
      const focusStop = () => fr.evaluate(() => {
        const a = document.activeElement;
        if (!a || a === document.body || !a.closest('.app') || a.closest('.bar')) return null;
        const bar = document.querySelector('.bar').getBoundingClientRect(), r = a.getBoundingClientRect();
        const name = a.tagName.toLowerCase() + (typeof a.className === 'string' && a.className.trim()
          ? '.' + a.className.trim().split(/\s+/).join('.') : '');
        return { el: name, top: Math.round(r.top), bottom: Math.round(r.bottom), barBottom: Math.round(bar.bottom),
                 wholly: r.bottom <= bar.bottom + 0.5, partly: r.top < bar.bottom - 0.5 && r.bottom > bar.bottom + 0.5 };
      });
      const down = [], up = [];
      for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); const f = await focusStop(); if (f) down.push(f); }
      for (let i = 0; i < 40; i++) { await page.keyboard.press('Shift+Tab'); const f = await focusStop(); if (f) up.push(f); }
      const hid = a => a.filter(x => x.wholly || x.partly);
      const sumUp = { stopsDown: down.length, stopsUp: up.length, whollyUnder: up.filter(x => x.wholly).length + down.filter(x => x.wholly).length,
                      partlyUnder: up.filter(x => x.partly).length + down.filter(x => x.partly).length,
                      first: hid(up)[0] || hid(down)[0] || null };
      check('keyboard-focus-never-under-the-top-bar', down.length >= 10 && up.length >= 10 && !hid(down).length && !hid(up).length,
            JSON.stringify(sumUp));
      await fr.evaluate(() => { if (document.activeElement) document.activeElement.blur(); window.scrollTo(0, 0); });
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
    });

    /* ---- Joint review PJ16 / PJ17: 320 px wide, the WCAG 2.2 reflow width (no device here is that narrow) ---- */
    CUR.role = 'division';
    await step('layout-at-320px', async () => {
      const vp0 = page.viewportSize();
      try {
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['md-decisions'] });
        await page.setViewportSize({ width: 320, height: 568 });
        await as(ctx, page, 'division');
        // PJ17 (PRE-320PX-MENU-SIDEWAYS): no Division tab scrolls sideways.
        const off = [];
        for (const tab of ['Decide', 'Moves', 'People', 'Inbox', 'Menu']) {
          await F(page).getByRole('tab', { name: new RegExp('^' + tab) }).first().click();
          await idle(page);
          const bad = await sidewaysOffender(page);
          if (bad) off.push(tab + ': ' + bad);
        }
        const vw = await appFrame(page).evaluate(() => window.innerWidth);
        check('division-tabs-no-sideways-scroll-at-320px', vw === 320 && !off.length,
              'width ' + vw + (off.length ? '; ' + off.join('; ') : ''));
        // PJ16 (PJ2-320PX-BAR-TALLER-THAN-PADDING): here the bar wraps, most in PRODUCTION, whose chip is the
        // longest. The scroll padding must clear the bar's measured height, and keyboard focus, Tab down the
        // People tab and Shift+Tab back up, must never sit under the bar, wholly or in part (as UI-PR4-1 above).
        for (const mode of ['STAGING', 'PRODUCTION']) {
          await api(ctx, '/__staging/mode', { mode });
          await as(ctx, page, 'division');
          await F(page).getByRole('tab', { name: /^People/ }).first().click();
          await idle(page);
          const fr = appFrame(page);
          const m = await fr.evaluate(() => ({
            bar: Math.round(document.querySelector('.bar').getBoundingClientRect().height),
            pad: Math.round(parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0),
            chip: ((document.getElementById('mode') || {}).textContent || '').trim() }));
          check('scroll-padding-clears-the-bar-at-320px-' + mode.toLowerCase(), m.bar > 0 && m.pad >= m.bar,
                JSON.stringify(m));
          await fr.evaluate(() => { window.scrollTo(0, 0); if (document.activeElement) document.activeElement.blur(); });
          await page.locator('#stg-app').click({ position: { x: 5, y: 5 } }).catch(() => {});
          const focusStop = () => fr.evaluate(() => {
            const a = document.activeElement;
            if (!a || a === document.body || !a.closest('.app') || a.closest('.bar')) return null;
            const bar = document.querySelector('.bar').getBoundingClientRect(), r = a.getBoundingClientRect();
            return { el: a.tagName.toLowerCase(), text: (a.textContent || '').trim().slice(0, 24), top: Math.round(r.top),
                     bottom: Math.round(r.bottom), barBottom: Math.round(bar.bottom),
                     wholly: r.bottom <= bar.bottom + 0.5, partly: r.top < bar.bottom - 0.5 && r.bottom > bar.bottom + 0.5 };
          });
          const down = [], up = [];
          for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); const f = await focusStop(); if (f) down.push(f); }
          for (let i = 0; i < 40; i++) { await page.keyboard.press('Shift+Tab'); const f = await focusStop(); if (f) up.push(f); }
          const hid = down.concat(up).filter(x => x.wholly || x.partly);
          check('keyboard-focus-never-under-the-top-bar-at-320px-' + mode.toLowerCase(),
                down.length >= 10 && up.length >= 10 && !hid.length,
                JSON.stringify({ stopsDown: down.length, stopsUp: up.length, under: hid.length, first: hid[0] || null }));
          await fr.evaluate(() => { if (document.activeElement) document.activeElement.blur(); window.scrollTo(0, 0); });
        }
      } finally {
        await api(ctx, '/__staging/mode', { mode: 'STAGING' });
        if (vp0) await page.setViewportSize(vp0);
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
      }
    });

    /* ---- Joint review PJ13: the on-request Decision Record link stays on its card ---- */
    CUR.role = 'division';
    await step('decision-link-in-place', async () => {
      const FIX = { clock: SANDBOX_CLOCK || null, fixtures: ['md-decisions', 'form-links-on'] };
      await api(ctx, '/__staging/reset', FIX);
      await as(ctx, page, 'division');
      const fr = () => appFrame(page);   // looked up afresh: a sign-in reloads the frame
      const SLOT = '[data-dlink="Sam Ledger"]';
      const ask = () => F(page).locator(SLOT).getByRole('button', { name: /Get the Decision Record link|Try again/ });
      // Where the page and focus are: the window's scroll, whether focus is on the slot's card and in view.
      const where = () => fr().evaluate(sel => {
        const slot = document.querySelector(sel), a = document.activeElement;
        const card = slot ? slot.closest('.card') : null;
        const r = a && a !== document.body ? a.getBoundingClientRect() : null;
        return { y: Math.round(window.scrollY), onCard: !!card && !!a && a !== document.body && card.contains(a),
                 focus: a ? a.tagName.toLowerCase() : '', text: a && a !== document.body ? a.textContent.trim().slice(0, 60) : '',
                 inView: !!r && r.top >= 0 && r.bottom <= window.innerHeight,
                 status: ((slot && slot.querySelector('[role=status]')) || {}).textContent || '' };
      }, SLOT);
      const centre = async () => { await ask().evaluate(b => { b.scrollIntoView({ block: 'center' }); b.focus(); }); return (await where()).y; };
      check('decision-link-offered-on-request', (await ask().count()) === 1, (await ask().count()) + ' button(s)');
      if (!(await ask().count())) return;
      // From the keyboard, with the server slow: the working state and then the link appear on the card,
      // the page does not move, and focus goes to the link.
      const y0 = await centre();
      await setLatency(page, 1500);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(300);
      const busy = await where();
      check('decision-link-busy-stays-on-the-card', Math.abs(busy.y - y0) <= 2 && busy.onCard && busy.inView &&
            /Preparing/.test(busy.status), JSON.stringify(Object.assign({ y0 }, busy)));
      await idle(page);
      await setLatency(page, 0);
      const done = await where();
      check('decision-link-answer-takes-focus-on-the-card', Math.abs(done.y - y0) <= 2 && done.onCard && done.inView &&
            done.focus === 'a' && /Record the decision/.test(done.text), JSON.stringify(Object.assign({ y0 }, done)));
      // Joint review PJ14: the emulator cannot open the form, so the link is the plain form address and
      // the card says the trainee is not filled in.
      check('decision-link-plain-link-says-trainee-not-filled-in',
            /The trainee is not filled in; choose them on the form\./.test(done.status), done.status);
      await shot(page, 'decision-link-in-place');
      // In staging the registered form is a production form the emulator refuses to open: the only tripwires
      // this step may cause are those refusals, for that one form.
      const tw = (await serverState(ctx)).tripwires.filter(x => /decisionRecordLinkV1/.test(String(x.exec || '')));
      check('decision-link-reaches-no-other-production-file', tw.length > 0 && tw.every(x => x.kind === 'FormApp.openById') &&
            new Set(tw.map(x => x.detail)).size === 1, tw.length + ' tripwire(s): ' + [...new Set(tw.map(x => x.kind))].join(', '));
      // A failed call: the server's words and Try again appear on the card, and focus moves to the words.
      await api(ctx, '/__staging/reset', FIX);
      await as(ctx, page, 'division');
      const y1 = await centre();
      await api(ctx, '/__staging/failnext', { n: 1 });
      await page.keyboard.press('Enter');
      await idle(page);
      const err = await where();
      check('decision-link-error-takes-focus-on-the-card', Math.abs(err.y - y1) <= 2 && err.onCard && err.inView &&
            /No link yet/.test(err.text) && (await ask().count()) === 1, JSON.stringify(Object.assign({ y1 }, err)));
      // A late answer: the Division has gone to the Menu tab and scrolled it; the answer does not move them,
      // and the link is on the card when they come back.
      await centre();
      await setLatency(page, 2000);
      await ask().click();
      await F(page).getByRole('tab', { name: /Menu/ }).click();
      await fr().evaluate(() => window.scrollTo(0, 200));
      const yMenu = (await where()).y;
      await idle(page);
      await setLatency(page, 0);
      const after = await fr().evaluate(() => ({ y: Math.round(window.scrollY),
        tab: ((document.querySelector('[role=tab].on') || {}).textContent || '').trim() }));
      check('decision-link-late-answer-leaves-the-other-tab-alone', yMenu > 0 && after.y === yMenu && /Menu/i.test(after.tab),
            JSON.stringify({ before: yMenu, after }));
      await F(page).getByRole('tab', { name: /Decide/ }).first().click();
      check('decision-link-kept-for-the-card', (await F(page).locator(SLOT).locator('a.btn', { hasText: 'Record the decision' }).count()) === 1, '');
      // Joint review PJ19 (PJ13-DUPLICATE-SLOT-KEY): one trainee with two open Division items, so two cards.
      // Pressing the SECOND card's button: both cards show the working state and then the link (the link is
      // the trainee's), focus stays on the pressed card and in view, and no card keeps a button. The first
      // card's slot sits above the pressed card and changes height too, which moves the pressed card down
      // or up the page (shift). The page may scroll by nothing or, where the browser's scroll anchoring holds
      // the pressed card in place, by that shift, and by no more: it is never scrolled to the other card or
      // repainted to the top.
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['md-decisions', 'form-links-on', 'sam-two-items'] });
      await as(ctx, page, 'division');
      const both = () => fr().evaluate(sel => {
        const a = document.activeElement, slots = [...document.querySelectorAll(sel)];
        const r = a && a !== document.body ? a.getBoundingClientRect() : null;
        return { y: Math.round(window.scrollY), n: slots.length, focusIn: slots.findIndex(s => s.contains(a)),
                 doc: slots[1] ? Math.round(slots[1].parentElement.getBoundingClientRect().top + window.scrollY) : null,
                 focus: a ? a.tagName.toLowerCase() : '', inView: !!r && r.top >= 0 && r.bottom <= window.innerHeight,
                 busy: slots.map(s => /Preparing/.test((s.querySelector('[role=status]') || {}).textContent || '')),
                 link: slots.map(s => !!s.querySelector('a.btn')),
                 button: slots.map(s => !!s.querySelector('button:not([disabled])')) };
      }, SLOT);
      const second = F(page).locator(SLOT).nth(1).getByRole('button', { name: /Get the Decision Record link/ });
      const s0 = await both();
      check('decision-link-two-items-two-slots', s0.n === 2 && (await second.count()) === 1, JSON.stringify(s0));
      if (s0.n === 2 && (await second.count()) === 1) {
        await second.evaluate(b => { b.scrollIntoView({ block: 'center' }); b.focus(); });
        const p2 = await both(), y2 = p2.y, doc2 = p2.doc;
        // The scroll moved by 0, or by the shift of the content above the pressed card, or between (2 px slack).
        const heldOrAnchored = r => { const dy = r.y - y2, sh = r.doc - doc2;
          return dy >= Math.min(0, sh) - 2 && dy <= Math.max(0, sh) + 2; };
        await setLatency(page, 1500);
        await page.keyboard.press('Enter');
        await page.waitForTimeout(300);
        const b2 = await both();
        check('decision-link-two-items-busy-on-the-pressed-card', heldOrAnchored(b2) && b2.focusIn === 1 && b2.inView &&
              b2.busy.every(Boolean), JSON.stringify(Object.assign({ y2, doc2 }, b2)));
        await idle(page);
        await setLatency(page, 0);
        const d2 = await both();
        check('decision-link-two-items-link-on-both-focus-on-the-pressed', heldOrAnchored(d2) && d2.focusIn === 1 &&
              d2.focus === 'a' && d2.inView && d2.link.every(Boolean) && !d2.button.some(Boolean),
              JSON.stringify(Object.assign({ y2, doc2 }, d2)));
      }
      // Joint review PJ21 (PJ13-TRY-AGAIN-DOUBLE-PRESS): a double press (two clicks 60 ms apart, or two
      // taps 110 ms apart on a touch device) low on Try again. The slot keeps its footprint while the call
      // runs, so the second press lands on the slot, and no other control is activated: the desk stays,
      // on the Decide tab, and the link arrives on the card.
      await api(ctx, '/__staging/reset', FIX);
      await as(ctx, page, 'division');
      await ask().evaluate(b => b.scrollIntoView({ block: 'center' }));
      await api(ctx, '/__staging/failnext', { n: 1 });
      await ask().click();
      await idle(page);
      const retry = F(page).locator(SLOT).getByRole('button', { name: /Try again/ });
      check('decision-link-try-again-offered', (await retry.count()) === 1, (await retry.count()) + ' button(s)');
      if (await retry.count()) {
        await retry.evaluate(b => b.scrollIntoView({ block: 'center' }));
        const box = await retry.boundingBox(), fb = await page.locator('#stg-app').boundingBox();
        const px = box.x + box.width / 2, py = box.y + box.height * 0.85;
        const y3 = (await where()).y, touch = !!DEV[dev].hasTouch;
        await setLatency(page, 1500);
        if (touch) await page.touchscreen.tap(px, py); else await page.mouse.click(px, py);
        await page.waitForTimeout(touch ? 110 : 60);
        const under = await fr().evaluate(([x, y, sel]) => {
          const e = document.elementFromPoint(x, y), slot = document.querySelector(sel);
          const c = e && e.closest('button,a,input,select,textarea,[onclick],[role=tab]');
          return { inSlot: !!slot && !!e && slot.contains(e),
                   control: c ? c.tagName.toLowerCase() + ':' + (c.textContent || '').trim().slice(0, 30) + (c.disabled ? ' (disabled)' : '') : '' };
        }, [px - fb.x, py - fb.y, SLOT]);
        if (touch) await page.touchscreen.tap(px, py); else await page.mouse.click(px, py);
        await page.waitForTimeout(200);
        await idle(page);
        await setLatency(page, 0);
        const after = await fr().evaluate(sel => ({ slot: !!document.querySelector(sel), link: !!document.querySelector(sel + ' a.btn'),
          tab: ((document.querySelector('[role=tab].on') || {}).textContent || '').trim(), y: Math.round(window.scrollY),
          hero: ((document.querySelector('.hero') || {}).textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50) }), SLOT);
        check('decision-link-try-again-double-press-lands-on-the-slot', under.inSlot && (!under.control || /\(disabled\)$/.test(under.control)),
              JSON.stringify(Object.assign({ touch }, under)));
        check('decision-link-try-again-double-press-activates-nothing-else', after.slot && after.link && /Decide/.test(after.tab) &&
              Math.abs(after.y - y3) <= 2, JSON.stringify(Object.assign({ y3 }, after)));
      }
      // Joint review PJ22 (PJ13-LATE-ANSWER-STILL-SCROLLS): a late answer does not scroll the page back to the
      // card. (1) The Division presses, then scrolls up 1500 px to read another card (the mouse wheel on the
      // desktop, a swipe's scroll on touch devices; neither moves focus). (2) The Division presses, then goes to
      // the Menu tab and back to Decide. Either way, with the server slow (4 s), the answer is drawn on the card
      // and the page stays where they are.
      const late = () => fr().evaluate(sel => { const a = document.activeElement;
        return { y: Math.round(window.scrollY), link: !!document.querySelector(sel + ' a.btn'),
                 focusOnLink: !!a && !!a.matches && a.matches(sel + ' a.btn'),
                 tab: ((document.querySelector('[role=tab].on') || {}).textContent || '').trim() }; }, SLOT);
      await api(ctx, '/__staging/reset', FIX);
      await as(ctx, page, 'division');
      await ask().evaluate(b => b.scrollIntoView({ block: 'center' }));
      const yA = (await where()).y;
      await setLatency(page, 4000);
      await ask().click();
      await page.waitForTimeout(200);
      if (DEV[dev].hasTouch) await fr().evaluate(() => window.scrollBy(0, -1500)); else await page.mouse.wheel(0, -1500);
      await page.waitForTimeout(300);
      const away = await late();
      await idle(page);
      await setLatency(page, 0);
      const away2 = await late();
      check('decision-link-late-answer-after-scrolling-away-stays-put', yA - away.y >= 1000 && !away.link && away2.link &&
            Math.abs(away2.y - away.y) <= 2 && !away2.focusOnLink, JSON.stringify({ yA, away, answered: away2 }));
      await api(ctx, '/__staging/reset', FIX);
      await as(ctx, page, 'division');
      await ask().evaluate(b => b.scrollIntoView({ block: 'center' }));
      await setLatency(page, 4000);
      await ask().click();
      await page.waitForTimeout(150);
      await F(page).getByRole('tab', { name: /Menu/ }).click();
      await page.waitForTimeout(150);
      await F(page).getByRole('tab', { name: /Decide/ }).first().click();
      await page.waitForTimeout(150);
      const back = await late();
      await idle(page);
      await setLatency(page, 0);
      const back2 = await late();
      check('decision-link-late-answer-after-tab-and-back-stays-put', !back.link && /Decide/.test(back.tab) && back2.link &&
            /Decide/.test(back2.tab) && Math.abs(back2.y - back.y) <= 2 && !back2.focusOnLink, JSON.stringify({ back, answered: back2 }));
      // Joint review PJ28 (PJ22-SLIVER-UNDER-BAR-STILL-SCROLLS): the Division presses, then scrolls on (the mouse
      // wheel on the desktop, a swipe's scroll on touch devices) until only a sliver of the card is left on the
      // screen: on the phone, 20 px of it below the sticky bar, or all of it under the bar; on every device, its
      // top 30 px above the bottom edge. With the server slow (4 s), the answer is drawn on the card and the page is
      // not scrolled: scrollY stays, or the element at the middle of the screen keeps its place (when the card above
      // it grows with the answer, the browser's scroll anchoring changes scrollY to hold it there; a scroll to the
      // card moves both). If the link takes focus at all, it is wholly on the screen below the bar.
      for (const [name, to] of [['sliver-below-the-bar', 'bar+20'], ['card-under-the-bar', 'bar-20'], ['sliver-at-the-bottom', 'edge-30']]) {
        if (to !== 'edge-30' && dev !== 'phone') continue;   // the desk ends before the card can reach the bar here
        await api(ctx, '/__staging/reset', FIX);
        await as(ctx, page, 'division');
        await ask().evaluate(b => b.scrollIntoView({ block: 'center' }));
        await setLatency(page, 4000);
        await ask().click();
        await page.waitForTimeout(200);
        const d = await fr().evaluate(([sel, to]) => { const r = document.querySelector(sel).getBoundingClientRect();
          const b = document.querySelector('.bar').getBoundingClientRect().bottom;
          return Math.round(to === 'bar+20' ? r.bottom - (b + 20) : to === 'bar-20' ? r.bottom - (b - 20) : r.top - (window.innerHeight - 30)); }, [SLOT, to]);
        if (DEV[dev].hasTouch) await fr().evaluate(d => window.scrollBy(0, d), d); else await page.mouse.wheel(0, d);
        await page.waitForTimeout(300);
        const sliver = await fr().evaluate(([sel, to]) => { const r = document.querySelector(sel).getBoundingClientRect();
          const b = document.querySelector('.bar').getBoundingClientRect().bottom, vh = window.innerHeight;
          const mid = document.elementFromPoint(window.innerWidth / 2, vh / 2);
          window.__pj28Mid = mid;
          return { y: Math.round(window.scrollY), slot: [Math.round(r.top), Math.round(r.bottom)], barBottom: Math.round(b), vh,
                   midTop: mid ? Math.round(mid.getBoundingClientRect().top) : null,
                   reached: to === 'bar+20' ? r.top < b && r.bottom > b && r.bottom <= b + 40
                          : to === 'bar-20' ? r.bottom > 0 && r.bottom <= b : r.top < vh && r.top >= vh - 40 }; }, [SLOT, to]);
        await idle(page);
        await setLatency(page, 0);
        const answered = await fr().evaluate(sel => { const a = document.activeElement, b = document.querySelector('.bar').getBoundingClientRect();
          const r = a && a !== document.body ? a.getBoundingClientRect() : null, mid = window.__pj28Mid;
          return { y: Math.round(window.scrollY), link: !!document.querySelector(sel + ' a.btn'),
                   midTop: mid && mid.isConnected ? Math.round(mid.getBoundingClientRect().top) : null,
                   focusOnLink: !!a && !!a.matches && a.matches(sel + ' a.btn'),
                   focusWhollyBelowBar: !!r && r.top >= b.bottom - 1 && r.bottom <= window.innerHeight + 1 }; }, SLOT);
        const still = Math.abs(answered.y - sliver.y) <= 2 ||
          (sliver.midTop !== null && answered.midTop !== null && Math.abs(answered.midTop - sliver.midTop) <= 2);
        check('decision-link-late-answer-' + name + '-stays-put', sliver.reached && answered.link && still &&
              (!answered.focusOnLink || answered.focusWhollyBelowBar), JSON.stringify({ d, sliver, answered }));
      }
      // Joint review, optional item after PJ28 (DLINK-DOUBLE-SPACE-SCROLLS): Space twice, 60 ms apart, on the
      // button, with the server slow (1.5 s). The first press asks for the link and focus moves to the slot's
      // status line; the second lands there and does not scroll the page, while the call runs or after it.
      await api(ctx, '/__staging/reset', FIX);
      await as(ctx, page, 'division');
      {
        const ySp = await centre();
        await setLatency(page, 1500);
        await page.keyboard.press(' ');
        await page.waitForTimeout(60);
        await page.keyboard.press(' ');
        await page.waitForTimeout(250);
        const busySp = await where();
        await idle(page);
        await setLatency(page, 0);
        const doneSp = await where();
        check('decision-link-double-space-does-not-scroll', /Preparing/.test(busySp.status) && Math.abs(busySp.y - ySp) <= 2 &&
              Math.abs(doneSp.y - ySp) <= 2 && /The Training Decision Record link is ready/.test(doneSp.status),
              JSON.stringify({ ySp, busy: busySp, done: doneSp }));
      }
      // Joint review PJ24 (PJ13-OUTCOME-NOT-ANNOUNCED-WHEN-AWAY): Enter on the button, then Tab on while the
      // server is slow (4 s). The answer takes no focus, so the slot's live status line says how it ended:
      // for a failure, and for the link.
      for (const fail of [true, false]) {
        await api(ctx, '/__staging/reset', FIX);
        await as(ctx, page, 'division');
        await centre();
        await setLatency(page, 4000);
        if (fail) await api(ctx, '/__staging/failnext', { n: 1 });
        await page.keyboard.press('Enter');
        await page.waitForTimeout(150);
        await page.keyboard.press('Tab');
        await page.waitForTimeout(100);
        await idle(page);
        await setLatency(page, 0);
        const said = await fr().evaluate(sel => { const sl = document.querySelector(sel), st = sl && sl.querySelector('[role=status][aria-live]');
          return { live: st ? st.textContent.trim() : null, focusInSlot: !!sl && sl.contains(document.activeElement),
                   note: !!sl && !!sl.querySelector('.note'), link: !!sl && !!sl.querySelector('a.btn') }; }, SLOT);
        check(fail ? 'decision-link-failure-announced-when-away' : 'decision-link-ready-announced-when-away',
              !said.focusInSlot && (fail ? said.note : said.link) &&
              (fail ? /^No link yet: the Training Decision Record link could not be made\.$/ : /^The Training Decision Record link is ready\./)
                .test(said.live || ''), JSON.stringify(said));
      }
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
    });

    /* ---- a two-key release, both authorisations on file ---- */
    CUR.role = 'division';
    await step('dual-keys-release', async () => {
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['dual-keys'] });
      await as(ctx, page, 'division');
      const heroText = await F(page).locator('#view .hero').first().innerText().catch(() => '');
      // Theo (Paramedic, both keys) and Priya (Advanced EMT, Division key) can both be cleared.
      check('desk-hero-counts-release-with-both-keys-as-ready',
            /2 ready for the truck/.test(heroText) && !/waiting on an authorisation/.test(heroText),
            heroText.replace(/\n/g, ' ').slice(0, 160));
      if (!(await openPersonByName(page, 'Theo Marsh'))) { check('people-picker-has-theo', false, ''); return; }
      const rel = F(page).getByRole('button', { name: /Clear Theo for the truck/ });
      check('release-offered-with-both-keys', (await rel.count()) === 1, '');
      if (!(await rel.count())) return;
      await rel.click();
      await page.waitForTimeout(200);
      const t = await viewText(page);
      check('release-screen-both-keys-on-file', /both authorisations on file/i.test(t), '');
      check('release-screen-no-sideways-scroll', await noSideways(page), '');
      await shot(page, 'release-both-keys', true);
      await F(page).locator('#rel-why').fill('Staging test: completed all phases, skills, and both authorisations.');
      await F(page).locator('#rel-go').click();
      await idle(page); await idle(page);
      const d = report.dialogs.filter(x => x.device === dev && x.step === 'dual-keys-release').map(x => x.message);
      check('release-succeeds-with-both-keys', d.some(m => /cleared for independent partner duty/i.test(m)), JSON.stringify(d).slice(0, 240));
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
    });

    /* ---- D-2: an Advanced EMT is released on the Training Division key alone ---- */
    CUR.role = 'division';
    await step('aemt-one-key-release', async () => {
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
      await as(ctx, page, 'division');
      if (!(await openPersonByName(page, 'Priya Okafor'))) { check('people-picker-has-priya', false, ''); return; }
      const rel = F(page).getByRole('button', { name: /Clear Priya for the truck/ });
      check('aemt-release-offered', (await rel.count()) === 1, '');
      if (!(await rel.count())) return;
      await rel.click();
      await page.waitForTimeout(200);
      const t = await viewText(page);
      check('aemt-release-screen-no-two-key-panel', !/Two authorisations|Cannot be cleared yet/i.test(t) &&
            (await F(page).locator('#rel-why').count()) === 1, t.slice(0, 160).replace(/\n/g, ' '));
      // Priya's caution ("Never evaluated") sits above the reason box. (Checked on
      // the two-key release screen until D-2; Theo there has no caution.)
      const lower = t.toLowerCase();
      const cautionAt = lower.indexOf('before you clear them'), reasonAt = lower.indexOf('why they are cleared');
      check('release-screen-caution-above-reason', cautionAt >= 0 && cautionAt < reasonAt,
            cautionAt < 0 ? 'no caution shown' : '');
      check('aemt-release-screen-no-sideways-scroll', await noSideways(page), '');
      await shot(page, 'release-aemt-one-key', true);
      await F(page).locator('#rel-why').fill('Staging test: Advanced EMT, completed all phases and skills; Division key on file.');
      await F(page).locator('#rel-go').click();
      await idle(page); await idle(page);
      const d = report.dialogs.filter(x => x.device === dev && x.step === 'aemt-one-key-release').map(x => x.message);
      check('aemt-release-succeeds-on-division-key', d.some(m => /cleared for independent partner duty/i.test(m)),
            JSON.stringify(d).slice(0, 240));
      const m = tabRows(await serverState(ctx), '01 TRAINEE MASTER');
      const row = m && m.rows.find(r => r[m.col('TRAINEE')] === 'Priya Okafor');
      const status = row ? String(row[m.col('SET STATUS')]) : '?';
      check('aemt-release-written', /cleared/i.test(status), 'SET STATUS is now ' + status);
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
    });

    /* ---- D10 / rule S: a shift is the FTO's SHIFT on 22 when 01 has none ---- */
    CUR.role = 'supervisor';
    await step('shift-rule-s', async () => {
      // prod-shift: no SHIFT column on 01; Dana Whitlock A and Marcus Vane B on 22; Sam Ledger has no FTO.
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['prod-shift'] });
      await as(ctx, page, 'supervisor');
      const t = await viewText(page);
      check('sup-shift-read-from-fto-roster', /Jamie Rivers/.test(t) && /Alex Bramble/.test(t) && /Theo Marsh/.test(t) &&
            !/Priya Okafor/.test(t), t.slice(0, 160).replace(/\n/g, ' '));
      check('sup-unknown-shift-count-shown', /Shift not recorded/i.test(t) && /1 active trainee has no recorded shift/.test(t),
            (t.match(/[^\n]*no recorded shift[^\n]*/) || [''])[0].slice(0, 160));
      check('sup-unknown-shift-not-named', !/Sam Ledger/.test(t), '');
      check('sup-shift-no-sideways-scroll', await noSideways(page), '');
      await shot(page, 'shift-rule-s-supervisor', true);
      if (dev === 'desktop') {
        const r = await rpcIn(page, 'refreshV1', []);
        const d = (r.ok && r.v && r.v.data) || {};
        check('sup-payload-count-without-names', r.ok && d.noShiftCount === 1 && !/Sam Ledger/.test(JSON.stringify(r.v)),
              'noShiftCount ' + d.noShiftCount + ', listed ' + (d.trainees || []).map(x => x.name).join(', '));
        const rec = await rpcIn(page, 'recordV1', ['Jamie Rivers']);
        check('sup-still-opens-no-record', !rec.ok, JSON.stringify(rec).slice(0, 120));
        await api(ctx, '/__staging/identity', { email: ID.supervisorb });
        const b = await rpcIn(page, 'refreshV1', []);
        const bd = (b.ok && b.v && b.v.data) || {};
        check('sup-b-shift-read-from-fto-roster', (bd.trainees || []).map(x => x.name).join(',') === 'Priya Okafor' &&
              bd.noShiftCount === 1, (bd.trainees || []).map(x => x.name).join(',') + ' / ' + bd.noShiftCount);
      }
      CUR.role = 'division';
      await as(ctx, page, 'division');
      await F(page).getByRole('tab', { name: /People/ }).click();
      await page.waitForTimeout(200);
      const p = await viewText(page);
      const at = p.toLowerCase().indexOf('shift not recorded');
      const part = at < 0 ? '' : p.slice(at, at + 600);
      check('div-people-names-unknown-shift', /Sam Ledger/.test(part) && /shift not recorded/i.test(part) && /no FTO/.test(part),
            part.slice(0, 200).replace(/\n/g, ' '));
      check('div-people-unknown-shift-only-the-unknown', !/Jamie Rivers|Priya Okafor/.test(part), '');
      check('div-people-shift-no-sideways-scroll', await noSideways(page), '');
      await shot(page, 'shift-rule-s-division-people', true);
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
    });

    /* ---- check 3: the Training Division desk lists 17 TRAINEE ARCHIVE, read only ---- */
    CUR.role = 'division';
    await step('archive-list', async () => {
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['archive'] });
      const ARCH_ID = await (async () => (await serverState(ctx)).scriptProperties.PORTAL_TARGET_SPREADSHEET_ID)();
      const openArchived = async () => {
        await F(page).getByRole('tab', { name: /Menu/ }).click();
        await page.waitForTimeout(200);
        const opts = await F(page).locator('#pick-archived option').allTextContents();
        const i = opts.findIndex(o => o.indexOf('Morgan Tally') === 0);
        return { opts, i };
      };
      await as(ctx, page, 'division');
      const { opts, i } = await openArchived();
      check('archive-section-on-division-menu', /Archived/i.test(await viewText(page)) && opts.length === 3,
            JSON.stringify(opts).slice(0, 240));
      check('archive-entry-shows-newest-row-and-count', i > 0 &&
            /Closed \/ Released/.test(opts[i]) && /archived Thu Jul 02 2026/.test(opts[i]) && /2 archive entries/.test(opts[i]),
            i > 0 ? opts[i] : '');
      check('archive-entry-says-also-on-master', opts.some(o => /^Rosa Quill/.test(o) && /also on the trainee master/.test(o)), '');
      const sectionControls = await appFrame(page).evaluate(() => {
        const hs = Array.from(document.querySelectorAll('#view h2'));
        const h = hs.find(x => /^Archived/i.test(x.textContent.trim()));
        if (!h) return null;
        // The section: its heading, the read-only line and the picker (the desk-details
        // toggle after it belongs to the menu, not to this section).
        const out = { tags: [], buttons: 0, inputs: 0, selects: 0 };
        for (let n = h.nextElementSibling; n && n.tagName !== 'H2'; n = n.nextElementSibling) {
          out.tags.push(n.tagName);
          const all = [n].concat(Array.from(n.querySelectorAll('*')));
          all.forEach(e => {
            if (e.tagName === 'BUTTON' || e.tagName === 'A') out.buttons++;
            if (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA') out.inputs++;
            if (e.tagName === 'SELECT') out.selects++;
          });
          if (n.id === 'pick-archived') break;
        }
        return out;
      });
      check('archive-section-has-no-write-controls', !!sectionControls && sectionControls.tags.join(',') === 'P,SELECT' &&
            sectionControls.buttons === 0 && sectionControls.inputs === 0 && sectionControls.selects === 1,
            JSON.stringify(sectionControls));
      check('archive-no-sideways-scroll', await noSideways(page), '');
      await shot(page, 'archive-menu', true);
      if (i > 0) {
        await F(page).locator('#pick-archived').selectOption({ index: i });
        await idle(page);
        const r = await viewText(page);
        check('archive-opens-record-view', /whole record/i.test(r) && /Morgan Tally/.test(r) && /archived-record probe/.test(r),
              r.slice(0, 160).replace(/\n/g, ' '));
        const ctl = await appFrame(page).evaluate(() => ({
          fields: document.querySelectorAll('#view input, #view textarea, #view select').length,
          buttons: Array.from(document.querySelectorAll('#view button')).map(b => b.textContent.trim())
        }));
        check('archive-record-view-read-only', ctl.fields === 0 && ctl.buttons.every(b => /Back|^(Show|Hide) \d+ earlier/.test(b)),
              JSON.stringify(ctl).slice(0, 200));
        await shot(page, 'archive-record', true);
        await F(page).getByRole('button', { name: /Back/ }).first().click();
        await page.waitForTimeout(200);
        check('archive-back-returns-to-menu', (await F(page).locator('#pick-archived').count()) === 1, '');
      } else check('archive-picker-has-morgan', false, JSON.stringify(opts));
      if (dev === 'desktop') {
        // Division only: nobody else is sent the list, and the archived record is refused to them.
        for (const who of ['fto', 'trainee', 'supervisor', 'medical']) {
          await api(ctx, '/__staging/identity', { email: ID[who] });
          const p = await rpcIn(page, 'refreshV1', []);
          check('archive-list-division-only-' + who, p.ok && !('archived' in (p.v.data || {})) &&
                !/Morgan Tally/.test(JSON.stringify(p.v)), '');
        }
        for (const who of ['fto', 'trainee', 'supervisor']) {
          await api(ctx, '/__staging/identity', { email: ID[who] });
          const rec = await rpcIn(page, 'recordV1', ['Morgan Tally']);
          check('archive-record-refused-to-' + who, !rec.ok, JSON.stringify(rec).slice(0, 120));
        }
        // PRODUCTION: listing and opening an archived record writes nothing.
        await api(ctx, '/__staging/mode', { mode: 'PRODUCTION' });
        const before = JSON.stringify((await serverState(ctx)).books[ARCH_ID].sheets);
        await as(ctx, page, 'division');
        const again = await openArchived();
        if (again.i > 0) {
          await F(page).locator('#pick-archived').selectOption({ index: again.i });
          await idle(page);
        }
        const r2 = await viewText(page);
        const after = JSON.stringify((await serverState(ctx)).books[ARCH_ID].sheets);
        check('archive-production-opens-record', again.i > 0 && /archived-record probe/.test(r2), r2.slice(0, 120).replace(/\n/g, ' '));
        check('archive-production-writes-nothing', before === after, before === after ? 'book unchanged' : 'the book changed');
        await shot(page, 'archive-record-production');
        await api(ctx, '/__staging/mode', { mode: 'STAGING' });
      }
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
    });

    /* ---- post-3b I1-I3 and I7 (fixture dup-names): two ACTIVE rows for one
       name (Kai Fern), a re-enrolment with the cleared row above the active
       one (Alex Bramble), a 19 row carrying another trainee's PERSON ID, and
       a combined skills-log response next to a response written twice. ---- */
    await step('dup-names', async () => {
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['dup-names'] });
      const K1_TEXT = 'More than one active trainee row matches this name. The Training Division must correct 01 TRAINEE MASTER first. Nothing was written.';
      const NOTICE = /shares its name with another active enrolment on 01 TRAINEE MASTER/;
      const CAUTION = /active enrolments on 01 TRAINEE MASTER share this name/;
      const PROBE = /Kai Fern probe/;
      /** The K1 note on the page: on screen, inside the width, an alert, readable type. */
      const k1Box = kind => appFrame(page).evaluate(k => {
        const n = document.querySelector('#view [data-k1="' + k + '"]');
        if (!n) return null;
        const r = n.getBoundingClientRect(), cs = getComputedStyle(n), b = n.querySelector('b');
        return { n: document.querySelectorAll('#view [data-k1="' + k + '"]').length, left: r.left, right: r.right,
                 top: r.top + window.scrollY, vw: window.innerWidth, vh: window.innerHeight, role: n.getAttribute('role'),
                 font: parseFloat(cs.fontSize), head: b ? b.innerText : '', headColor: b ? getComputedStyle(b).color : '',
                 border: cs.borderLeftColor, text: n.innerText };
      }, kind);
      const clear = (b, maxTop) => !!b && b.role === 'alert' && b.left >= 0 && b.right <= b.vw + 1 && b.font >= 13 &&
        (maxTop === undefined || b.top < maxTop);
      const boxNote = b => b ? JSON.stringify({ n: b.n, l: Math.round(b.left), r: Math.round(b.right), vw: b.vw,
        top: Math.round(b.top), font: b.font, head: b.head }) : 'no note';
      /** The whole record has painted (PR6, review RV3BI-N4). idle() can read
       *  "nothing in flight" before recordV1 has started, so on a slow device the
       *  checks met "Reading the record...". Wait for the record's K1 caution or
       *  its "submissions on file" line; on a timeout the checks report the screen. */
      const recordPainted = async () => {
        try {
          await appFrame(page).waitForFunction(() => {
            const v = document.getElementById('view');
            const t = (v && v.innerText) || '';
            return /the whole record/i.test(t) && !/Reading the record/.test(t) &&
              (!!v.querySelector('[data-k1="caution"]') || /submissions? on file/.test(t));
          }, null, { timeout: 20000 });
        } catch (e) { /* not painted: the checks below say what is on screen */ }
        await idle(page);
      };

      // The two Kai Ferns: the notice and nothing of either enrolment.
      CUR.role = 'trainee-kai';
      for (const who of (dev === 'desktop' ? ['traineek1', 'traineek2'] : ['traineek1'])) {
        await as(ctx, page, who);
        const t = await viewText(page);
        const b = await k1Box('notice');
        check('k1-trainee-home-notice-' + who, NOTICE.test(t) && /Training Division must correct/.test(t) && /Record held back/i.test(t),
              t.slice(0, 200).replace(/\n/g, ' '));
        check('k1-trainee-home-nothing-else-' + who, !PROBE.test(t) && !/Waiting on you|Dana Whitlock|Marcus Vane|Phase \d|Paramedic|My whole record/.test(t),
              t.slice(0, 200).replace(/\n/g, ' '));
        check('k1-trainee-notice-clear-' + who, clear(b, b && b.vh), boxNote(b));
        check('k1-trainee-no-sideways-scroll-' + who, await noSideways(page), '');
        await shot(page, 'k1-trainee-home-' + who, true);
      }
      const ownRec = await rpcIn(page, 'recordV1', ['Kai Fern']);
      check('k1-trainee-record-is-notice-only', ownRec.ok && ownRec.v.ambiguous === true && ownRec.v.sections.length === 0 &&
            !PROBE.test(JSON.stringify(ownRec.v)), JSON.stringify(ownRec).slice(0, 160));
      await appFrame(page).evaluate(() => openRecord('Kai Fern'));
      await idle(page);
      const tr = await viewText(page);
      check('k1-trainee-record-page-notice', NOTICE.test(tr) && !/submissions? on file|Nothing on file/.test(tr) && !PROBE.test(tr),
            tr.slice(0, 200).replace(/\n/g, ' '));
      check('k1-trainee-record-no-sideways-scroll', await noSideways(page), '');
      await shot(page, 'k1-trainee-record', true);
      if (dev === 'desktop') {
        const w = await rpcIn(page, 'submitReflectionV1', [{ wentWell: 'Staging test.', wasHard: 'b', workOn: 'c' }, 'walk-k1-refl']);
        check('k1-trainee-reflection-refused', !w.ok && w.m === K1_TEXT, JSON.stringify(w).slice(0, 200));
      }

      // Dana Whitlock (Kai Fern #1's officer): one notice, not a card that opens the trainee.
      CUR.role = 'fto';
      await as(ctx, page, 'fto');
      {
        const t = await viewText(page);
        const b = await k1Box('notice');
        const kaiButtons = await appFrame(page).evaluate(() =>
          Array.from(document.querySelectorAll('#view button')).filter(x => /Kai Fern/.test(x.innerText)).length);
        check('k1-fto-list-notice', NOTICE.test(t) && /Kai Fern · Record held back/i.test(t) && b && b.n === 1, boxNote(b));
        check('k1-fto-list-no-kai-card', kaiButtons === 0 && !PROBE.test(t), 'buttons naming Kai Fern: ' + kaiButtons);
        check('k1-fto-notice-clear', clear(b), boxNote(b));
        check('k1-fto-still-lists-alex', /Alex Bramble/.test(t), '');
        check('k1-fto-no-sideways-scroll', await noSideways(page), '');
        await shot(page, 'k1-fto-list', true);
        const pd = await rpcIn(page, 'personDetailV1', ['Kai Fern']);
        check('k1-fto-detail-is-notice-only', pd.ok && pd.v.ambiguous === true && !PROBE.test(JSON.stringify(pd.v)),
              JSON.stringify(pd).slice(0, 160));
      }
      if (dev === 'desktop') {
        // I2: Marcus Vane is on Alex Bramble's CLEARED row only: not Alex's officer.
        CUR.role = 'fto2';
        await as(ctx, page, 'fto2');
        const t = await viewText(page);
        check('k1-fto2-list-leaves-out-cleared-row', !/Alex Bramble/.test(t) && /Kai Fern · Record held back/i.test(t),
              t.slice(0, 200).replace(/\n/g, ' '));
        const a = await rpcIn(page, 'recordV1', ['Alex Bramble']);
        check('k1-fto2-cannot-open-through-cleared-row', !a.ok, JSON.stringify(a).slice(0, 140));
      }

      // Supervisor (A shift): a notice in Everyone, no tile in the strip.
      CUR.role = 'supervisor';
      await as(ctx, page, 'supervisor');
      {
        const t = await viewText(page);
        const b = await k1Box('notice');
        const tiles = await appFrame(page).evaluate(() =>
          Array.from(document.querySelectorAll('#view .strip .tile')).filter(x => /Kai Fern/.test(x.innerText)).length);
        check('k1-supervisor-notice', NOTICE.test(t) && /Kai Fern · Record held back/i.test(t) && !PROBE.test(t) && b && b.n === 1, boxNote(b));
        check('k1-supervisor-no-tile', tiles === 0, 'tiles naming Kai Fern: ' + tiles);
        check('k1-supervisor-notice-clear', clear(b), boxNote(b));
        check('k1-supervisor-alex-on-active-rows-shift', /Alex Bramble/.test(t), '');
        check('k1-supervisor-no-sideways-scroll', await noSideways(page), '');
        await shot(page, 'k1-supervisor', true);
      }

      // The Training Division: the record, under the caution.
      CUR.role = 'division';
      await as(ctx, page, 'division');
      if (await openPersonByName(page, 'Kai Fern')) {
        await idle(page);
        const t = await viewText(page);
        const b = await k1Box('caution');
        check('k1-division-person-caution', CAUTION.test(t) && /Two people, one name/i.test(t) && /Nothing has been merged/.test(t), boxNote(b));
        check('k1-division-person-caution-clear', clear(b, b && b.vh), boxNote(b));
        check('k1-division-person-no-sideways-scroll', await noSideways(page), '');
        await shot(page, 'k1-division-person', true);
        await F(page).getByRole('button', { name: /Their whole record/ }).click();
        await idle(page);
        await recordPainted();
        const r = await viewText(page);
        const rb = await k1Box('caution');
        check('k1-division-record-caution-above-records', CAUTION.test(r) && PROBE.test(r) && !!rb && r.search(CAUTION) < r.search(PROBE),
              r.slice(0, 200).replace(/\n/g, ' '));
        check('k1-division-record-caution-clear', clear(rb, rb && rb.vh), boxNote(rb));
        check('k1-division-record-no-sideways-scroll', await noSideways(page), '');
        await shot(page, 'k1-division-record', true);
      } else check('k1-division-person-picker-has-kai', false, '');
      // I3: the 19 row filed under Jamie Rivers' name with Theo Marsh's PERSON ID is Theo's.
      {
        const jr = await rpcIn(page, 'recordV1', ['Jamie Rivers']);
        const th = await rpcIn(page, 'recordV1', ['Theo Marsh']);
        check('pid-row-not-in-jamies-record', jr.ok && !/PERSON ID probe/.test(JSON.stringify(jr.v)), '');
        check('pid-row-in-theos-record', th.ok && /PERSON ID probe/.test(JSON.stringify(th.v)), '');
      }
      // I7: the Inbox Settle list - a combined response is not a pair; a response written twice is.
      await as(ctx, page, 'division');
      await F(page).getByRole('tab', { name: /Inbox/ }).click();
      await idle(page); await idle(page);
      {
        const ib = await rpcIn(page, 'divisionInboxV1', []);
        const subs = ib.ok ? (ib.v.duplicateSubs || []) : [];
        check('i7-combined-response-not-on-settle', ib.ok && !subs.some(d => /^(ID|RESP):STG-RESP-CMB/.test(d.dupKey)),
              JSON.stringify(subs.map(d => [d.trainee, d.tab, d.dupKey, d.count])));
        check('i7-double-write-still-on-settle', subs.filter(d => /^ID:STG-RESP-DBL/.test(d.dupKey) && d.count === 2).length === 1, '');
        check('k1-settle-lists-kai-once', subs.filter(d => d.trainee === 'Kai Fern').length === 1, '');
        const opts = await F(page).locator('#pick-sameday option').allTextContents();
        const alexEv = opts.filter(o => /^Alex Bramble — Skill logged/.test(o));
        check('i7-inbox-picker-shows-only-the-double-write', opts.length === subs.length + 1 && alexEv.length === 1 &&
              /Tourniquet/.test(alexEv[0]) && /\(2\)$/.test(alexEv[0]), JSON.stringify(opts).slice(0, 300));
        await shot(page, 'i7-inbox', true);
        const i = opts.findIndex(o => /^Alex Bramble — Skill logged/.test(o));
        if (i > 0) {
          await F(page).locator('#pick-sameday').selectOption({ index: i });
          await idle(page); await idle(page);
          const s = await viewText(page);
          check('i7-double-write-pair-opens', /the SAME form response, written twice/.test(s) && /response written twice/.test(s) &&
                !/combined skills log/.test(s), s.slice(0, 200).replace(/\n/g, ' '));
          check('i7-settle-no-sideways-scroll', await noSideways(page), '');
          await shot(page, 'i7-settle-double-write', true);
        }
      }
      if (dev === 'desktop') {
        // Writes keyed by the name refuse and write nothing.
        const snap = async () => {
          const st = await serverState(ctx);
          return JSON.stringify(['01 TRAINEE MASTER', 'PORTAL COACHING', 'PORTAL SETTLEMENTS', 'PORTAL AUDIT'].map(n => tabRows(st, n)));
        };
        const before = await snap();
        const co = await rpcIn(page, 'createCoachingV1', ['Kai Fern', 'Staging test: duplicate-name coaching probe.', 'walk-k1-co']);
        const adv = await rpcIn(page, 'advanceTraineePhaseV1', ['Kai Fern', 'Staging test: requirements reviewed.', 'Phase 2']);
        check('k1-division-writes-refused', !co.ok && co.m === K1_TEXT && !adv.ok && adv.m.indexOf(K1_TEXT) === 0,
              JSON.stringify([co.m, adv.m]).slice(0, 240));
        check('k1-division-refusals-write-nothing', before === (await snap()), '');
      }

      // The Medical Director: the caution above Kai Fern's concern.
      CUR.role = 'medical';
      await as(ctx, page, 'medical');
      {
        const t = await viewText(page);
        const b = await k1Box('caution');
        const nextIsKai = await appFrame(page).evaluate(() => {
          const n = document.querySelector('#view [data-k1="caution"]');
          const x = n && n.nextElementSibling;
          return !!x && /Kai Fern/.test(x.innerText);
        });
        check('k1-md-caution-above-concern', CAUTION.test(t) && nextIsKai, boxNote(b));
        check('k1-md-caution-clear', clear(b), boxNote(b));
        check('k1-md-no-sideways-scroll', await noSideways(page), '');
        await shot(page, 'k1-md-home', true);
        const card = F(page).locator('button.card.act', { hasText: 'Kai Fern' });
        if (await card.count()) {
          await card.first().click();
          await idle(page);
          await recordPainted();
          const r = await viewText(page);
          check('k1-md-record-caution', CAUTION.test(r) && PROBE.test(r) && /urgent concern/i.test(r), r.slice(0, 200).replace(/\n/g, ' '));
          check('k1-md-record-no-sideways-scroll', await noSideways(page), '');
          await shot(page, 'k1-md-record', true);
        } else check('k1-md-kai-case-card', false, t.slice(0, 200).replace(/\n/g, ' '));
      }

      // Alex Bramble re-enrolled: the ACTIVE row, not the cleared row above it.
      CUR.role = 'trainee2';
      await as(ctx, page, 'trainee2');
      {
        const t = await viewText(page);
        check('k1-reenrolled-home-active-row', /Alex Bramble/.test(t) && /Phase 3/.test(t) && !/Phase 4/.test(t) &&
              !/Record held back|Two people, one name/i.test(t), t.slice(0, 200).replace(/\n/g, ' '));
        check('k1-reenrolled-no-sideways-scroll', await noSideways(page), '');
        await shot(page, 'k1-reenrolled-home', true);
      }
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
    });

    /* ---- D11: a listed other spreadsheet in the trash, unopenable or unconfirmed ---- */
    if (dev === 'desktop') {
      await step('other-book', async () => {
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['other-book'] });
        const OTHER = (await serverState(ctx)).scriptProperties.PORTAL_OTHER_SPREADSHEET_IDS || '';
        check('other-book-configured', !!OTHER, '');
        const probe = async () => {
          await api(ctx, '/__staging/identity', { email: ID.division });
          const r = await rpcIn(page, 'recordV1', ['Jamie Rivers']);
          return r.ok && /other-book probe/.test(JSON.stringify(r.v));
        };
        CUR.role = 'division';
        await as(ctx, page, 'division');
        check('other-book-available-rows-merged', await probe(), '');
        check('other-book-available-no-warning', !/PORTAL_OTHER_SPREADSHEET_IDS/.test(await (async () => {
          await as(ctx, page, 'division'); return viewText(page); })()), '');
        const SAYS = {
          trashed: /The other spreadsheet listed in PORTAL_OTHER_SPREADSHEET_IDS[\s\S]{0,80}is in the Google Drive trash[\s\S]*left out of every screen/,
          unavailable: /The other spreadsheet listed in PORTAL_OTHER_SPREADSHEET_IDS cannot be opened[\s\S]*left out of every screen/,
          unconfirmed: /could not confirm that the other spreadsheet listed in PORTAL_OTHER_SPREADSHEET_IDS[\s\S]{0,80}is not in the Drive trash/
        };
        const OWN = { trainee: /My Line/i, fto: /Tonight/i, supervisor: /My shift/i, division: /Division desk/i,
                      medical: /Clinical review/i };
        for (const state of Object.keys(SAYS)) {
          await api(ctx, '/__staging/otherbook', { state });
          for (const who of Object.keys(OWN)) {
            CUR.role = who;
            await as(ctx, page, who);
            const t = await viewText(page);
            check('other-book-' + state + '-said-on-' + who, SAYS[state].test(t) && OWN[who].test(t),
                  (t.match(/[^\n]*PORTAL_OTHER_SPREADSHEET_IDS[^\n]*/) || [t.slice(0, 120)])[0].slice(0, 200));
            check('other-book-' + state + '-no-file-id-' + who, !!OTHER && t.indexOf(OTHER) < 0, '');
            if (state === 'unconfirmed' && (who === 'division' || who === 'medical')) {
              const at = t.indexOf('could not confirm that the other');
              check('other-book-unconfirmed-is-a-note-' + who, at >= 0 && !/Cannot read the record/i.test(t.slice(Math.max(0, at - 40), at)), '');
            }
            if (who === 'trainee' || who === 'division') await shot(page, 'other-book-' + state);
          }
          CUR.role = 'division';
          const merged = await probe();
          check('other-book-' + state + (state === 'unconfirmed' ? '-rows-still-shown' : '-rows-left-out'),
                state === 'unconfirmed' ? merged : !merged, 'other-book probe row ' + (merged ? 'present' : 'absent'));
        }
        const tw = (await serverState(ctx)).tripwires.filter(x => String(x.detail || x.what || '').indexOf(OTHER) >= 0 ||
                                                               JSON.stringify(x).indexOf(OTHER) >= 0);
        check('other-book-never-a-tripwire', tw.length === 0, JSON.stringify(tw).slice(0, 160));
        await api(ctx, '/__staging/otherbook', { state: 'available' });
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
      });
    }

    /* ---- D17: no named role, or an error, means the page may not write ---- */
    if (dev === 'desktop') {
      await step('maywrite-no-role', async () => {
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
        for (const mode of ['LIVE', 'STAGING']) {
          await api(ctx, '/__staging/mode', { mode });
          for (const state of ['available', 'trashed', 'unavailable', 'unconfigured', 'unconfirmed', 'no-master', 'not-tracker']) {
            await api(ctx, '/__staging/book', { state });
            for (const who of ['unnamed', 'stranger', 'division']) {
              CUR.role = who;
              await as(ctx, page, who);
              const pg = await appFrame(page).evaluate(() => ({
                mayWrite: typeof BOOT.mayWrite === 'boolean' ? BOOT.mayWrite : null, canWrite: canWrite() }));
              const r = await rpcIn(page, 'refreshV1', []);
              const err = r.ok ? !!r.v.error : true;
              // A named role on a readable book is the one case that may write.
              const want = who === 'division' && !err;
              check('maywrite-' + mode.toLowerCase() + '-' + state + '-' + who,
                    r.ok && r.v.mayWrite === want && pg.canWrite === want,
                    'refreshV1 mayWrite ' + (r.ok ? r.v.mayWrite : 'n/a') + ', error ' + (r.ok ? JSON.stringify(r.v.error || '').slice(0, 60) : r.m) +
                    ', page canWrite ' + pg.canWrite);
            }
          }
          await api(ctx, '/__staging/book', { state: 'available' });
        }
        // Before the role is resolved (doGet), the page is never told it may write.
        await api(ctx, '/__staging/identity', { email: ID.division });
        const dg = await ctx.request.get(BASE + '/__staging/doget', { headers: { 'x-staging': '1' } });
        const body = String(((await dg.json()) || {}).html || '');
        const m = body.match(/"mayWrite"\s*:\s*(true|false)/);
        check('maywrite-doget-boot-false', !!m && m[1] === 'false', m ? m[0] : body.slice(0, 120));
        await api(ctx, '/__staging/mode', { mode: 'STAGING' });
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
      });
    }

    /* ---- Interface addition C: a sheet read before an advance does not advance twice ---- */
    if (dev === 'desktop') {
      CUR.role = 'division';
      await step('stale-advance', async () => {
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
        await as(ctx, page, 'division');
        if (!(await openPersonByName(page, 'Jamie Rivers'))) { check('people-picker-has-jamie', false, ''); return; }
        const adv = F(page).getByRole('button', { name: /Advance to Phase 3/ });
        check('stale-advance-offered', (await adv.count()) === 1, '');
        if (!(await adv.count())) return;
        // Jamie is advanced from somewhere else while this sheet is up (the
        // same server function, called directly, as an older page would).
        const other = await rpcIn(page, 'advanceTraineePhaseV1', ['Jamie Rivers', 'Staging walkthrough: advanced from another screen.']);
        check('stale-advance-elsewhere-succeeds', other.ok, JSON.stringify(other).slice(0, 160));
        await adv.click();
        await F(page).locator('#adv-why').fill('Staging walkthrough: pressed on the sheet read before that.');
        const nd = report.dialogs.length;
        await F(page).locator('#adv-go').click();
        await idle(page); await idle(page);
        const said = report.dialogs.slice(nd).map(x => x.message);
        // Needs the server side of interface addition C (expected phase on advanceTraineePhaseV1).
        check('stale-advance-refused-as-stale', said.some(m => /is not the phase you were looking at\. Nothing was written\./.test(m)),
              JSON.stringify(said).slice(0, 240));
        const m = tabRows(await serverState(ctx), '01 TRAINEE MASTER');
        const row = m && m.rows.find(r => r[m.col('TRAINEE')] === 'Jamie Rivers');
        const phase = row ? String(row[m.col('CURRENT PHASE')]) : '?';
        check('stale-advance-advanced-once', phase === 'Phase 3', 'CURRENT PHASE is now ' + phase);
        const t = await viewText(page);
        check('stale-advance-desk-read-again', /Division desk/i.test(t) && !/could not refresh/i.test(t),
              t.slice(0, 80).replace(/\n/g, ' '));
        await shot(page, 'stale-advance');
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
      });
    }

    /* ---- review4 UI 1: a write held on an out-of-date page keeps what was typed ---- */
    if (dev === 'desktop') {
      CUR.role = 'division';
      await step('stale-keeps-typed', async () => {
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
        await as(ctx, page, 'division');
        const REASON = 'Staging walkthrough: typed while a menu tool was running.';
        const phaseOf = async () => {
          const m = tabRows(await serverState(ctx), '01 TRAINEE MASTER');
          const row = m && m.rows.find(r => r[m.col('TRAINEE')] === 'Jamie Rivers');
          return row ? String(row[m.col('CURRENT PHASE')]) : '?';
        };
        const until = async (cond, ms) => {
          const t0 = Date.now();
          while (!cond() && Date.now() - t0 < ms) await page.waitForTimeout(100);
          return cond();
        };
        await F(page).getByRole('tab', { name: /Menu/ }).click();
        const tool = F(page).getByRole('button', { name: /Refresh sign-off queue/ });
        if (!(await tool.count())) { check('stale-typed-menu-tool-offered', false, ''); return; }
        // The tool's answer takes 4 s to come back (the shell's slow setting).
        // Meanwhile the chief opens Jamie's Advance and types; then the
        // refresh after the tool fails.
        await setLatency(page, 4000);
        dialogHook = async d => {
          if (d.type() !== 'alert') return;
          dialogHook = null;
          await api(ctx, '/__staging/failnext', { n: 1 });      // the refreshV1 the page calls next
        };
        const nd = report.dialogs.length;
        await tool.click();
        await F(page).getByRole('tab', { name: /People/ }).click();
        const opts = await F(page).locator('#pick-person option').allTextContents();
        await F(page).locator('#pick-person').selectOption({ index: opts.findIndex(o => o.indexOf('Jamie Rivers') === 0) });
        await F(page).getByRole('button', { name: /Advance to Phase 3/ }).click();
        await F(page).locator('#adv-why').fill(REASON);
        const failed = await until(() => report.dialogs.slice(nd).some(x => /could not be refreshed/i.test(x.message)), 20000);
        dialogHook = null;
        await idle(page);
        await setLatency(page, 0);
        check('stale-typed-refresh-failure-only-said', failed, JSON.stringify(report.dialogs.slice(nd).map(x => x.message)).slice(0, 200));
        const typed = () => F(page).locator('#adv-why').inputValue();
        const noteText = () => F(page).locator('#notice').innerText();
        check('stale-typed-form-kept', (await typed()) === REASON && /why you are advancing them/i.test(await viewText(page)), '');
        check('stale-typed-out-of-date-note', /out of date/i.test(await noteText()) && /Read the desk again/i.test(await noteText()),
              (await noteText()).slice(0, 120).replace(/\n/g, ' '));
        const nd2 = report.dialogs.length;
        await F(page).locator('#adv-go').click();
        await idle(page);
        check('stale-typed-write-held', (await phaseOf()) === 'Phase 2' && report.dialogs.length === nd2 &&
              (await typed()) === REASON && /not sent/i.test(await noteText()),
              'CURRENT PHASE ' + (await phaseOf()) + '; ' + (await noteText()).slice(0, 100).replace(/\n/g, ' '));
        await shot(page, 'stale-write-held');
        await F(page).locator('#notice').getByRole('button', { name: /Read the desk again/ }).click();
        await idle(page);
        check('stale-typed-read-again-keeps-form', (await typed()) === REASON && /desk updated/i.test(await noteText()),
              (await noteText()).slice(0, 100).replace(/\n/g, ' '));
        await F(page).locator('#adv-go').click();
        await idle(page); await idle(page);
        const said = report.dialogs.slice(nd2).map(x => x.message);
        check('stale-typed-sent-after-read', (await phaseOf()) === 'Phase 3' && said.some(m => /Phase 3/.test(m)),
              'CURRENT PHASE ' + (await phaseOf()) + '; ' + JSON.stringify(said).slice(0, 160));
        await shot(page, 'stale-sent-after-read');
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
      });
    }

    /* ---- Interface addition A: the server says whether a write would be accepted ---- */
    if (dev === 'desktop') {
      CUR.role = 'division';
      await step('staging-not-on-sandbox', async () => {
        const pageWrite = () => appFrame(page).evaluate(() => ({
          mayWrite: typeof BOOT.mayWrite === 'boolean' ? BOOT.mayWrite : null, canWrite: canWrite() }));
        await as(ctx, page, 'division');
        const on = await pageWrite();
        if (on.mayWrite === null) note('SERVER: refreshV1 sends no mayWrite (older server); the page used the mode test');
        check('page-can-write-on-the-sandbox', on.canWrite === true, JSON.stringify(on));
        await api(ctx, '/__staging/sandbox', { remembered: false });
        await as(ctx, page, 'division');
        const off = await pageWrite();
        const r = await rpcIn(page, 'refreshValidationQueueV1', []);
        check('server-refuses-writes-off-the-sandbox', !r.ok && /not pointed at the remembered staging sandbox/.test(r.m),
              JSON.stringify(r).slice(0, 160));
        check('server-sends-maywrite-false-off-the-sandbox', off.mayWrite === false, JSON.stringify(off));
        const t = await viewText(page);
        check('page-read-only-off-the-sandbox', off.canWrite === false && /Read only/.test(t) &&
              (await F(page).getByRole('button', { name: /^Decide$/ }).count()) === 0, JSON.stringify(off));
        // Review2 UI 1: off the sandbox the footer and chip claim no invented people.
        const footOff = await F(page).locator('#foot').innerText();
        const chipOff = await F(page).locator('#mode').innerText();
        check('footer-off-the-sandbox-claims-no-invented-people',
              !/invented|synthetic|not a personnel record/i.test(footOff) && /not pointed at the staging sandbox/i.test(footOff) &&
              /read only/i.test(footOff), footOff.slice(0, 160));
        check('chip-off-the-sandbox-says-read-only', /staging/i.test(chipOff) && /read only/i.test(chipOff), chipOff);
        check('off-the-sandbox-no-sideways-scroll', await noSideways(page), '');
        await shot(page, 'staging-not-on-sandbox', true);
        await api(ctx, '/__staging/sandbox', { remembered: true });
        await as(ctx, page, 'division');
        const back = await pageWrite();
        check('page-can-write-again-on-the-sandbox', back.canWrite === true &&
              (await F(page).getByRole('button', { name: /^Decide$/ }).count()) > 0, JSON.stringify(back));
        const footOn = await F(page).locator('#foot').innerText();
        check('footer-on-the-sandbox-says-invented-people', /Staging sandbox\. Invented people\./.test(footOn), footOn.slice(0, 160));
      });
    }

    /* ---- the tracker book cannot be read (CONTRACT item 1) ---- */
    const BOOK = {
      trashed: { title: /tracker is in the Drive trash/i, fix: /Restore/ },
      unavailable: { title: /tracker cannot be opened/i, fix: /deleted|sharing/i },
      unconfigured: { title: /not connected to a tracker/i, fix: /Apps Script editor/i },
      // Phase 3b PR1: it opens, but it is not the tracker (NOT_A_TRACKER).
      'no-master': { title: /not pointed at the tracker/i, fix: /Version history/i },
      'not-tracker': { title: /not pointed at the tracker/i, fix: /point the portal at the tracker/i }
    };
    const EMPTY = /Division desk|Queue clear|in training|Tonight|My Line|Clinical review|My shift|not set up yet/i;
    const PR1_STATES = ['no-master', 'not-tracker'];
    for (const state of Object.keys(BOOK)) {
      await step('book-' + state, async () => {
        await api(ctx, '/__staging/book', { state });
        for (const who of (state === 'trashed' || PR1_STATES.indexOf(state) >= 0
          ? ['division', 'medical', 'fto', 'trainee'].concat(PR1_STATES.indexOf(state) >= 0 ? ['supervisor'] : [])
          : ['division', 'medical'])) {
          CUR.role = who;
          await as(ctx, page, who);
          const t = await viewText(page);
          check('book-' + state + '-names-problem', BOOK[state].title.test(t), t.slice(0, 120).replace(/\n/g, ' '));
          check('book-' + state + '-names-fix', /How to fix it/i.test(t) && BOOK[state].fix.test(t), '');
          check('book-' + state + '-no-empty-desk', !EMPTY.test(t), (t.match(EMPTY) || [''])[0]);
          check('book-' + state + '-no-sideways-scroll', await noSideways(page), '');
          await shot(page, 'book-' + state);
        }
        if (PR1_STATES.indexOf(state) >= 0) {
          // A write sent anyway is refused with the reason, and writes nothing.
          CUR.role = 'division';
          await as(ctx, page, 'division');
          const before = JSON.stringify((await (await ctx.request.get(BASE + '/__staging/summary', { headers: { 'x-staging': '1' } })).json()).tabs || []);
          const w = await rpcIn(page, 'refreshValidationQueueV1', []);
          const wm = w.ok ? JSON.stringify(w.v) : String(w.m || '');
          // no-master: the sandbox itself, where STAGING writes - only the
          // missing tab stops it. not-tracker: another book, so the sandbox
          // rule may refuse first; either refusal is right.
          const why = state === 'no-master' ? /not the Field Training tracker/
            : /not the Field Training tracker|not pointed at the remembered staging sandbox/;
          check('book-' + state + '-write-refused', !w.ok && why.test(wm), wm.slice(0, 120));
          const after = JSON.stringify((await (await ctx.request.get(BASE + '/__staging/summary', { headers: { 'x-staging': '1' } })).json()).tabs || []);
          check('book-' + state + '-nothing-written', before === after && before !== '[]', '');
          await api(ctx, '/__staging/book', { state: 'available' });
          // Put back, Try again brings the desk back.
          await F(page).getByRole('button', { name: /Try again/ }).click();
          await settle(page);
          const t2 = await viewText(page);
          check('book-' + state + '-try-again-brings-desk-back', /Division desk/i.test(t2) && !/not pointed at the tracker/i.test(t2),
                t2.slice(0, 80).replace(/\n/g, ' '));
        }
        await api(ctx, '/__staging/book', { state: 'available' });
      });
    }
    /* The book opens but Drive will not say whether it is in the trash: the
       server adds a non-blocking warning to every role's payload. Each role's
       own screen is shown, with the warning on it - plainly, as a note, not
       as "Cannot read the record" (Division and Medical Director too since
       review3 UI 6). */
    await step('book-unconfirmed', async () => {
      // innerText carries the CSS uppercase of the eyebrow, hence /i.
      const OWN = { trainee: /My Line/i, fto: /Tonight/i, supervisor: /My shift/i, division: /Division desk/i,
                    medical: /Clinical review/i };
      await api(ctx, '/__staging/book', { state: 'unconfirmed' });
      for (const who of Object.keys(OWN)) {
        CUR.role = who;
        await as(ctx, page, who);
        const t = await viewText(page);
        check('book-unconfirmed-own-screen-shown', OWN[who].test(t) && !/How to fix it/i.test(t),
              t.slice(0, 120).replace(/\n/g, ' '));
        check('book-unconfirmed-notice-shown', /could not confirm the tracker is not in the Drive trash/i.test(t),
              t.slice(0, 200).replace(/\n/g, ' '));
        check('book-unconfirmed-notice-plain', !/Cannot read the record/i.test(t), '');
        check('book-unconfirmed-no-sideways-scroll', await noSideways(page), '');
        await shot(page, 'book-unconfirmed');
      }
      await api(ctx, '/__staging/book', { state: 'available' });
    });
    CUR.role = 'division';
    await step('book-restored-try-again', async () => {
      await api(ctx, '/__staging/book', { state: 'trashed' });
      await as(ctx, page, 'division');
      await api(ctx, '/__staging/book', { state: 'available' });
      await F(page).getByRole('button', { name: /Try again/ }).click();
      await settle(page);
      const t = await viewText(page);
      check('book-restored-try-again-brings-desk-back', /Division desk/i.test(t) && !/Drive trash/i.test(t), t.slice(0, 80).replace(/\n/g, ' '));
    });

    /* ---- Phase 3c P1, P2: a renamed tab is said on every screen that reads it, never zeros ----
       20 SKILL VALIDATION QUEUE renamed: the Division desk says "Sign-offs
       waiting: not known" (never "Queue clear" / "Ready to clear for the
       truck"), names the tab and the fix; the FTO's trainee sheet says
       "Waiting on Division Not known". 02 FTO SHIFT EVAL RAW renamed: the
       trainee, the FTO and the supervisor are told, with "Not read" / "not
       read" in place of the counts, and no "never evaluated", "Shift quiet",
       "Nothing overdue" or "all quiet". Put back, each screen reads as before. */
    await step('tab-renamed', async () => {
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
      const CLEAR = /Queue clear|Ready to clear for the truck|Nothing waiting|No sign-off waiting/i;
      await api(ctx, '/__staging/tab', { tab: '20 SKILL VALIDATION QUEUE', state: 'renamed' });
      CUR.role = 'division';
      await as(ctx, page, 'division');
      let t = await viewText(page);
      check('tab-renamed-20-desk-not-known', /Sign-offs waiting: not known/i.test(t) && !CLEAR.test(t),
            (t.match(CLEAR) || [t.slice(0, 120)])[0].replace(/\n/g, ' '));
      check('tab-renamed-20-desk-names-tab-and-fix', /20 SKILL VALIDATION QUEUE is not in this spreadsheet/i.test(t) &&
            /gives it back its name/i.test(t), '');
      check('tab-renamed-20-no-sideways-scroll', await noSideways(page), '');
      await shot(page, 'tab-renamed-20-desk');
      CUR.role = 'fto';
      await as(ctx, page, 'fto');
      t = await viewText(page);
      check('tab-renamed-20-fto-told', /Not read/i.test(t) && /20 SKILL VALIDATION QUEUE/i.test(t), '');
      await F(page).locator('button.card.act').first().click();
      await page.waitForTimeout(300);
      await idle(page);
      t = await viewText(page);
      check('tab-renamed-20-fto-sheet-waiting-not-known', /Waiting on Division\s*Not known/i.test(t), '');
      check('tab-renamed-20-fto-sheet-no-sideways-scroll', await noSideways(page), '');
      await shot(page, 'tab-renamed-20-fto-sheet');
      await api(ctx, '/__staging/tab', { tab: '20 SKILL VALIDATION QUEUE', state: 'present' });

      await api(ctx, '/__staging/tab', { tab: '02 FTO SHIFT EVAL RAW', state: 'renamed' });
      const NAMED = /02 FTO SHIFT EVAL RAW is not in this spreadsheet/i;
      CUR.role = 'trainee';
      await as(ctx, page, 'trainee');
      t = await viewText(page);
      check('tab-renamed-02-trainee-told', NAMED.test(t) && /Not read\s*shifts evaluated/i.test(t) &&
            !/No evaluation on file yet/i.test(t) && /Last evaluation\s*Not known/i.test(t), '');
      check('tab-renamed-02-trainee-no-sideways-scroll', await noSideways(page), '');
      await shot(page, 'tab-renamed-02-trainee');
      CUR.role = 'fto';
      await as(ctx, page, 'fto');
      t = await viewText(page);
      check('tab-renamed-02-fto-told', NAMED.test(t) && /Evaluations not read/i.test(t) &&
            !/Shift quiet|Nothing overdue|Never evaluated|\b0 evals\b|files? due/i.test(t),
            (t.match(/Shift quiet|Nothing overdue|Never evaluated|\b0 evals\b|files? due/i) || [''])[0]);
      check('tab-renamed-02-fto-no-sideways-scroll', await noSideways(page), '');
      await shot(page, 'tab-renamed-02-fto');
      CUR.role = 'supervisor';
      await as(ctx, page, 'supervisor');
      t = await viewText(page);
      check('tab-renamed-02-supervisor-told', NAMED.test(t) && /evaluations not read/i.test(t) &&
            !/all quiet|Get an evaluation on the board/i.test(t), '');
      check('tab-renamed-02-supervisor-no-sideways-scroll', await noSideways(page), '');
      await shot(page, 'tab-renamed-02-supervisor');
      await api(ctx, '/__staging/tab', { tab: '02 FTO SHIFT EVAL RAW', state: 'present' });

      CUR.role = 'division';
      await as(ctx, page, 'division');
      t = await viewText(page);
      check('tab-put-back-desk-as-before', /2 sign-offs waiting/i.test(t) && !/not known/i.test(t) && !/not in this spreadsheet/i.test(t), '');
      CUR.role = 'trainee';
      await as(ctx, page, 'trainee');
      t = await viewText(page);
      check('tab-put-back-trainee-as-before', !/Not read/i.test(t) && /shifts evaluated/i.test(t), '');
    });

    /* ---- Cleanup P5: rule G overrides, rule V under the page, rule W repeats ----
       Fixture gate-override: an OPEN request for Jamie Rivers' 12-lead
       acquisition, IN PROGRESS on the matrix with counts that meet the bars,
       behind the seed's READY requests (Tourniquet, Intubation). */
    {
      const MARK = '[THRESHOLD OVERRIDE]';
      // A tab the portal makes on its first write (PORTAL ACKNOWLEDGEMENTS) reads as empty until then.
      const rowsIn = async name => tabRows(await serverState(ctx), name) || { headers: [], rows: [], col: () => -1 };
      const said = from => report.dialogs.slice(from).map(x => x.message);
      const cardText = async (pg, skill) => {
        const c = F(pg).locator('#view button.card.act', { hasText: skill });
        return (await c.count()) ? (await c.first().innerText()).replace(/\s+/g, ' ') : '';
      };
      CUR.role = 'division';
      await step('gate-desk-card', async () => {
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['gate-override'] });
        await as(ctx, page, 'division');
        const t12 = await cardText(page, '12-lead acquisition');
        check('gate-desk-card-not-marked-ready', /Not marked ready for validation/.test(t12) && /IN PROGRESS/.test(t12) &&
              /approval only as an override/.test(t12), t12.slice(0, 160));
        const tIn = await cardText(page, 'Intubation');
        check('gate-desk-ready-card-plain', /Intubation/.test(tIn) && !/Not marked ready|override/.test(tIn), tIn.slice(0, 120));
        check('gate-desk-no-sideways-scroll', await noSideways(page), '');
        await shot(page, 'gate-desk', true);
      });
      await step('gate-person-screen', async () => {
        if (!(await openPersonByName(page, 'Jamie Rivers'))) { check('gate-person-opened', false, 'no Jamie Rivers in the picker'); return; }
        const rows = await appFrame(page).evaluate(() => Array.from(document.querySelectorAll('#view .card')).map(c => ({
          text: c.innerText.replace(/\s+/g, ' '),
          buttons: Array.from(c.querySelectorAll('button')).map(b => b.innerText.trim()) })));
        const r12 = rows.find(r => /^12-lead acquisition/.test(r.text));
        const rIn = rows.find(r => /^Intubation/.test(r.text));
        check('gate-person-row-not-marked-ready', !!r12 && /has not marked this skill ready for validation/.test(r12.text) &&
              /information only/.test(r12.text) && r12.buttons.length === 1 && /^Approve as override/.test(r12.buttons[0]),
              JSON.stringify(r12 || null).slice(0, 200));
        check('gate-person-ready-row-accept', !!rIn && rIn.buttons.includes('Accept on tracker') && !/override/.test(rIn.buttons.join(' ')),
              JSON.stringify(rIn || null).slice(0, 160));
        await shot(page, 'gate-person', true);
        await appFrame(page).evaluate(() => {
          const b = Array.from(document.querySelectorAll('#view button')).find(x =>
            /12-lead acquisition/.test(x.getAttribute('onclick') || '') && /Approve as override/.test(x.innerText));
          if (b) b.click();
        });
        await page.waitForTimeout(250);
        const t = await viewText(page);
        const go = (await F(page).locator('#acceptGo').count()) ? await F(page).locator('#acceptGo').innerText() : '';
        check('gate-person-override-screen', go === 'Approve as override' && /Not marked ready for validation/i.test(t) &&
              t.indexOf(MARK) >= 0 && !/Accept on tracker/.test(t), go + ' | ' + t.slice(0, 120).replace(/\n/g, ' '));
        check('gate-person-no-sideways-scroll', await noSideways(page), '');
        await shot(page, 'gate-person-override');
      });
      await step('gate-decision-override', async () => {
        await as(ctx, page, 'division');
        await F(page).locator('#view button.card.act', { hasText: '12-lead acquisition' }).first().click();
        await page.waitForTimeout(250);
        const t = await viewText(page);
        const ap = await F(page).locator('#ap').innerText();
        check('gate-decision-only-override', ap === 'Approve as override' && !/Approve sign-off/.test(t) &&
              /Not marked ready for validation/i.test(t) && t.indexOf(MARK) >= 0, ap + ' | ' + t.slice(0, 120).replace(/\n/g, ' '));
        // What Approve as override sends (review F1): the reason with the one
        // marker in front (withOverride_) and expect.gate 'override'.
        const c = await appFrame(page).evaluate(() => ({ row: S.ctx.row, requestId: S.ctx.requestId, expect: signoffExpect_('override') }));
        const n0 = (await rowsIn('21 SKILL SIGN-OFF LOG')).rows.length;
        const BAD = [['marker-only', MARK], ['lookalike-marker-only', '[threshold  override]'], ['marker-and-dots', MARK + ' ........'],
                     ['invisible-only', '​'.repeat(12)], ['soft-hyphens-only', '­'.repeat(12)],
                     ['fullwidth-marker-only', '\uFF3B\uFF34\uFF28\uFF32\uFF25\uFF33\uFF28\uFF2F\uFF2C\uFF24\u3000\uFF2F\uFF36\uFF25\uFF32\uFF32\uFF29\uFF24\uFF25\uFF3D'],
                     ['circled-digits', '\u2460\u2461\u2462\u2463\u2464\u2465\u2466\u2467']];
        for (const [label, v] of BAD) {
          await F(page).locator('#why').fill(v);
          await page.waitForTimeout(80);
          const held = await F(page).locator('#ap').isDisabled();
          const sent = await appFrame(page).evaluate(w => withOverride_(w.trim()), v);
          const r = await rpcIn(page, 'approveSignoffV1', [c.row, sent, c.requestId, c.expect]);
          check('gate-reason-' + label + '-refused', held && !r.ok && /Nothing was written/.test(r.m || ''),
                'button ' + (held ? 'held' : 'USABLE') + '; server: ' + (r.ok ? 'WROTE' : String(r.m || '').slice(0, 90)));
        }
        check('gate-refused-reasons-wrote-nothing', (await rowsIn('21 SKILL SIGN-OFF LOG')).rows.length === n0, '');
        check('gate-decision-no-sideways-scroll', await noSideways(page), '');
        await shot(page, 'gate-decision-held');
        await F(page).locator('#why').fill('Staging test: observed directly on two separate shifts; approved as an override.');
        const nd = report.dialogs.length;
        await F(page).locator('#ap').click();
        await idle(page); await idle(page);
        const log = await rowsIn('21 SKILL SIGN-OFF LOG');
        const last = log.rows[log.rows.length - 1] || [];
        const rat = String(last[log.col('RATIONALE')] || '');
        check('gate-override-recorded-and-stamped', log.rows.length === n0 + 1 && last[log.col('SKILL')] === '12-lead acquisition' &&
              rat.indexOf(MARK + ' Staging test') === 0 && said(nd).some(m => /Accepted on the tracker/.test(m)),
              rat.slice(0, 90) + ' | ' + JSON.stringify(said(nd)).slice(0, 120));
        await shot(page, 'gate-after-override');
      });
      await step('gate-rule-v-rows-moved', async () => {
        await as(ctx, page, 'division');
        await F(page).getByRole('button', { name: /^Decide$/ }).first().click();
        await page.waitForTimeout(250);
        const skill = await appFrame(page).evaluate(() => S.ctx && S.ctx.skill);
        await F(page).locator('#why').fill('Staging test: evidence meets the catalog bar on separate days.');
        const n0 = (await rowsIn('21 SKILL SIGN-OFF LOG')).rows.length;
        // Staging controls > Move queue rows: the queue changes under the open page (not reloaded).
        await page.evaluate(() => { document.getElementById('stg-more').open = true; });
        await page.locator('#stg-queue').click();
        await page.waitForTimeout(400);
        await page.evaluate(() => { document.getElementById('stg-more').open = false; });
        const still = await F(page).locator('#ap').count();
        const nd = report.dialogs.length;
        await F(page).locator('#ap').click();
        await idle(page); await idle(page);
        const d = said(nd);
        check('gate-rule-v-refused', still === 1 && d.some(m => m.indexOf('This request has changed since you opened it. Nothing was written.') >= 0),
              (skill || '') + ' | ' + JSON.stringify(d).slice(0, 200));
        check('gate-rule-v-wrote-nothing', (await rowsIn('21 SKILL SIGN-OFF LOG')).rows.length === n0, '');
        const t = await viewText(page);
        const apLeft = await F(page).locator('#ap').count();
        check('gate-rule-v-desk-read-again', apLeft === 0 && /Division desk/i.test(t) && !!skill && t.indexOf(skill) >= 0,
              'Approve left on screen: ' + apLeft + ' | ' + t.slice(0, 100).replace(/\n/g, ' '));
        await shot(page, 'gate-rule-v-refused');
      });
      /* Review F1 (the review's browser repro): a plain approval prepared on
         the READY Intubation card, its words mentioning "threshold override";
         then the matrix stops calling it READY under the open page. The
         click is refused as changed, nothing is written (no override stamp),
         and the desk is read again, now offering only the override. */
      const CHANGED = 'This request has changed since you opened it. Nothing was written.';
      await step('gate-phrase-not-ready-now', async () => {
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['gate-override'] });
        await as(ctx, page, 'division');
        await F(page).locator('#view button.card.act', { hasText: 'Intubation' }).first().click();
        await page.waitForTimeout(250);
        const ap = await F(page).locator('#ap').innerText();
        const why = 'Staging test: bars met on two shifts, no threshold override needed.';
        await F(page).locator('#why').fill(why);
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['gate-override', 'gate-not-ready-now'] });
        const n0 = (await rowsIn('21 SKILL SIGN-OFF LOG')).rows.length;
        const nd = report.dialogs.length;
        await F(page).locator('#ap').click();
        await idle(page); await idle(page);
        const d = said(nd);
        check('gate-phrase-plain-label-was', ap === 'Approve sign-off', ap);
        check('gate-phrase-refused-as-changed', d.some(m => m.indexOf(CHANGED) === 0 && /IN PROGRESS/.test(m)),
              JSON.stringify(d).slice(0, 200));
        const log = await rowsIn('21 SKILL SIGN-OFF LOG');
        check('gate-phrase-wrote-nothing', log.rows.length === n0,
              n0 + ' -> ' + log.rows.length + (log.rows.length > n0 ? ' | stored ' + String(log.rows[log.rows.length - 1][log.col('RATIONALE')]).slice(0, 90) : ''));
        const t = await viewText(page);
        const apLeft = await F(page).locator('#ap').count();
        const tIn = await cardText(page, 'Intubation');
        check('gate-phrase-desk-read-again', apLeft === 0 && /Division desk/i.test(t) &&
              /Not marked ready for validation/.test(tIn) && /approval only as an override/.test(tIn), tIn.slice(0, 140));
        check('gate-phrase-no-sideways-scroll', await noSideways(page), '');
        await shot(page, 'gate-phrase-refused', true);
      });
      /* Review I6R1-a (P11+ round 2): the page no longer answers a marked
         reason itself. It sends it; while the skill is READY the server's I6
         refusal is shown on the same screen with the reason kept, and once
         the matrix stops calling it READY under the open page the server's
         rule V refusal is shown and the desk read again. No alert says the
         skill is ready for validation when it is not. */
      await step('gate-marker-server-decides', async () => {
        const I6 = 'This skill is ready for validation, so this is not an override. Remove ' + MARK +
          ' from the reason and try again. Nothing was written.';
        const why = MARK + ' Staging test: observed on two separate shifts.';
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['gate-override'] });
        await as(ctx, page, 'division');
        await F(page).locator('#view button.card.act', { hasText: 'Intubation' }).first().click();
        await page.waitForTimeout(250);
        const ap = await F(page).locator('#ap').innerText();
        await F(page).locator('#why').fill(why);
        const n0 = (await rowsIn('21 SKILL SIGN-OFF LOG')).rows.length;
        let nd = report.dialogs.length;
        await F(page).locator('#ap').click();
        await idle(page); await idle(page);
        const d1 = said(nd);
        const kept = (await F(page).locator('#why').count()) ? await F(page).locator('#why').inputValue() : '';
        check('gate-marker-ready-server-i6', ap === 'Approve sign-off' && d1.length === 1 && d1[0] === I6,
              ap + ' | ' + JSON.stringify(d1).slice(0, 200));
        check('gate-marker-ready-screen-and-reason-kept', kept === why && (await F(page).locator('#ap').count()) === 1,
              JSON.stringify(kept).slice(0, 80));
        check('gate-marker-ready-wrote-nothing', (await rowsIn('21 SKILL SIGN-OFF LOG')).rows.length === n0, '');
        await shot(page, 'gate-marker-i6');
        // The matrix stops calling Intubation READY under the open page.
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['gate-override', 'gate-not-ready-now'] });
        const n1 = (await rowsIn('21 SKILL SIGN-OFF LOG')).rows.length;
        nd = report.dialogs.length;
        await F(page).locator('#ap').click();
        await idle(page); await idle(page);
        const d2 = said(nd);
        check('gate-marker-not-ready-server-rule-v', d2.length === 1 && d2[0].indexOf(CHANGED) === 0 && /IN PROGRESS/.test(d2[0]),
              JSON.stringify(d2).slice(0, 200));
        check('gate-marker-never-claims-ready', !d2.some(m => /ready for validation, so this is not an override/.test(m)),
              JSON.stringify(d2).slice(0, 200));
        check('gate-marker-not-ready-wrote-nothing', (await rowsIn('21 SKILL SIGN-OFF LOG')).rows.length === n1, '');
        const tIn = await cardText(page, 'Intubation');
        check('gate-marker-desk-read-again', (await F(page).locator('#ap').count()) === 0 &&
              /Not marked ready for validation/.test(tIn) && /approval only as an override/.test(tIn), tIn.slice(0, 140));
        await shot(page, 'gate-marker-rule-v', true);
      });
      /* Review F1: an override keeps the person's words; the marker goes in front once. */
      await step('gate-override-words-kept', async () => {
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['gate-override'] });
        await as(ctx, page, 'division');
        await F(page).locator('#view button.card.act', { hasText: '12-lead acquisition' }).first().click();
        await page.waitForTimeout(250);
        const why = 'Staging test: not a threshold override in the usual sense; watched it myself twice.';
        await F(page).locator('#why').fill(why);
        const n0 = (await rowsIn('21 SKILL SIGN-OFF LOG')).rows.length;
        await F(page).locator('#ap').click();
        await idle(page); await idle(page);
        const log = await rowsIn('21 SKILL SIGN-OFF LOG');
        const rat = String((log.rows[log.rows.length - 1] || [])[log.col('RATIONALE')] || '');
        check('gate-override-words-kept', log.rows.length === n0 + 1 && rat === MARK + ' ' + why, rat.slice(0, 120));
      });
      /* Review F3: READY FOR VALIDATION with SIGN-OFF EXPIRED is a revalidation, not signed off. */
      await step('gate-expired-revalidation', async () => {
        await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: ['signoff-expired'] });
        await as(ctx, page, 'division');
        const tIn = await cardText(page, 'Intubation');
        check('gate-expired-card-plain', /Intubation/.test(tIn) && !/Already signed off/.test(tIn) && !/override/.test(tIn),
              tIn.slice(0, 140));
        await F(page).locator('#view button.card.act', { hasText: 'Intubation' }).first().click();
        await page.waitForTimeout(250);
        const skill = await appFrame(page).evaluate(() => S.ctx && S.ctx.skill);
        const ap = await F(page).locator('#ap').innerText();
        check('gate-expired-plain-approve', skill === 'Intubation' && ap === 'Approve sign-off', skill + ' | ' + ap);
        const why = 'Staging test: revalidated on two separate shifts.';
        await F(page).locator('#why').fill(why);
        const n0 = (await rowsIn('21 SKILL SIGN-OFF LOG')).rows.length;
        await F(page).locator('#ap').click();
        await idle(page); await idle(page);
        const log = await rowsIn('21 SKILL SIGN-OFF LOG');
        const rat = String((log.rows[log.rows.length - 1] || [])[log.col('RATIONALE')] || '');
        check('gate-expired-recorded-plain', log.rows.length === n0 + 1 && rat === why, rat.slice(0, 100));
        await shot(page, 'gate-expired-revalidated', true);
      });
      /* Rule W: the same write from a second tab says "Already saved" and writes nothing. */
      const twoTabs = async (who, open, fill, send, tab, label, okRe) => {
        const p2 = await ctx.newPage();
        wire(p2);
        await as(ctx, page, who);
        await p2.goto(BASE + '/');
        await settle(p2);
        await open(page); await open(p2);
        await fill(page); await fill(p2);
        const n0 = (await rowsIn(tab)).rows.length;
        const nd = report.dialogs.length;
        await send(page); await idle(page); await idle(page);
        const first = said(nd);
        const nd2 = report.dialogs.length;
        await send(p2); await idle(p2); await idle(p2);
        const second = said(nd2);
        const n1 = (await rowsIn(tab)).rows.length;
        check('rule-w-' + label + '-first-saved', n1 === n0 + 1 && (!okRe || first.some(m => okRe.test(m)) || okRe.test(await viewText(page))),
              n0 + ' -> ' + n1 + ' | ' + JSON.stringify(first).slice(0, 120));
        check('rule-w-' + label + '-repeat-already-saved', second.some(m => /^Already saved\./.test(m)) && n1 === n0 + 1,
              JSON.stringify(second).slice(0, 160));
        await shot(p2, 'rule-w-' + label);
        await p2.close();
      };
      CUR.role = 'trainee';
      await step('rule-w-reflection', async () => {
        await twoTabs('trainee',
          async pg => { await F(pg).locator('button.go-btn', { hasText: 'File it' }).first().click(); await pg.waitForTimeout(200); },
          async pg => { await F(pg).locator('#q1').fill('Staging test: rule W, the same reflection from two tabs.'); },
          async pg => { await F(pg).locator('#send').click(); },
          '03 SELF-REFLECTION RAW', 'reflection', /Submitted/);
      });
      CUR.role = 'fto';
      await step('rule-w-coaching', async () => {
        await twoTabs('fto',
          async pg => { await F(pg).locator('#view button.card.act', { hasText: 'Jamie Rivers' }).first().click(); await idle(pg); },
          async pg => { await F(pg).locator('#coach-note').fill('Staging test: rule W, the same coaching note from two tabs.'); },
          async pg => { await F(pg).locator('#coach-go').click(); },
          'PORTAL COACHING', 'coaching', /Coaching filed/);
      });
      CUR.role = 'division';
      await step('rule-w-acknowledgement', async () => {
        await twoTabs('division',
          async pg => {
            await F(pg).getByRole('tab', { name: /Moves/ }).click();
            await pg.waitForTimeout(250);
            await F(pg).locator('.pane button.card.act').first().click();
            await idle(pg);
            await F(pg).getByRole('button', { name: /I have seen this/ }).first().click();
            await pg.waitForTimeout(200);
          },
          async pg => { await F(pg).locator('#ackwhy').fill('Staging test: rule W, the same acknowledgement from two tabs.'); },
          async pg => { await F(pg).locator('#ackgo').click(); },
          'PORTAL ACKNOWLEDGEMENTS', 'acknowledgement', null);
      });
      await api(ctx, '/__staging/reset', { clock: SANDBOX_CLOCK || null, fixtures: [] });
    }

    {
      // U3 (v5): the Back control, on every screen of this device that was photographed.
      CUR.role = 'all'; CUR.step = 'back-targets';
      const all = BACKS[dev] || [];
      const short = all.filter(b => b.h < 44);
      const kinds = [...new Set(all.map(b => b.t))];
      check('back-button-at-least-44px-on-every-screen', all.length >= 10 && !short.length,
        all.length + ' measured (' + kinds.join(', ') + '), min ' + (all.length ? Math.min.apply(null, all.map(b => b.h)) : '-') +
        (short.length ? '; under 44: ' + short.slice(0, 3).map(b => b.role + '/' + b.step + ' ' + b.w + 'x' + b.h).join(', ') : ''));
    }

    await ctx.close();
  }

  /* ---------------------- persistence across a restart -------------------- */
  CUR = { device: 'desktop', role: 'trainee', step: 'server-restart' };
  {
    // A distinctive write as the FTO, then kill the server and start a new one on the same state dir.
    const ctx = await browser.newContext();
    const hdr = { 'x-staging': '1', 'content-type': 'application/json' };
    await ctx.request.post(BASE + '/__staging/identity', { headers: hdr, data: JSON.stringify({ email: ID.fto }) });
    const w = await (await ctx.request.post(BASE + '/__staging/rpc', { headers: hdr,
      data: JSON.stringify({ fn: 'createCoachingV1', args: ['Jamie Rivers', 'Persistence probe: written before a server restart.'] }) })).json();
    check('restart-probe-write', w.ok, JSON.stringify(w.error || ''));
    await ctx.close();
  }
  child.kill();
  await new Promise(r => setTimeout(r, 400));
  const restarted = await new Promise((resolve, reject) => {
    const c = fork(path.join(__dirname, 'server.js'), ['--port', '0', '--state-dir', stateDir, '--quiet'],
      { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    c.on('message', m => { if (m && m.port) resolve({ child: c, port: m.port }); });
    c.on('exit', code => reject(new Error('restart exited ' + code)));
  });
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1, timezoneId: 'America/New_York' });
    const B2 = 'http://127.0.0.1:' + restarted.port;
    await ctx.request.post(B2 + '/__staging/identity', { headers: { 'x-staging': '1', 'content-type': 'application/json' },
      data: JSON.stringify({ email: ID.trainee }) });
    const p = await ctx.newPage();
    await p.goto(B2 + '/');
    await p.waitForFunction(() => document.documentElement.getAttribute('data-stg-loaded') === '1');
    await p.frameLocator('#stg-app').locator('#view .hero h1').waitFor();
    await p.waitForFunction(() => { const d = document.getElementById('stg-app').contentDocument;
      return d && d.getElementById('view') && !/Opening/.test(d.getElementById('view').innerText); });
    await p.waitForTimeout(500);
    const t = await p.frameLocator('#stg-app').locator('#view').innerText();
    check('state-survives-server-restart', /Persistence probe/.test(t), /Persistence probe/.test(t) ? 'probe note visible after restart' : t.slice(0, 200));
    await ctx.close();
  }
  restarted.child.kill();

  /* --------------------- the single-file demo, offline -------------------- */
  const DEMO = path.join(__dirname, 'dist', 'scems-staging-demo.html');
  if (fs.existsSync(DEMO)) {
    for (const dev of ['desktop', 'phone']) {
      CUR = { device: dev, role: 'demo', step: 'demo' };
      const ctx = await browser.newContext(Object.assign({}, DEV[dev], { timezoneId: 'America/New_York' }));
      const ext = [];
      ctx.on('request', r => { const u = r.url(); if (!/^(file|data|about|blob):/.test(u)) ext.push(u); });
      const p = await ctx.newPage();
      p.on('dialog', d => d.accept());
      await p.goto('file://' + DEMO);
      await p.frameLocator('#stg-app').locator('#view .hero').first().waitFor({ timeout: 20000 });
      const banner = await p.locator('#stg-banner').innerText();
      check('demo-banner', /STAGING\s+—\s+SYNTHETIC DATA\s+—\s+NOT CONNECTED TO PRODUCTION/i.test(banner), banner);
      const roles = await p.locator('#stg-role optgroup[label="Roles"] option').evaluateAll(os => os.map(o => o.dataset.role));
      check('demo-role-switcher-has-five-roles',
            ['TRAINEE', 'FTO', 'TRAINING_DIVISION', 'SUPERVISOR', 'MEDICAL_DIRECTOR'].every(r => roles.includes(r)), roles.join(','));
      for (const r of ['trainee', 'fto', 'division', 'supervisor', 'medical']) {
        CUR.role = 'demo-' + r;
        await p.selectOption('#stg-role', ID[r]);
        await p.waitForFunction(() => { const d = document.getElementById('stg-app').contentDocument;
          const v = d && d.getElementById('view'); return v && !/Opening…|Loading Field Training|Starting…/.test(v.innerText)
            && document.documentElement.getAttribute('data-stg-inflight') === '0'; }, null, { timeout: 20000 });
        await p.waitForTimeout(500);
        const file = name('home');
        await p.screenshot({ path: file });
        report.screenshots.push(file);
      }
      check('demo-makes-no-external-requests', ext.length === 0, ext.slice(0, 5).join(' '));
      await ctx.close();
    }
    // Joint review PJ36 (RVW-1-TZ-CHIPS). The demo seeds its workbook in the browser and its sandbox clock is a fixed
    // instant, so what the Medical Director sees must not depend on the viewer's time zone: the same summary line and
    // the same Theo Marsh and Jamie Rivers chips in UTC (where this walkthrough runs) and in Eastern time (the portal's
    // own zone), with one decision overdue and one due at the sandbox clock.
    const mdIn = {};
    for (const tz of ['UTC', 'America/New_York']) {
      CUR = { device: 'desktop', role: 'demo-medical', step: 'demo-time-zone' };
      const ctx = await browser.newContext(Object.assign({}, DEV.desktop, { timezoneId: tz }));
      const p = await ctx.newPage();
      p.on('dialog', d => d.accept());
      await p.goto('file://' + DEMO);
      await p.frameLocator('#stg-app').locator('#view .hero').first().waitFor({ timeout: 20000 });
      const settled = () => p.waitForFunction(() => { const d = document.getElementById('stg-app').contentDocument;
        const v = d && d.getElementById('view'); return v && !/Opening\u2026|Loading Field Training|Starting\u2026/.test(v.innerText)
          && document.documentElement.getAttribute('data-stg-inflight') === '0'; }, null, { timeout: 20000 });
      await p.click('#stg-more summary');
      await p.selectOption('#stg-clock', 'sandbox');
      await p.waitForTimeout(300);
      await settled();
      await p.selectOption('#stg-role', ID.medical);
      await p.waitForTimeout(300);
      await settled();
      const v = p.frameLocator('#stg-app').locator('#view');
      await v.locator('.card', { hasText: 'Theo Marsh' }).locator('.hd .chip', { hasText: /due/i }).first().waitFor({ timeout: 20000 });
      const flat = s => String(s).replace(/\s+/g, ' ').trim();
      const chip = async who => flat(await v.locator('.card', { hasText: who }).locator('.hd .chip', { hasText: /due/i }).first().innerText());
      mdIn[tz] = { summary: flat(await v.locator('.hero .sub').first().innerText()), theo: await chip('Theo Marsh'),
                   jamie: await chip('Jamie Rivers') };
      const file = name('md-' + tz.replace(/\W+/g, '-').toLowerCase());
      await p.screenshot({ path: file });
      report.screenshots.push(file);
      await ctx.close();
    }
    CUR = { device: 'desktop', role: 'demo-medical', step: 'demo-time-zone' };
    check('demo-md-chips-same-in-every-time-zone',
          JSON.stringify(mdIn.UTC) === JSON.stringify(mdIn['America/New_York']), JSON.stringify(mdIn));
    const et = mdIn['America/New_York'];
    check('demo-md-one-overdue-one-due-in-eastern-time',
          / \u00b7 1 overdue$/i.test(et.summary) && /^overdue \u00b7 \d+ h past due$/i.test(et.theo) && /^due \u00b7 \d+ h left$/i.test(et.jamie),
          JSON.stringify(et));
  } else {
    note('dist/scems-staging-demo.html not built; run node staging/build-demo.js first');
  }
  await browser.close();

  report.finished = new Date().toISOString();
  report.summary = {
    checks: report.checks.length,
    failed: report.checks.filter(c => !c.pass).length,
    screenshots: report.screenshots.length,
    dialogs: report.dialogs.length,
    consoleErrors: report.console.length,
    externalRequestsBlocked: report.external.length
  };
  fs.writeFileSync(path.join(OUT, 'walkthrough-report.json'), JSON.stringify(report, null, 2));
  console.log('\n' + JSON.stringify(report.summary));
  process.exit(report.summary.failed ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(2); });
