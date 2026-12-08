/* ROCK CANDY — core/canon.js: canonical JSON (sorted keys, no -0, finite numbers only) for hashing. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.core = RC.core || {};
RC.core.canon = (function () {
  'use strict';

  // stringify(v, opts) — like JSON.stringify but object keys sorted, -0 written as 0,
  // NaN/Infinity throw. Undefined/function members are skipped (array slots -> null, as JSON).
  // Non-integer finite numbers are allowed (ES number->string is exactly specified);
  // pass {intsOnly:true} to make them throw too.
  function stringify(v, opts) {
    var intsOnly = !!(opts && opts.intsOnly);
    function num(n, path) {
      if (!isFinite(n)) throw new Error('canon: non-finite number at ' + path);
      if (intsOnly && Math.floor(n) !== n) throw new Error('canon: non-integer number at ' + path);
      if (n === 0) return '0';
      return String(n);
    }
    function ser(x, path) {
      if (x === null) return 'null';
      var t = typeof x;
      if (t === 'number') return num(x, path);
      if (t === 'string') return JSON.stringify(x);
      if (t === 'boolean') return x ? 'true' : 'false';
      if (t === 'undefined' || t === 'function') return undefined;
      if (t === 'bigint') throw new Error('canon: bigint at ' + path);
      if (Array.isArray(x)) {
        var a = [];
        for (var i = 0; i < x.length; i++) {
          var s = ser(x[i], path + '[' + i + ']');
          a.push(s === undefined ? 'null' : s);
        }
        return '[' + a.join(',') + ']';
      }
      var ks = Object.keys(x).sort(), out = [];
      for (var j = 0; j < ks.length; j++) {
        var sv = ser(x[ks[j]], path + '.' + ks[j]);
        if (sv !== undefined) out.push(JSON.stringify(ks[j]) + ':' + sv);
      }
      return '{' + out.join(',') + '}';
    }
    var r = ser(v, '$');
    return r === undefined ? 'null' : r;
  }

  return { stringify: stringify };
})();
if (typeof module !== 'undefined') module.exports = RC.core.canon;
