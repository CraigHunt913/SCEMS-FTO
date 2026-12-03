/*
 * The staging shell: the outer page around the portal.
 *
 * Plays the part script.google.com plays for a deployed web app — it serves
 * the doGet output in a sandboxed iframe and carries google.script.run calls
 * to the server — and adds the STAGING-ONLY controls: the banner, who you are
 * signed in as, latency, fault injection, reset, and an inspector.
 *
 * Transport-agnostic. server.js supplies a fetch() transport; the single-file
 * demo supplies one that runs the emulator in this window. Everything else
 * here is identical in both.
 *
 * transport: {
 *   doGet()            -> Promise<{ok, html, title, meta, funcs, error}>
 *   rpc(fn, args)      -> Promise<{ok, value, error, nulled, problems}>
 *   identity()         -> current email ('' = Google does not name the visitor)
 *   setIdentity(email) -> Promise
 *   reset()            -> Promise
 *   summary()          -> Promise<object>
 *   outbox()           -> Promise<array>
 *   setMode(m)         -> Promise
 *   setClock(isoOrEmpty) -> Promise
 *   failNext(n)        -> Promise
 *   setBook(state)     -> Promise   'available' | 'trashed' | 'unavailable' | 'unconfigured' | 'unconfirmed' |
 *                                  'no-master' | 'not-tracker'
 *   shiftQueue()       -> Promise   a decided row inserted at the top of 20 SKILL VALIDATION QUEUE (optional)
 * }
 */
(function (root) {
  'use strict';

  var SANDBOX = 'allow-downloads allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox ' +
                'allow-same-origin allow-scripts allow-top-navigation-by-user-activation';
  // Joint review PJ36 (RVW-1-TZ-CHIPS): 14:00 Eastern on the sandbox date, a fixed instant. The seed dates each
  // item at noon Eastern, so the Medical Director sees Theo Marsh's review overdue and Jamie Rivers' item due,
  // in every time zone. The clock runs on from the moment it is set; Reset sandbox sets it again.
  var SANDBOX_CLOCK = '2026-08-19T14:00:00-04:00';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function $(id) { return document.getElementById(id); }

  function storageGet(k, dflt) {
    try { var v = window.localStorage.getItem(k); return v === null ? dflt : v; } catch (e) { return dflt; }
  }
  function storageSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }

  function injectShim(html, funcs, shimSource, opts) {
    var pre = '<script>window.__STG_FUNCS__=' + JSON.stringify(funcs || []).replace(/</g, '\\u003c') +
              ';<\/script><script>' + shimSource.replace(/<\/script/gi, '<\\/script') + '<\/script>';
    var out = String(html);
    if (opts && opts.stripExternalFonts) {
      out = out.replace(/<link[^>]+href="https:\/\/fonts\.(googleapis|gstatic)\.com[^"]*"[^>]*>/gi,
        '<!-- STAGING: external font link removed (offline demo) -->');
    }
    var m = out.match(/<head[^>]*>/i);
    if (m) return out.replace(m[0], m[0] + pre);
    return pre + out;
  }

  function errorPage(err) {
    return '<!doctype html><html><body style="font-family:Arial,sans-serif;padding:24px">' +
      '<div style="max-width:640px;margin:40px auto;border:1px solid #ddd;padding:20px;border-radius:6px">' +
      '<b>Error</b><p>' + esc(err && err.message || err) + '</p>' +
      '<p style="color:#888;font-size:12px">(Shown the way script.google.com shows an exception thrown by doGet.)</p>' +
      '</div></body></html>';
  }

  function start(cfg) {
    var t = cfg.transport;
    var shim = cfg.shimSource;
    var identities = cfg.identities || [];
    var latency = Number(storageGet('stg.latency', cfg.defaultLatency == null ? 400 : cfg.defaultLatency));
    var inflight = 0, lastLoad = null;
    var frame = $('stg-app');

    /* ---------- banner controls ---------- */
    var sel = $('stg-role');
    var primary = identities.filter(function (i) { return i.primary; });
    var others = identities.filter(function (i) { return !i.primary; });
    sel.innerHTML = '<optgroup label="Roles">' + primary.map(opt).join('') + '</optgroup>' +
                    '<optgroup label="More test identities">' + others.map(opt).join('') + '</optgroup>';
    function opt(i) {
      return '<option value="' + esc(i.email) + '" data-role="' + esc(i.role) + '" data-key="' + esc(i.key) + '">' +
             esc(i.label) + '</option>';
    }
    sel.value = t.identity();
    sel.onchange = function () {
      t.setIdentity(sel.value).then(function () { load(); refreshInspector(); });
    };

    var lat = $('stg-latency');
    lat.value = String(latency);
    if (lat.value !== String(latency)) { lat.value = '400'; latency = 400; }
    lat.onchange = function () { latency = Number(lat.value) || 0; storageSet('stg.latency', String(latency)); };

    $('stg-failnext').onclick = function () {
      t.failNext(1).then(function () { flash('The next server call will fail.'); });
    };
    $('stg-reload').onclick = function () { load(); };
    $('stg-reset').onclick = function () {
      if (!window.confirm('Rebuild the synthetic sandbox from setUpStaging()? Every staging change is discarded.')) return;
      t.reset().then(function () { load(); refreshInspector(); flash('Sandbox rebuilt.'); });
    };
    var modeSel = $('stg-mode');
    modeSel.onchange = function () { t.setMode(modeSel.value).then(function () { load(); refreshInspector(); }); };
    var bookSel = $('stg-book');
    if (bookSel) bookSel.onchange = function () {
      if (!t.setBook) return;
      t.setBook(bookSel.value).then(function () { load(); refreshInspector(); });
    };
    // The queue changes under the open page: the page is NOT reloaded, so a
    // decision already on screen is sent for a row that now holds another
    // request (rule V refuses it).
    var queueBtn = $('stg-queue');
    if (queueBtn) queueBtn.onclick = function () {
      if (!t.shiftQueue) { flash('This staging build cannot move the queue rows.'); return; }
      t.shiftQueue().then(function () {
        refreshInspector();
        flash('A decided row was put at the top of 20 SKILL VALIDATION QUEUE: every request moved down one row. The page was not reloaded.');
      });
    };
    var clockSel = $('stg-clock');
    clockSel.onchange = function () {
      t.setClock(clockSel.value === 'real' ? '' : SANDBOX_CLOCK).then(function () { load(); refreshInspector(); });
    };
    $('stg-inspect').onclick = function () {
      var p = $('stg-panel');
      p.hidden = !p.hidden;
      if (!p.hidden) refreshInspector();
    };
    $('stg-panel-close').onclick = function () { $('stg-panel').hidden = true; };

    function flash(msg) {
      var f = $('stg-flash');
      f.textContent = msg; f.hidden = false;
      clearTimeout(flash._t); flash._t = setTimeout(function () { f.hidden = true; }, 2600);
    }
    function setInflight(n) {
      inflight = n;
      var el = $('stg-inflight');
      el.textContent = n ? n + ' call' + (n === 1 ? '' : 's') + ' in flight' : 'idle';
      el.className = n ? 'busy' : '';
      document.documentElement.setAttribute('data-stg-inflight', String(n));
    }

    /* ---------- the app frame ---------- */
    function load() {
      setInflight(inflight);
      document.documentElement.setAttribute('data-stg-loaded', '0');
      return t.doGet().then(function (r) {
        lastLoad = r;
        if (!r.ok) {
          frame.srcdoc = errorPage(r.error);
        } else {
          if (r.title) document.title = r.title + ' — STAGING';
          (r.meta || []).forEach(function (m) {
            if (m.name !== 'viewport') return;
            var tag = document.querySelector('meta[name="viewport"]');
            if (tag) tag.setAttribute('content', m.content);
          });
          frame.srcdoc = injectShim(r.html, r.funcs, shim, cfg);
        }
        document.documentElement.setAttribute('data-stg-loaded', '1');
        var who = identities.filter(function (i) { return i.email === t.identity(); })[0];
        $('stg-who').textContent = who ? who.label : (t.identity() || 'unnamed');
        return r;
      }, function (e) {
        frame.srcdoc = errorPage(e);
      });
    }

    window.addEventListener('message', function (ev) {
      if (ev.source !== frame.contentWindow) return;
      var d = ev.data;
      if (!d || d.stg !== 'rpc') return;
      var started = Date.now();
      setInflight(inflight + 1);
      var done = function (res) {
        var wait = Math.max(0, latency - (Date.now() - started));
        setTimeout(function () {
          setInflight(Math.max(0, inflight - 1));
          if (res && res.nulled) {
            flash('FIDELITY: ' + d.fn + ' returned a Date; Apps Script delivers null to the page.');
          }
          if (!frame.contentWindow) return;
          frame.contentWindow.postMessage({ stg: 'rpc-result', id: d.id, fn: d.fn, ok: !!(res && res.ok),
            value: res && res.value, error: res && res.error }, '*');
          if (!$('stg-panel').hidden) refreshInspector();
        }, wait);
      };
      t.rpc(d.fn, d.args).then(done, function (e) {
        done({ ok: false, error: { name: 'NetworkError', message: String(e && e.message || e) } });
      });
    });

    /* ---------- inspector ---------- */
    function refreshInspector() {
      Promise.all([t.summary(), t.outbox()]).then(function (res) {
        var s = res[0] || {}, ob = res[1] || [];
        modeSel.value = s.mode === 'LIVE' || s.mode === 'PRODUCTION' ? s.mode : 'STAGING';
        clockSel.value = s.clock ? 'sandbox' : 'real';
        if (bookSel) bookSel.value = s.book || 'available';
        $('stg-tripcount').textContent = String((s.tripwires || []).length);
        $('stg-outcount').textContent = String(ob.length);
        if ($('stg-panel').hidden) return;
        var h = '';
        h += '<h3>Sandbox</h3><table><tr><th>Mode</th><td>' + esc(s.mode) + '</td></tr>' +
             '<tr><th>Workbook</th><td>' + esc(s.targetName) + '</td></tr>' +
             '<tr><th>Tracker book</th><td>' + esc(s.book || 'available') + '</td></tr>' +
             '<tr><th>Server clock</th><td>' + esc(s.now) + (s.clock ? ' (sandbox clock)' : ' (real)') + '</td></tr>' +
             '<tr><th>Division</th><td>' + esc(s.leadership && s.leadership.division) + '</td></tr>' +
             '<tr><th>Medical</th><td>' + esc(s.leadership && s.leadership.medical) + '</td></tr>' +
             '<tr><th>Supervisors</th><td>' + esc(s.leadership && s.leadership.supervisors) + '</td></tr></table>';
        h += '<h3>Tabs</h3><table>' + (s.tabs || []).map(function (x) {
          return '<tr><th>' + esc(x.name) + '</th><td>last row ' + x.lastRow + '</td></tr>'; }).join('') + '</table>';
        h += '<h3>Outbox (captured, never sent): ' + ob.length + '</h3>' + (ob.length ? '<ul>' + ob.slice(-20).map(function (m) {
          return '<li>' + esc(m.via) + ' to ' + esc(m.to) + ': ' + esc(m.subject) + '</li>'; }).join('') + '</ul>' : '<p>Empty.</p>');
        h += '<h3>Tripwires: ' + (s.tripwires || []).length + '</h3><p class="hint">Attempts by portal code to reach ' +
             'something that is not part of the sandbox (a production spreadsheet, form or file).</p>' +
             ((s.tripwires || []).length ? '<ul>' + s.tripwires.slice(-30).reverse().map(function (x) {
               return '<li><b>' + esc(x.kind) + '</b> ' + esc(x.detail) + ' <span class="hint">(' + esc(x.exec) + ', ' +
                      esc(x.user) + ')</span></li>'; }).join('') + '</ul>' : '<p>None.</p>');
        h += '<h3>Fidelity notes</h3>' + ((s.notes || []).length ? '<ul>' + s.notes.slice(-20).reverse().map(function (x) {
          return '<li><b>' + esc(x.kind) + '</b> ' + esc(x.msg) + ' <span class="hint">(' + esc(x.exec) + ')</span></li>';
        }).join('') + '</ul>' : '<p>None.</p>');
        h += '<h3>Recent executions</h3><table class="ex">' + (s.executions || []).slice(-25).reverse().map(function (x) {
          return '<tr class="' + (x.ok ? '' : 'bad') + '"><td>' + esc(x.kind) + '</td><td>' + esc(x.fn) + '</td><td>' +
            esc(x.user) + '</td><td>' + esc(x.ms) + ' ms</td><td>' + (x.stats ? esc(x.stats.reads) + ' reads' : '') +
            '</td><td>' + esc(x.error) + '</td></tr>'; }).join('') + '</table>';
        $('stg-panel-body').innerHTML = h;
      });
    }

    load();
    refreshInspector();
    return { load: load, refreshInspector: refreshInspector };
  }

  root.StagingShell = { start: start, injectShim: injectShim, SANDBOX: SANDBOX, SANDBOX_CLOCK: SANDBOX_CLOCK };
}(typeof window !== 'undefined' ? window : this));
