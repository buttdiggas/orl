/* ROCK CANDY — core/rng.js: deterministic substreams. sfc32 seeded by FNV-1a of "seed|key1|key2...". */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.core = RC.core || {};
RC.core.rng = (function () {
  'use strict';

  // hash.js loads after rng.js in index.html; resolve it lazily at call time.
  function fnv1a(s) {
    if (!RC.core.hash && typeof require !== 'undefined') require('./hash.js');
    return RC.core.hash.fnv1a(s);
  }

  // stream(seed, ...keys) -> {next()->[0,1), int(n)->0..n-1, pick(arr), u32()}
  function stream(seed) {
    var parts = [String(seed >>> 0)];
    for (var i = 1; i < arguments.length; i++) parts.push(String(arguments[i]));
    var base = parts.join('|');
    var a = fnv1a(base), b = fnv1a(base + '#b'), c = fnv1a(base + '#c'), d = fnv1a(base + '#d') | 1;

    function u32() {
      var t = (((a + b) | 0) + d) | 0;
      d = (d + 1) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      c = (c + t) | 0;
      return t >>> 0;
    }
    for (var w = 0; w < 15; w++) u32();   // warm-up

    function next() { return u32() / 4294967296; }
    function int(n) { return Math.floor(next() * n); }
    function pick(arr) { return arr[int(arr.length)]; }
    return { next: next, int: int, pick: pick, u32: u32 };
  }

  return { stream: stream };
})();
if (typeof module !== 'undefined') module.exports = RC.core.rng;
