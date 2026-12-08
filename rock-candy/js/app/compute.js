/* ROCK CANDY — app/compute.js (owner: integration/test harness).
 * Heavy work (AI planning, model solves, hindsight, GAMS bridge, replays) behind one promise API:
 *   RC.app.compute.call(fn, args, {timeoutMs}) → Promise<result>      (alias RC.compute)
 *   fn ∈ 'planAI' | 'solve' | 'hindsight' | 'runGams' | 'resolveWeek' | 'replay' | 'ping'
 * Backends tried in order (06_tech §1.3): (1) Worker from this file (js/app/compute.js doubles as the worker script),
 * (2) Blob worker that importScripts() this file by absolute URL, (3) inline on the main thread, queued and time-sliced
 * (one job per macrotask). The backend in use is logged once: "[RC.compute] backend: worker|blob|inline".
 * In Node (tests) the inline backend is used. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.app = RC.app || {};
RC.app.compute = (function (root) {
  'use strict';
  // Files the worker needs (no DOM): CONTRACTS §1 order, minus app/ and ui/.
  var DEPS = ['rc.js',
    'core/util.js', 'core/rng.js', 'core/num.js', 'core/hash.js', 'core/canon.js', 'core/version.js',
    'content/catalogue.js', 'content/county.js', 'content/cast.js',
    'sim/rules.js', 'sim/state.js', 'sim/plan.js', 'sim/demand.js', 'sim/market.js', 'sim/production.js', 'sim/logistics.js',
    'sim/heat.js', 'sim/finance.js', 'sim/score.js', 'sim/resolve.js',
    'or/solver.js', 'or/heur.js',
    'models/common.js', 'models/mix.js', 'models/transport.js', 'models/hindsight.js',
    'gams/interpreter.js', 'gams/bridge.js', 'gams/templates.js',
    'ai/rivals.js'];

  // ---------- the job functions (pure; run identically in worker and inline) ----------
  function need(path) {
    var o = RC, parts = path.split('.');
    for (var i = 0; i < parts.length; i++) { o = o && o[parts[i]]; }
    if (typeof o !== 'function') throw new Error('RC.' + path + ' is not available (module missing)');
    return o;
  }
  var FNS = {
    ping: function () { return { ok: true, missing: missingModules() }; },
    planAI: function (a) { return need('ai.rivals.plan')(a.state, a.pid, a.persona); },
    solve: function (a) { return need('models.' + a.model + '.solve')(a.view, a.plan, a.opts || {}); },
    hindsight: function (a) { return need('models.hindsight.evaluate')(a.stateBefore, a.pid, a.plan, a.revealed, a.extra); },
    runGams: function (a) { return need('gams.bridge.run')(a.desk || 'cook', a.view, a.src, a.opts); },
    resolveWeek: function (a) { return need('sim.resolve.week')(a.state, a.plans); },
    replay: function (a) { return need('app.season.replay')(a.log, a.opts); }
  };
  function missingModules() {
    var want = ['sim.resolve.week', 'sim.state.create', 'sim.plan.repair', 'ai.rivals.plan', 'models.mix.solve',
      'models.transport.solve', 'models.hindsight.evaluate', 'gams.bridge.run'];
    return want.filter(function (p) { try { need(p); return false; } catch (e) { return true; } });
  }
  function runLocal(fn, args) {
    if (!FNS[fn]) throw new Error('unknown compute fn: ' + fn);
    return FNS[fn](args || {});
  }

  // ---------- worker side ----------
  var inWorker = (typeof document === 'undefined' && typeof importScripts === 'function' && typeof self !== 'undefined');
  if (inWorker && !root.__RC_COMPUTE_WORKER_BOOTED) {
    root.__RC_COMPUTE_WORKER_BOOTED = true;
    var base = root.RC_BASE || String(root.location && root.location.href || '').replace(/app\/compute\.js.*$/, '');
    var failed = [];
    DEPS.forEach(function (f) { try { importScripts(base + f); } catch (e) { failed.push(f); } });
    // RC may have been replaced by rc.js; season is needed for 'replay'
    try { importScripts(base + 'app/season.js'); } catch (e) { failed.push('app/season.js'); }
    root.onmessage = function (ev) {
      var m = ev.data || {};
      var reply;
      try { reply = { id: m.id, ok: true, result: runLocal(m.fn, m.args) }; }
      catch (e) { reply = { id: m.id, ok: false, error: String(e && e.message || e), stack: String(e && e.stack || '') }; }
      try { root.postMessage(reply); } catch (e2) { root.postMessage({ id: m.id, ok: false, error: 'result not cloneable: ' + e2 }); }
    };
    root.postMessage({ type: 'ready', failed: failed, missing: missingModules() });
    return { inWorker: true };
  }

  // ---------- main-thread side ----------
  var backend = null;       // 'worker' | 'blob' | 'inline'
  var worker = null, seq = 0, pending = {}, initPromise = null, logged = false;
  var queue = [], pumping = false;

  function log(msg) { if (typeof console !== 'undefined') console.info('[RC.compute] ' + msg); }
  function warn(msg) { if (typeof console !== 'undefined') console.warn('[RC.compute] ' + msg); }

  function scriptUrl() {
    try {
      if (typeof document === 'undefined') return null;
      var cs = document.currentScript && document.currentScript.src;
      if (cs) return cs;
      var ss = document.getElementsByTagName('script');
      for (var i = 0; i < ss.length; i++) if (/app\/compute\.js(\?|$)/.test(ss[i].src)) return ss[i].src;
    } catch (e) { /* ignore */ }
    return null;
  }
  var SELF_URL = scriptUrl();

  function tryWorker(make, name) {
    return new Promise(function (resolve) {
      var w, done = false;
      function fail(why) { if (done) return; done = true; try { w && w.terminate(); } catch (e) { /* */ } warn(name + ' backend unavailable: ' + why); resolve(null); }
      try { w = make(); } catch (e) { fail(e && e.message || e); return; }
      var t = setTimeout(function () { fail('no ready message within 4 s'); }, 4000);
      w.onerror = function (e) { clearTimeout(t); fail((e && e.message) || 'error event'); if (e && e.preventDefault) e.preventDefault(); };
      w.onmessage = function (ev) {
        var m = ev.data || {};
        if (m.type !== 'ready' || done) return;
        clearTimeout(t);
        // Reject a worker that is missing modules the page itself has (e.g. importScripts blocked for some files).
        var pageMissing = missingModules();
        var extra = (m.missing || []).filter(function (x) { return pageMissing.indexOf(x) < 0; });
        if (extra.length) { fail('worker lacks ' + extra.join(', ')); return; }
        done = true;
        w.onmessage = onWorkerMessage; w.onerror = onWorkerError;
        resolve(w);
      };
    });
  }
  function onWorkerMessage(ev) {
    var m = ev.data || {}, p = pending[m.id];
    if (!p) return;
    delete pending[m.id]; clearTimeout(p.timer);
    if (m.ok) p.resolve(m.result); else { var e = new Error(m.error); e.workerStack = m.stack; p.reject(e); }
  }
  function onWorkerError(e) {
    warn('worker error: ' + (e && e.message) + ' — switching to inline');
    failAllPending(new Error('worker crashed'));
    try { worker && worker.terminate(); } catch (x) { /* */ }
    worker = null; backend = 'inline';
  }
  function failAllPending(err) { Object.keys(pending).forEach(function (id) { var p = pending[id]; delete pending[id]; clearTimeout(p.timer); p.reject(err); }); }

  function init(opts) {
    if (initPromise) return initPromise;
    opts = opts || {};
    var canWorker = typeof Worker !== 'undefined' && SELF_URL && !opts.inline;
    initPromise = Promise.resolve().then(function () {
      if (!canWorker) return null;
      return tryWorker(function () { return new Worker(SELF_URL); }, 'file-worker').then(function (w) {
        if (w) { backend = 'worker'; return w; }
        if (typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return null;
        return tryWorker(function () {
          var abs = new URL(SELF_URL, (typeof location !== 'undefined' ? location.href : undefined)).href;
          var base = abs.replace(/app\/compute\.js.*$/, '');
          var src = 'self.RC_BASE=' + JSON.stringify(base) + ';importScripts(' + JSON.stringify(abs) + ');';
          return new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
        }, 'blob-worker').then(function (w2) { if (w2) backend = 'blob'; return w2; });
      });
    }).then(function (w) {
      worker = w || null;
      if (!worker) backend = 'inline';
      if (!logged) { logged = true; log('backend: ' + backend + (backend === 'inline' ? ' (main thread, time-sliced)' : '')); }
      return backend;
    });
    return initPromise;
  }

  function tick() {
    return new Promise(function (r) {
      if (typeof MessageChannel !== 'undefined') { var ch = new MessageChannel(); ch.port1.onmessage = function () { ch.port1.close(); r(); }; ch.port2.postMessage(0); }
      else if (typeof setImmediate === 'function') setImmediate(r);
      else setTimeout(r, 0);
    });
  }
  function pump() {
    if (pumping) return;
    pumping = true;
    (function next() {
      var job = queue.shift();
      if (!job) { pumping = false; return; }
      tick().then(function () {
        var t0 = now();
        try { job.resolve(runLocal(job.fn, job.args)); } catch (e) { job.reject(e); }
        var dt = now() - t0;
        if (job.timeoutMs && dt > job.timeoutMs) warn(job.fn + ' took ' + Math.round(dt) + ' ms inline (over ' + job.timeoutMs + ' ms budget)');
        next();
      });
    })();
  }
  function now() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0; }

  /** Uniform API. Resolves with the job result; rejects with an Error. */
  function call(fn, args, opts) {
    opts = opts || {};
    return init().then(function () {
      if (backend !== 'inline' && worker) {
        return new Promise(function (resolve, reject) {
          var id = ++seq;
          var timer = opts.timeoutMs ? setTimeout(function () {
            if (!pending[id]) return;
            delete pending[id];
            warn(fn + ' timed out after ' + opts.timeoutMs + ' ms; respawning worker');
            respawn();
            reject(new Error('timeout'));
          }, opts.timeoutMs) : null;
          pending[id] = { resolve: resolve, reject: reject, timer: timer };
          try { worker.postMessage({ id: id, fn: fn, args: args }); }
          catch (e) { delete pending[id]; clearTimeout(timer); warn('postMessage failed (' + e + '); running inline'); runInline(fn, args, opts).then(resolve, reject); }
        });
      }
      return runInline(fn, args, opts);
    });
  }
  function runInline(fn, args, opts) {
    return new Promise(function (resolve, reject) { queue.push({ fn: fn, args: args, resolve: resolve, reject: reject, timeoutMs: opts && opts.timeoutMs }); pump(); });
  }
  function respawn() {
    var old = worker; worker = null;
    try { old && old.terminate(); } catch (e) { /* */ }
    failAllPending(new Error('cancelled'));
    var make = backend === 'blob' ? null : function () { return new Worker(SELF_URL); };
    if (!make) { backend = 'inline'; return; }
    tryWorker(make, 'respawn').then(function (w) { if (w) worker = w; else backend = 'inline'; });
  }
  /** Synchronous escape hatch (tests, or when a result is needed immediately). */
  function callSync(fn, args) { return runLocal(fn, args); }

  return {
    DEPS: DEPS, FNS: FNS, init: init, call: call, callSync: callSync, cancelAll: respawn,
    missingModules: missingModules, backend: function () { return backend; }, tick: tick
  };
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
if (RC.app.compute && !RC.app.compute.inWorker) RC.compute = RC.app.compute;
if (typeof module !== 'undefined') module.exports = RC.app.compute;
