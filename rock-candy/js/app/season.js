/* ROCK CANDY — app/season.js (owner: integration/test harness).
 * Event-sourced solo season: Log = {v, app, rules, setup:{seed, scenario, seats}, weeks:[{w, plans:{pid:{src, plan}}, hash}], meta}
 * state_w = RC.sim.resolve.week(state_{w-1}, plans_w).state ; the stored hash is checked on replay.
 * Non-hashed side data (post-mortem hindsight cache, "explain your plan" text, desk progress) lives in log.meta / log.weeks[i].explain
 * so it never changes the simulated state hash. Persistence: localStorage key 'rockcandy-v1' (try/catch) + in-memory fallback,
 * plus window.claude.hot.snapshot registration. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.app = RC.app || {};
RC.app.season = (function () {
  'use strict';
  var KEY = 'rockcandy-v1';
  var mem = {};                // in-memory fallback store
  var storageOk = null;        // null = untested
  var warned = {};
  function warn(k, msg) { if (!warned[k]) { warned[k] = 1; if (typeof console !== 'undefined') console.warn('[RC.season] ' + msg); } }

  function clone(o) {
    if (RC.core && RC.core.util && RC.core.util.clone) return RC.core.util.clone(o);
    return o === undefined ? undefined : JSON.parse(JSON.stringify(o));
  }
  function appVersion() { return (RC.core && RC.core.version && RC.core.version.app) || '0.1.0'; }
  function rulesVersion() { return (RC.core && RC.core.version && RC.core.version.rules) || 1; }

  var ORIGINS = ['chemist', 'trucker', 'agent', 'bookkeeper'];
  var DEFAULT_NAMES = { chemist: 'Walter', trucker: 'Jesse', agent: 'Lydia', bookkeeper: 'Skyler' };

  /** Build the M0 setup: p0 human with the chosen origin, p1 AI Tuco ("more is more"). */
  function setupFor(opts) {
    opts = opts || {};
    var origin = ORIGINS.indexOf(opts.origin) >= 0 ? opts.origin : 'chemist';
    var seed = (opts.seed === undefined ? 20261208 : opts.seed) >>> 0;
    return {
      seed: seed, scenario: 'm0', rulesVersion: rulesVersion(),
      seats: [
        { pid: 'p0', name: opts.name || DEFAULT_NAMES[origin], ai: false, origin: origin },
        { pid: 'p1', name: 'Tuco', ai: true, origin: 'trucker', persona: 'tuco' }
      ]
    };
  }

  function initialState(setup) {
    if (!(RC.sim && RC.sim.state && RC.sim.state.create)) throw new Error('RC.sim.state.create missing (sim/state.js not loaded)');
    return RC.sim.state.create(clone(setup));
  }

  function stateHash(state) {
    if (RC.sim && RC.sim.state && RC.sim.state.hash) return RC.sim.state.hash(state);
    if (RC.core && RC.core.hash && RC.core.canon) return RC.core.hash.fnv1a(RC.core.canon.stringify(state));
    return 0;
  }

  /** Create a season. Returns {log, state, states:[state0..], results:[]} (states/results are runtime caches, not saved). */
  function create(opts) {
    var setup = setupFor(opts);
    var state = initialState(setup);
    var log = { v: 1, app: appVersion(), rules: rulesVersion(), setup: setup, weeks: [], meta: { progress: {}, post: {} } };
    return { log: log, state: state, states: [state], results: [] };
  }

  /** Resolve one week with plansByPid = {pid: Plan}; appends to the log. Plans must already be repaired. */
  function applyWeek(season, plansByPid) {
    if (!(RC.sim && RC.sim.resolve && RC.sim.resolve.week)) throw new Error('RC.sim.resolve.week missing (sim/resolve.js not loaded)');
    var before = season.state;
    var res = RC.sim.resolve.week(before, clone(plansByPid));
    var hash = (res.hash !== undefined) ? res.hash : stateHash(res.state);
    var w = (typeof before.week === 'number') ? before.week : season.log.weeks.length + 1;   // the week that was played
    var plans = {};
    seatPids(season.log.setup).forEach(function (pid) {
      var p = plansByPid[pid] || null;
      plans[pid] = { src: (p && p.src) || (pid === 'p0' ? 'human' : 'ai'), plan: clone(p) };
    });
    season.log.weeks.push({ w: w, plans: plans, hash: hash });
    season.state = res.state;
    season.states.push(res.state);
    season.results.push(res);
    return res;
  }

  function seatPids(setup) { return (setup.seats || []).map(function (s) { return s.pid; }); }

  /** Replay a log from scratch. → {ok, state, states, hashes, results, mismatchAt (week number or null), error} */
  function replay(log, opts) {
    opts = opts || {};
    var out = { ok: true, state: null, states: [], hashes: [], results: [], mismatchAt: null, error: null };
    try {
      var state = initialState(log.setup);
      out.states.push(state);
      for (var i = 0; i < log.weeks.length; i++) {
        var wk = log.weeks[i], plans = {};
        seatPids(log.setup).forEach(function (pid) { if (wk.plans[pid]) plans[pid] = clone(wk.plans[pid].plan); });
        var res = RC.sim.resolve.week(state, plans);
        var h = (res.hash !== undefined) ? res.hash : stateHash(res.state);
        out.hashes.push(h);
        if (!opts.noResults) out.results.push(res);
        state = res.state;
        out.states.push(state);
        if (wk.hash !== undefined && wk.hash !== h && out.mismatchAt === null) { out.mismatchAt = wk.w; out.ok = false; if (opts.stopOnMismatch) break; }
      }
      out.state = state;
    } catch (e) { out.ok = false; out.error = String(e && e.stack || e); }
    return out;
  }

  /** Rebuild a runtime season from a saved log (replays and checks hashes). */
  function fromLog(log) {
    var r = replay(log);
    if (r.error) throw new Error('replay failed: ' + r.error);
    if (r.mismatchAt !== null) warn('mm', 'replay hash mismatch at week ' + r.mismatchAt + ' (rules changed?)');
    return { log: log, state: r.state, states: r.states, results: r.results, mismatchAt: r.mismatchAt };
  }

  // ---------- persistence ----------
  function ls() {
    if (storageOk === false) return null;
    try {
      var s = (typeof localStorage !== 'undefined') ? localStorage : null;
      if (!s) { storageOk = false; return null; }
      var t = '__rc_probe'; s.setItem(t, '1'); s.removeItem(t);
      storageOk = true; return s;
    } catch (e) { storageOk = false; warn('ls', 'localStorage unavailable; progress kept in memory only'); return null; }
  }
  function slotKey(slot) { return KEY + (slot ? ':' + slot : ''); }
  function serialize(season) { return JSON.stringify({ log: season.log, at: (season.state && season.state.week) || 0 }); }
  function save(season, slot) {
    var str = serialize(season), s = ls();
    mem[slotKey(slot)] = str;
    if (s) { try { s.setItem(slotKey(slot), str); return true; } catch (e) { warn('save', 'save failed: ' + e); } }
    return false;
  }
  function loadLog(slot) {
    var str = null, s = ls();
    if (s) { try { str = s.getItem(slotKey(slot)); } catch (e) { str = null; } }
    if (!str) str = mem[slotKey(slot)] || null;
    if (!str) return null;
    try { var d = JSON.parse(str); return d && d.log && d.log.setup ? d.log : null; } catch (e) { return null; }
  }
  function load(slot) { var log = loadLog(slot); if (!log) return null; try { return fromLog(log); } catch (e) { warn('load', String(e)); return null; } }
  function hasSave(slot) { return !!loadLog(slot); }
  function clear(slot) { delete mem[slotKey(slot)]; var s = ls(); if (s) { try { s.removeItem(slotKey(slot)); } catch (e) { /* ignore */ } } }

  /** Register a hot-reload snapshot getter (window.claude.hot), as in game/js/engine.js. */
  function registerHot(getter) {
    try {
      var w = (typeof window !== 'undefined') ? window : null;
      if (w && w.claude && w.claude.hot && typeof w.claude.hot.snapshot === 'function') { w.claude.hot.snapshot(getter); return true; }
    } catch (e) { /* ignore */ }
    return false;
  }
  /** Read a hot snapshot if the host provides one (best effort; API shape uncertain). */
  function hotRestore() {
    try {
      var w = (typeof window !== 'undefined') ? window : null;
      var h = w && w.claude && w.claude.hot;
      if (!h) return null;
      var snap = (typeof h.restore === 'function') ? h.restore() : (h.state || h.data || null);
      return snap && snap.log && snap.log.setup ? snap.log : null;
    } catch (e) { return null; }
  }

  return {
    KEY: KEY, ORIGINS: ORIGINS, DEFAULT_NAMES: DEFAULT_NAMES,
    setupFor: setupFor, initialState: initialState, create: create, applyWeek: applyWeek, replay: replay, fromLog: fromLog,
    stateHash: stateHash, serialize: serialize, save: save, load: load, loadLog: loadLog, hasSave: hasSave, clear: clear,
    registerHot: registerHot, hotRestore: hotRestore,
    storageAvailable: function () { return !!ls(); }
  };
})();
if (typeof module !== 'undefined') module.exports = RC.app.season;
