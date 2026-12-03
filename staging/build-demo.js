#!/usr/bin/env node
/*
 * Builds staging/dist/scems-staging-demo.html: ONE self-contained file that
 * runs the real portal server code (portal/*.gs, unmodified, same order as
 * test/portal.test.js) and the Apps Script emulator inside the browser, over
 * the synthetic workbook the portal's own setUpStaging() builds.
 *
 *   node staging/build-demo.js            # split sources (default)
 *   node staging/build-demo.js --source onefile
 *   node staging/build-demo.js --out /some/where.html
 *
 * No external network requests: a Content-Security-Policy on the page blocks
 * every fetch, and the portal page's Google Fonts <link> tags are removed
 * before the page is put in the app frame (the only change made to the
 * doGet output, and it is cosmetic: system fonts are used instead).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const page = require('./lib/page.js');
const PR = require('./core/portal-runtime.js');

function argv(name, dflt) {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? dflt : process.argv[i + 1];
}
const SOURCE_MODE = argv('source', 'split');
const OUT = path.resolve(argv('out', path.join(__dirname, 'dist', 'scems-staging-demo.html')));

const portal = page.loadPortal(SOURCE_MODE);
const digest = crypto.createHash('sha256');
portal.sources.forEach(s => digest.update(s.name + '\n' + s.code));
digest.update(portal.files.Index);
const sourceHash = digest.digest('hex').slice(0, 16);

let gitRev = '';
try {
  gitRev = require('child_process').execSync('git rev-parse --short HEAD', { cwd: page.REPO_ROOT, stdio: ['ignore', 'pipe', 'ignore'] })
    .toString().trim();
} catch (e) {}

const boot = {
  identities: PR.IDENTITIES,
  sources: portal.sources,
  files: portal.files,
  shim: page.read('client/gsr-shim.js'),
  built: new Date().toISOString(),
  sourceMode: SOURCE_MODE,
  sourceHash: sourceHash,
  gitRev: gitRev,
  storageKey: 'scems-staging-demo-v1-' + sourceHash
};

const transport = `
(function(){
  'use strict';
  var BOOT = window.__STAGING_DEMO__;
  var KEY = BOOT.storageKey;
  function load(k){ try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function save(k,v){ try { window.localStorage.setItem(k,v); } catch (e) {} }
  var saved = load(KEY + ':state');
  var state = null;
  if (saved) { try { state = GasEmulator.decodeState(saved); } catch (e) { state = null; } }
  var pending = null;
  var rt = PortalRuntime.createRuntime({
    sources: BOOT.sources, files: BOOT.files, state: state || GasEmulator.emptyState(),
    serviceUrl: 'https://script.staging.invalid/macros/s/STAGING-DEMO/exec',
    onCommit: function(){ if (pending) return; pending = setTimeout(function(){ pending = null;
      save(KEY + ':state', GasEmulator.encodeState(rt.state())); }, 50); }
  });
  if (!state || !Object.keys(rt.state().books || {}).length) PortalRuntime.seedStaging(rt, {});
  var current = load(KEY + ':identity');
  if (current === null || !BOOT.identities.some(function(i){ return i.email === current; })) {
    current = PortalRuntime.identityByKey('division').email;
  }
  function later(fn){ return new Promise(function(res, rej){ setTimeout(function(){ try { res(fn()); } catch (e) { rej(e); } }, 0); }); }
  var transport = {
    identity: function(){ return current; },
    doGet: function(){ return later(function(){ return rt.doGet(current); }); },
    rpc: function(fn,args){ return later(function(){ return rt.rpc(current, fn, args); }); },
    setIdentity: function(e){ current = e; save(KEY + ':identity', e); return Promise.resolve(); },
    reset: function(){ return later(function(){ var c = rt.state().harness && rt.state().harness.clock;
      PortalRuntime.seedStaging(rt, { clock: c ? c.anchor : null }); save(KEY + ':state', GasEmulator.encodeState(rt.state())); }); },
    summary: function(){ return later(function(){ var s = rt.summary(); s.build = { at: BOOT.built, source: BOOT.sourceMode,
      hash: BOOT.sourceHash, rev: BOOT.gitRev }; return s; }); },
    outbox: function(){ return later(function(){ return rt.state().outbox; }); },
    setMode: function(m){ return later(function(){ rt.setScriptProperty('PORTAL_MODE', m); }); },
    setClock: function(iso){ return later(function(){ rt.setClock(iso || ''); }); },
    failNext: function(n){ return later(function(){ rt.failNextCall(n); }); },
    setBook: function(s){ return later(function(){ rt.setBookState(s); }); },
    shiftQueue: function(){ return later(function(){ var q = rt.shiftQueue(); save(KEY + ':state', GasEmulator.encodeState(rt.state())); return q; }); }
  };
  window.__stagingTransport = transport;
  window.__stagingRuntime = rt;
  StagingShell.start({ transport: transport, identities: BOOT.identities, shimSource: BOOT.shim,
                       defaultLatency: 400, stripExternalFonts: true });
}());`;

const CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline' 'unsafe-eval'",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "connect-src 'none'",
  "frame-src 'self' about: data: blob:",
  "child-src 'self' about: data: blob:",
  "form-action 'none'",
  "base-uri 'none'"
].join('; ');

const html = page.renderShellPage({
  title: 'Field Training',
  csp: CSP,
  description: 'STAGING demo of the SCEMS Field Training portal: real portal code, Apps Script emulator, synthetic data.',
  scripts: [
    'window.__STAGING_DEMO__ = ' + page.scriptJson(boot) + ';',
    page.read('core/gas-emulator.js'),
    page.read('core/portal-runtime.js'),
    page.read('client/shell.js'),
    transport
  ]
});

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log('[build-demo] wrote ' + OUT + ' (' + Math.round(html.length / 1024) + ' KB, ' + portal.sources.length +
  ' source file(s), source hash ' + sourceHash + (gitRev ? ', repo ' + gitRev : '') + ')');
