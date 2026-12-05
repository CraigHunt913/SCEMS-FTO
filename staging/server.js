#!/usr/bin/env node
/*
 * SCEMS local staging server.
 *
 * Serves the REAL portal (portal/*.gs evaluated unmodified, in the order
 * test/portal.test.js uses, against the Apps Script emulator in core/) on
 * localhost, and carries google.script.run calls to the real server
 * functions as the test identity chosen in the STAGING-ONLY switcher.
 *
 *   node staging/server.js                 # http://127.0.0.1:8790/
 *   node staging/server.js --fresh         # rebuild the sandbox first
 *   node staging/server.js --clock 2026-08-19T10:00:00-04:00
 *   node staging/server.js --source onefile   # run SCEMS_PORTAL_ONE_FILE.gs instead
 *   node staging/server.js --fresh --fixtures prod-urgent   # 04 URGENT CONCERNS RAW in its production shape
 *   node staging/server.js --fresh --fixtures md-decisions  # 12 DECISION QUEUE / 16 / 02 in production shape
 *   node staging/server.js --fresh --fixtures prod-shift    # no SHIFT on 01; each FTO's SHIFT on 22 (rule S)
 *   node staging/server.js --fresh --fixtures archive       # 17 TRAINEE ARCHIVE in production shape
 *   node staging/server.js --fresh --fixtures other-book    # a second synthetic book in PORTAL_OTHER_SPREADSHEET_IDS;
 *                                                           # POST /__staging/otherbook {state} trashes / breaks it
 *   node staging/server.js --fresh --fixtures gate-override # an OPEN request for a skill the matrix does not call
 *                                                           # READY FOR VALIDATION (counts met): approval only as an override
 *   node staging/server.js --fresh --fixtures signoff-expired  # Intubation READY FOR VALIDATION with SIGN-OFF EXPIRED
 *                                                           # (a revalidation: the plain approval)
 *   node staging/server.js --fresh --fixtures dup-names     # one name on two ACTIVE 01 rows (Kai Fern: the notice /
 *                                                           # the caution, rule K1), a re-enrolment (Alex Bramble's
 *                                                           # cleared row above the active one), a 19 row carrying
 *                                                           # another trainee's PERSON ID, and a combined skills-log
 *                                                           # response next to one written twice (Settle)
 *   POST /__staging/reset {fixtures:[..., 'gate-not-ready-now']}  # Intubation IN PROGRESS under an open page:
 *                                                           # a plain approval prepared there is refused as changed
 *   POST /__staging/tab {tab, state:'renamed'|'present'}    # renames 02 / 03 / 20 / PORTAL COACHING in the sandbox, or
 *                                                           # puts it back: each screen says the tab was not read
 *   POST /__staging/queue {action:'insert-top'}             # a decided row at the top of 20 SKILL VALIDATION QUEUE:
 *                                                           # every request moves down a row under an open page
 *   node staging/server.js --fresh --book trashed           # the target book in the Drive trash (or unavailable, unconfigured,
 *                                                           # unconfirmed: it opens but Drive does not answer about it)
 *   node staging/server.js --fresh --book no-master         # it opens, but 01 TRAINEE MASTER is renamed: NOT_A_TRACKER
 *                                                           # (or not-tracker: pointed at another invented spreadsheet)
 *   node staging/server.js --port 0 --state-dir /tmp/x   # (prints the port)
 *
 * The workbook, script properties, captured outbox and execution journal
 * persist to staging/.state/*.json (gitignored), so refreshes and new
 * browser sessions see what earlier ones wrote. Nothing here can reach
 * Google: the emulator only knows the synthetic workbook it built itself.
 */
'use strict';
// Apps Script runs this project in America/New_York (appsscript.json). Date
// local-time methods in the portal code depend on it, so the server does too.
process.env.TZ = process.env.STAGING_TZ || 'America/New_York';

const http = require('http');
const fs = require('fs');
const path = require('path');
const GE = require('./core/gas-emulator.js');
const PR = require('./core/portal-runtime.js');
const page = require('./lib/page.js');

function argv(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  if (i < 0) return dflt;
  const v = process.argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
}
const HOST = String(argv('host', '127.0.0.1'));
if (!/^(127\.0\.0\.1|localhost|::1)$/.test(HOST)) {
  console.error('Refusing to bind ' + HOST + ': the staging server is localhost-only.');
  process.exit(2);
}
const PORT = Number(argv('port', 8790));
const STATE_DIR = path.resolve(String(argv('state-dir', path.join(__dirname, '.state'))));
const SOURCE_MODE = String(argv('source', 'split'));
const FRESH = !!argv('fresh', false);
const CLOCK = argv('clock', '');
const QUIET = !!argv('quiet', false);
const FIXTURES = String(argv('fixtures', '') || '').split(',').map(x => x.trim()).filter(Boolean);
const BOOK = String(argv('book', '') || '');

const portal = page.loadPortal(SOURCE_MODE);
const STATE_FILES = {
  books: ['books', 'drive', 'forms', 'seq', 'schema'],
  properties: ['scriptProperties', 'userProperties', 'cache', 'triggers', 'harness'],
  outbox: ['outbox'],
  journal: ['executions', 'logs', 'tripwires', 'notes']
};

function loadState() {
  const f = path.join(STATE_DIR, 'books.json');
  if (!fs.existsSync(f)) return null;
  const s = GE.emptyState();
  for (const name of Object.keys(STATE_FILES)) {
    const p = path.join(STATE_DIR, name + '.json');
    if (!fs.existsSync(p)) continue;
    const part = GE.decodeState(fs.readFileSync(p, 'utf8'));
    for (const k of STATE_FILES[name]) if (part[k] !== undefined) s[k] = part[k];
  }
  return s;
}
let dirty = false;
function saveState(state) {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  for (const name of Object.keys(STATE_FILES)) {
    const part = {};
    for (const k of STATE_FILES[name]) part[k] = state[k];
    const p = path.join(STATE_DIR, name + '.json');
    const tmp = p + '.tmp';
    fs.writeFileSync(tmp, GE.encodeState(part));
    fs.renameSync(tmp, p);
  }
  dirty = false;
}

let serviceUrl = 'http://' + HOST + ':' + PORT + '/exec';
const rt = PR.createRuntime({
  sources: portal.sources,
  files: portal.files,
  state: (!FRESH && loadState()) || GE.emptyState(),
  get serviceUrl() { return serviceUrl; },
  onCommit: () => { dirty = true; },
  echo: QUIET ? null : (lvl, msg) => { if (lvl !== 'Logger') return; }
});
if (FRESH || !rt.state().books || !Object.keys(rt.state().books).length) {
  const seed = PR.seedStaging(rt, { clock: CLOCK || null, fixtures: FIXTURES });
  if (!QUIET) console.log('[staging] sandbox built: ' + seed.how);
} else if (CLOCK) {
  rt.setClock(CLOCK === true ? '' : CLOCK);
}
if (BOOK) {
  const b = rt.setBookState(BOOK);
  if (!QUIET) console.log('[staging] tracker book: ' + b.state);
}
saveState(rt.state());

const IDS = PR.IDENTITIES;
const DEFAULT_IDENTITY = PR.identityByKey('division').email;
const UNNAMED = '~unnamed';

function identityOf(req) {
  const m = String(req.headers.cookie || '').match(/(?:^|;\s*)stg_identity=([^;]*)/);
  if (!m) return DEFAULT_IDENTITY;
  const v = decodeURIComponent(m[1]);
  if (v === UNNAMED) return '';
  return IDS.some(i => i.email === v) ? v : DEFAULT_IDENTITY;
}
function send(res, code, body, type, headers) {
  res.writeHead(code, Object.assign({
    'content-type': type || 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer'
  }, headers || {}));
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', c => { n += c.length; if (n > 2e6) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      const s = Buffer.concat(chunks).toString('utf8');
      try { resolve(s ? JSON.parse(s) : {}); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

const SHIM = page.read('client/gsr-shim.js');
const SHELL = page.read('client/shell.js');

function shellPage(identity) {
  const boot = { identities: IDS, identity: identity, shim: SHIM, mode: 'server' };
  const transport = `
(function(){
  var BOOT = ${page.scriptJson(boot)};
  var current = BOOT.identity;
  function j(r){ if(!r.ok && r.status!==200) return r.json().catch(function(){ throw new Error('HTTP '+r.status); }); return r.json(); }
  function post(p, body){ return fetch(p,{method:'POST',headers:{'content-type':'application/json','x-staging':'1'},body:JSON.stringify(body||{})}).then(j); }
  function get(p){ return fetch(p,{headers:{'x-staging':'1'}}).then(j); }
  var transport = {
    identity: function(){ return current; },
    doGet: function(){ return get('/__staging/doget'); },
    rpc: function(fn,args){ return post('/__staging/rpc',{fn:fn,args:args}); },
    setIdentity: function(e){ return post('/__staging/identity',{email:e}).then(function(){ current=e; }); },
    reset: function(){ return post('/__staging/reset'); },
    summary: function(){ return get('/__staging/summary'); },
    outbox: function(){ return get('/__staging/outbox'); },
    setMode: function(m){ return post('/__staging/mode',{mode:m}); },
    setClock: function(iso){ return post('/__staging/clock',{iso:iso}); },
    failNext: function(n){ return post('/__staging/failnext',{n:n}); },
    setBook: function(s){ return post('/__staging/book',{state:s}); },
    shiftQueue: function(){ return post('/__staging/queue',{action:'insert-top'}); }
  };
  window.__stagingTransport = transport;
  StagingShell.start({ transport: transport, identities: BOOT.identities, shimSource: BOOT.shim, defaultLatency: 400 });
}());`;
  return page.renderShellPage({ title: 'Field Training', scripts: [SHELL, transport] });
}

function localHost(req) {
  const h = String(req.headers.host || '').replace(/:\d+$/, '');
  return /^(127\.0\.0\.1|localhost|\[::1\])$/.test(h);
}

const server = http.createServer(async (req, res) => {
  try {
    if (!localHost(req)) return send(res, 403, { error: 'localhost only' });
    const url = new URL(req.url, 'http://localhost');
    const p = url.pathname;
    const identity = identityOf(req);

    if (req.method === 'GET' && (p === '/' || p === '/exec' || p === '/dev')) {
      return send(res, 200, shellPage(identity), 'text/html; charset=utf-8');
    }
    if (req.method === 'GET' && p === '/__staging/health') return send(res, 200, { ok: true, source: SOURCE_MODE });

    if (p.startsWith('/__staging/')) {
      if (req.headers['x-staging'] !== '1') return send(res, 403, { error: 'missing x-staging header' });
      if (req.method === 'GET' && p === '/__staging/doget') {
        const params = {};
        url.searchParams.forEach((v, k) => { params[k] = v; });
        const r = rt.doGet(identity, params);
        if (dirty) saveState(rt.state());
        return send(res, 200, r);
      }
      if (req.method === 'GET' && p === '/__staging/summary') return send(res, 200, rt.summary());
      if (req.method === 'GET' && p === '/__staging/outbox') return send(res, 200, rt.state().outbox);
      if (req.method === 'GET' && p === '/__staging/state') {
        return send(res, 200, GE.encodeState(rt.state()));
      }
      if (req.method !== 'POST') return send(res, 405, { error: 'method' });
      if (!/application\/json/.test(String(req.headers['content-type'] || ''))) return send(res, 415, { error: 'json only' });
      const body = await readBody(req);

      if (p === '/__staging/rpc') {
        const r = rt.rpc(identity, String(body.fn || ''), Array.isArray(body.args) ? body.args : []);
        if (dirty) saveState(rt.state());
        if (!QUIET) console.log('[rpc] ' + (identity || '(unnamed)') + ' ' + body.fn + ' -> ' +
          (r.ok ? 'ok' + (r.nulled ? ' (NULL: Date in return)' : '') : 'ERROR ' + r.error.message.slice(0, 120)));
        return send(res, 200, r);
      }
      if (p === '/__staging/identity') {
        const email = String(body.email == null ? '' : body.email);
        if (email && !IDS.some(i => i.email === email)) return send(res, 400, { error: 'unknown test identity' });
        return send(res, 200, { ok: true, identity: email },
          null, { 'set-cookie': 'stg_identity=' + encodeURIComponent(email || UNNAMED) + '; Path=/; SameSite=Strict' });
      }
      if (p === '/__staging/reset') {
        const prev = (rt.state().harness.seed && rt.state().harness.seed.fixtures) || [];
        const seed = PR.seedStaging(rt, { clock: body.clock || (rt.state().harness.clock ? rt.state().harness.clock.anchor : null),
                                         fixtures: Array.isArray(body.fixtures) ? body.fixtures : prev });
        saveState(rt.state());
        return send(res, 200, { ok: true, seed });
      }
      if (p === '/__staging/mode') {
        const m = String(body.mode || '').toUpperCase();
        if (['STAGING', 'LIVE', 'PRODUCTION'].indexOf(m) < 0) return send(res, 400, { error: 'mode' });
        rt.setScriptProperty('PORTAL_MODE', m);
        saveState(rt.state());
        return send(res, 200, { ok: true, mode: m });
      }
      if (p === '/__staging/clock') {
        const c = rt.setClock(body.iso || '');
        saveState(rt.state());
        return send(res, 200, { ok: true, clock: c });
      }
      if (p === '/__staging/failnext') return send(res, 200, { ok: true, failNext: rt.failNextCall(body.n || 1) });
      if (p === '/__staging/sandbox') {
        const r = rt.setSandboxRemembered(body.remembered !== false);
        saveState(rt.state());
        return send(res, 200, Object.assign({ ok: true }, r));
      }
      if (p === '/__staging/book') {
        const want = String(body.state || '');
        if (PR.BOOK_STATES.indexOf(want) < 0) return send(res, 400, { error: 'state must be one of ' + PR.BOOK_STATES.join(', ') });
        const b = rt.setBookState(want);
        saveState(rt.state());
        return send(res, 200, { ok: true, book: b });
      }
      if (p === '/__staging/tab') {
        // Phase 3c: rename a non-core tracker tab in the sandbox, or put it back.
        const tab = String(body.tab || ''), want = String(body.state || '');
        if (PR.RENAMEABLE_TABS.indexOf(tab) < 0) return send(res, 400, { error: 'tab must be one of ' + PR.RENAMEABLE_TABS.join(', ') });
        if (want !== 'renamed' && want !== 'present') return send(res, 400, { error: 'state must be renamed or present' });
        const t = rt.setTabState(tab, want);
        saveState(rt.state());
        return send(res, 200, { ok: true, tab: t });
      }
      if (p === '/__staging/queue') {
        // Cleanup P5: a decided row inserted at the top of 20 SKILL VALIDATION
        // QUEUE, so every request moves down a row under an open page (rule V).
        if (String(body.action || 'insert-top') !== 'insert-top') return send(res, 400, { error: 'action must be insert-top' });
        const q = rt.shiftQueue();
        saveState(rt.state());
        return send(res, 200, Object.assign({ ok: true }, q));
      }
      if (p === '/__staging/otherbook') {
        // The second synthetic book of the 'other-book' fixture (D11).
        const want = String(body.state || '');
        if (PR.OTHER_BOOK_STATES.indexOf(want) < 0) {
          return send(res, 400, { error: 'state must be one of ' + PR.OTHER_BOOK_STATES.join(', ') });
        }
        const b = rt.setOtherBookState(want);
        saveState(rt.state());
        return send(res, 200, { ok: true, otherBook: b });
      }
      return send(res, 404, { error: 'not found' });
    }
    return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
  } catch (e) {
    return send(res, 500, { ok: false, error: { name: 'HarnessError', message: String(e && e.stack || e) } });
  }
});

server.listen(PORT, HOST, () => {
  const a = server.address();
  serviceUrl = 'http://' + HOST + ':' + a.port + '/exec';
  console.log('[staging] SCEMS portal staging on http://' + HOST + ':' + a.port + '/  (source: ' + SOURCE_MODE +
    ', state: ' + STATE_DIR + ')');
  if (process.send) process.send({ port: a.port });
});
