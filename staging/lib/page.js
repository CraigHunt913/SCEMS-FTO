/*
 * Node-side helpers shared by server.js and build-demo.js: reading the portal
 * sources exactly as test/portal.test.js does, and composing the outer
 * staging page (banner + role switcher + sandboxed app iframe).
 */
'use strict';
const fs = require('fs');
const path = require('path');

const STAGING_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(STAGING_DIR, '..');
const PR = require('../core/portal-runtime.js');

const BANNER_TEXT = 'STAGING — synthetic data — not connected to production';

/** The portal sources, in the order test/portal.test.js evals them.
 *  mode 'onefile' loads portal/SCEMS_PORTAL_ONE_FILE.gs instead — the single
 *  pasted file, which carries Index.html inside it as PORTAL_PAGE_HTML. */
function loadPortal(mode) {
  const dir = path.join(REPO_ROOT, 'portal');
  let sources;
  if (mode === 'onefile') {
    sources = [{ name: 'SCEMS_PORTAL_ONE_FILE', code: fs.readFileSync(path.join(dir, 'SCEMS_PORTAL_ONE_FILE.gs'), 'utf8') }];
  } else {
    sources = PR.PORTAL_FILE_ORDER.map(n => ({ name: n, code: fs.readFileSync(path.join(dir, n + '.gs'), 'utf8') }));
  }
  const files = { Index: fs.readFileSync(path.join(dir, 'Index.html'), 'utf8') };
  return { sources, files, dir };
}

function read(rel) { return fs.readFileSync(path.join(STAGING_DIR, rel), 'utf8'); }

/** JSON that is safe inside an inline <script>. */
function scriptJson(v) {
  return JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}
function scriptText(s) { return String(s).replace(/<\/script/gi, '<\\/script'); }

const SHELL_CSS = `
:root{--stg-a:#7a1d12;--stg-b:#9c2a1b;--stg-ink:#fff;--stg-bar:#1d1d1d;--stg-bar-ink:#f2f2f2;}
*{box-sizing:border-box;}
html,body{margin:0;padding:0;height:100%;background:#111;}
body{display:flex;flex-direction:column;height:100vh;height:100dvh;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;}
#stg-top{flex:none;position:relative;z-index:5;}
#stg-banner{background:repeating-linear-gradient(135deg,var(--stg-a) 0 14px,var(--stg-b) 14px 28px);color:var(--stg-ink);
  font-weight:800;font-size:13px;letter-spacing:.06em;text-transform:uppercase;text-align:center;padding:6px 10px;
  border-bottom:2px solid #f2c94c;line-height:1.3;}
#stg-bar{background:var(--stg-bar);color:var(--stg-bar-ink);display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;
  padding:5px 10px;font-size:12.5px;}
#stg-bar label{color:#bbb;}
#stg-bar select,#stg-bar button{font:inherit;font-size:12.5px;padding:3px 6px;border-radius:4px;border:1px solid #555;
  background:#2b2b2b;color:#f2f2f2;min-height:28px;}
#stg-bar button{cursor:pointer;}
#stg-role{font-weight:700;border-color:#f2c94c;max-width:62vw;}
#stg-more{display:inline-block;}
#stg-more summary{cursor:pointer;color:#f2c94c;list-style:revert;}
#stg-more .row{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:6px 0 2px;}
#stg-inflight{font-family:ui-monospace,Menlo,monospace;color:#9a9a9a;}
#stg-inflight.busy{color:#f2c94c;}
#stg-who{display:none;}
#stg-flash{position:fixed;z-index:20;left:50%;transform:translateX(-50%);top:76px;background:#f2c94c;color:#111;
  font-size:13px;font-weight:600;padding:6px 12px;border-radius:5px;box-shadow:0 4px 14px rgba(0,0,0,.4);max-width:92vw;}
#stg-app{flex:1;width:100%;border:0;display:block;background:#fff;min-height:0;}
#stg-panel{position:fixed;z-index:30;right:0;top:0;bottom:0;width:min(520px,100vw);background:#fafafa;color:#111;
  overflow:auto;box-shadow:-8px 0 24px rgba(0,0,0,.35);padding:12px 16px 40px;font-size:13px;}
#stg-panel h3{font-size:13px;margin:16px 0 6px;text-transform:uppercase;letter-spacing:.06em;color:#7a1d12;}
#stg-panel table{border-collapse:collapse;width:100%;}
#stg-panel th,#stg-panel td{border-bottom:1px solid #e3e3e3;text-align:left;padding:3px 4px;vertical-align:top;font-weight:normal;}
#stg-panel th{color:#555;width:40%;}
#stg-panel .ex td{font-size:12px;} #stg-panel .ex tr.bad td{color:#a8342b;}
#stg-panel .hint{color:#777;font-size:12px;}
#stg-panel-close{float:right;}
html[data-stg-capture="1"] body{height:auto;display:block;}
html[data-stg-capture="1"] #stg-app{height:var(--stg-capture-h,2000px);}
@media (max-width:520px){#stg-banner{font-size:11px;letter-spacing:.03em;padding:5px 8px;}
  #stg-bar{font-size:12px;padding:4px 8px;} #stg-inflight{display:none;}}
`;

const SHELL_BODY = `
<div id="stg-top">
  <div id="stg-banner" role="banner" data-testid="staging-banner">${BANNER_TEXT}</div>
  <div id="stg-bar">
    <label for="stg-role">View as</label>
    <select id="stg-role" aria-label="Signed-in test identity (staging only)"></select>
    <span id="stg-who"></span>
    <details id="stg-more"><summary>Staging controls</summary>
      <div class="row">
        <label>Portal mode <select id="stg-mode"><option value="STAGING">STAGING</option><option value="LIVE">LIVE</option><option value="PRODUCTION">PRODUCTION (read only)</option></select></label>
        <label>Tracker book <select id="stg-book"><option value="available">Available</option><option value="trashed">In the Drive trash</option><option value="unavailable">Cannot be opened</option><option value="unconfigured">Not configured</option><option value="unconfirmed">Opens; Drive not answering</option><option value="no-master">Opens; 01 TRAINEE MASTER renamed</option><option value="not-tracker">Points at another spreadsheet</option></select></label>
        <label>Clock <select id="stg-clock"><option value="real">Real clock</option><option value="sandbox">Sandbox date 2026-08-19 10:00 ET</option></select></label>
        <label>Latency <select id="stg-latency"><option value="0">Instant</option><option value="400">0.4 s</option><option value="1500">1.5 s</option><option value="4000">4 s (slow)</option></select></label>
        <button id="stg-queue" type="button" title="Insert a decided row at the top of 20 SKILL VALIDATION QUEUE, so every request moves down one row under the open page">Move queue rows</button>
        <button id="stg-failnext" type="button">Fail next call</button>
        <button id="stg-reload" type="button">Reload page</button>
        <button id="stg-reset" type="button">Reset sandbox</button>
      </div>
    </details>
    <span id="stg-inflight">idle</span>
    <button id="stg-inspect" type="button">Inspector &middot; <span id="stg-outcount">0</span> mail &middot; <span id="stg-tripcount">0</span> tripwires</button>
  </div>
</div>
<div id="stg-flash" hidden></div>
<iframe id="stg-app" title="Field Training (staging)" sandbox="allow-downloads allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts allow-top-navigation-by-user-activation"></iframe>
<aside id="stg-panel" hidden><button id="stg-panel-close" type="button">Close</button><div id="stg-panel-body"></div></aside>
`;

/**
 * scripts: array of { src: string } (inline JS text), executed in order.
 * csp: optional Content-Security-Policy for the page (the demo uses one to
 *      guarantee no external request can be made).
 */
function renderShellPage({ title, viewport, scripts, csp, description }) {
  return '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
    (csp ? '<meta http-equiv="Content-Security-Policy" content="' + csp + '">\n' : '') +
    '<meta name="viewport" content="' + (viewport || 'width=device-width, initial-scale=1') + '">\n' +
    '<meta name="robots" content="noindex,nofollow">\n' +
    (description ? '<meta name="description" content="' + description + '">\n' : '') +
    '<title>' + (title || 'Field Training') + ' — STAGING</title>\n' +
    '<style>' + SHELL_CSS + '</style>\n</head>\n<body>\n' + SHELL_BODY + '\n' +
    scripts.map(s => '<script>\n' + scriptText(s) + '\n</script>').join('\n') +
    '\n</body>\n</html>\n';
}

module.exports = { STAGING_DIR, REPO_ROOT, BANNER_TEXT, loadPortal, read, scriptJson, renderShellPage };
