/*
 * google.script.* for the staging harness. Injected into the portal page
 * (the doGet output) inside the app iframe, the way Apps Script injects its
 * own client library into the sandboxed iframe it serves a web app in.
 *
 * Every call is posted to the parent window (the staging shell), which runs
 * it against the emulator as the selected test identity and posts the
 * result back. The page never learns or chooses who it is.
 *
 * window.__STG_FUNCS__ lists the server functions the browser may call
 * (top-level, not ending in "_"), exactly as google.script.run exposes them.
 */
(function () {
  'use strict';
  var FUNCS = window.__STG_FUNCS__ || [];
  var pending = {}, seq = 0;

  /* Harness marker (review PJ11), not part of Apps Script and never read by
     the portal: how many calls this page has sent and how many have been
     answered with their handler run to the end (an alert in it closed, a
     call it makes in turn already sent). The shell counts a call only when
     its message arrives and clears the count before the answer reaches this
     page, so the walkthrough waits on these as well. */
  var sent = 0, answered = 0;
  function mark() {
    var h = document.documentElement;
    if (!h) return;
    h.setAttribute('data-stg-sent', String(sent));
    h.setAttribute('data-stg-answered', String(answered));
  }

  window.addEventListener('message', function (ev) {
    if (ev.source !== window.parent) return;
    var d = ev.data;
    if (!d || d.stg !== 'rpc-result') return;
    var p = pending[d.id];
    if (!p) return;
    delete pending[d.id];
    try {
      if (d.ok) {
        if (p.success) p.success(d.value, p.userObject);
      } else {
        var err = new Error((d.error && d.error.message) || 'The server call failed.');
        err.name = (d.error && d.error.name) || 'ScriptError';
        if (p.failure) p.failure(err, p.userObject);
        else if (window.console) console.error('google.script.run: unhandled failure in ' + d.fn + ': ' + err.message);
      }
    } finally {
      answered++;
      mark();
    }
  });

  function illegal(x, path) {
    if (x === null || x === undefined) return '';
    var t = typeof x;
    if (t === 'function') return path;
    if (x instanceof Date) return path;
    if (t === 'object') {
      var keys = Object.keys(x);
      for (var i = 0; i < keys.length; i++) {
        var bad = illegal(x[keys[i]], path + '.' + keys[i]);
        if (bad) return bad;
      }
    }
    return '';
  }

  function Runner() { this._s = null; this._f = null; this._u = undefined; }
  Runner.prototype.withSuccessHandler = function (fn) { this._s = fn; return this; };
  Runner.prototype.withFailureHandler = function (fn) { this._f = fn; return this; };
  Runner.prototype.withUserObject = function (o) { this._u = o; return this; };
  FUNCS.forEach(function (name) {
    Runner.prototype[name] = function () {
      var args = Array.prototype.slice.call(arguments);
      var self = this;
      for (var i = 0; i < args.length; i++) {
        var bad = illegal(args[i], String(i));
        if (bad) {
          setTimeout(function () {
            var e = new Error('Failed due to illegal value in property: ' + bad);
            if (self._f) self._f(e, self._u); else console.error(e.message);
          }, 0);
          return;
        }
      }
      var id = ++seq;
      pending[id] = { success: this._s, failure: this._f, userObject: this._u };
      sent++;
      mark();
      window.parent.postMessage({ stg: 'rpc', id: id, fn: name, args: JSON.parse(JSON.stringify(args)) }, '*');
    };
  });

  var google = window.google = window.google || {};
  google.script = google.script || {};
  Object.defineProperty(google.script, 'run', { configurable: true, get: function () { return new Runner(); } });
  google.script.host = {
    origin: 'https://script.staging.invalid',
    close: function () { window.parent.postMessage({ stg: 'host', op: 'close' }, '*'); },
    setHeight: function () {}, setWidth: function () {},
    editor: { focus: function () {} }
  };
  google.script.url = {
    getLocation: function (cb) {
      setTimeout(function () { cb({ hash: '', parameter: {}, parameters: {} }); }, 0);
    }
  };
  google.script.history = { push: function () {}, replace: function () {}, setChangeHandler: function () {} };
}());
