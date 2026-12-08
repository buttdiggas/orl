/* ROCK CANDY — core/util.js: small pure helpers (clone, sum, clamp, formatting). */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.core = RC.core || {};
RC.core.util = (function () {
  'use strict';

  // Deep clone for plain JSON data (objects, arrays, numbers, strings, booleans, null).
  function clone(v) {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) {
      var a = new Array(v.length);
      for (var i = 0; i < v.length; i++) a[i] = clone(v[i]);
      return a;
    }
    var o = {};
    var ks = Object.keys(v);
    for (var j = 0; j < ks.length; j++) {
      var x = v[ks[j]];
      if (x !== undefined && typeof x !== 'function') o[ks[j]] = clone(x);
    }
    return o;
  }

  function sum(arr, f) {
    var s = 0;
    for (var i = 0; i < arr.length; i++) s += f ? f(arr[i], i) : arr[i];
    return s;
  }

  function clamp(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }

  function sortedKeys(obj) { return obj ? Object.keys(obj).sort() : []; }

  // Integer with thousands separators: 1234567 -> '1,234,567' (n >= 0 integer).
  function groupInt(n) {
    var s = String(n), out = '';
    while (s.length > 3) { out = ',' + s.slice(-3) + out; s = s.slice(0, -3); }
    return s + out;
  }

  // Round half away from zero (symmetric for negatives).
  function roundAway(x) { return x < 0 ? -Math.round(-x) : Math.round(x); }

  // dag (10 g) -> kg string with one decimal: 1250 -> '12.5', 123456 -> '1,234.6'.
  function kg(dag) {
    var t = roundAway((+dag || 0) / 10);           // tenths of a kg
    var neg = t < 0; if (neg) t = -t;
    return (neg ? '-' : '') + groupInt(Math.floor(t / 10)) + '.' + (t % 10);
  }

  // cents -> whole dollars with separators: 123456 -> '$1,235', -5000 -> '-$50'.
  function money(cents) {
    var d = roundAway((+cents || 0) / 100);
    var neg = d < 0; if (neg) d = -d;
    return (neg ? '-$' : '$') + groupInt(d);
  }

  return { clone: clone, sum: sum, clamp: clamp, sortedKeys: sortedKeys, kg: kg, money: money };
})();
if (typeof module !== 'undefined') module.exports = RC.core.util;
