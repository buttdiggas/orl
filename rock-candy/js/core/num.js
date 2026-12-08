/* ROCK CANDY — core/num.js: deterministic math using only + - * / (no built-in exp/log/pow),
   so every JS engine gets bit-identical results. Plus largest-remainder integer rounding. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.core = RC.core || {};
RC.core.num = (function () {
  'use strict';

  // Cody-Waite split of ln 2 (fdlibm): k*LN2_HI is exact for |k| < 2048.
  var LN2_HI = 6.93147180369123816490e-01;
  var LN2_LO = 1.90821492927058770002e-10;
  var INV_LN2 = 1.44269504088896338700e+00;
  var SQRT2 = 1.4142135623730951, SQRT1_2 = 0.7071067811865476;
  var TWO64 = 18446744073709551616, INV_TWO64 = 1 / 18446744073709551616;

  // 2^k exactly, |k| <= 1023, by binary exponentiation of 2 or 1/2 (all products exact).
  function pow2(k) {
    var base = k < 0 ? 0.5 : 2, n = k < 0 ? -k : k, r = 1;
    while (n > 0) { if (n & 1) r *= base; base *= base; n >>= 1; }
    return r;
  }

  function dexp(x) {
    if (x !== x) return NaN;
    if (x > 709.782712893384) return Infinity;
    if (x < -745.1332191019412) return 0;
    if (x === 0) return 1;
    var k = Math.round(x * INV_LN2);
    var r = (x - k * LN2_HI) - k * LN2_LO;          // |r| <= ~0.3466
    // e^r = 1 + r*q, q = sum_{n>=1} r^(n-1)/n!  (Horner; truncation < 1e-20 at degree 20)
    var q = 1;
    for (var n = 20; n >= 2; n--) q = 1 + q * r / n;
    var y = 1 + r * q;
    // scale by 2^k in two exact-power steps to cover the full range
    if (k > 1023) return y * pow2(1023) * pow2(k - 1023);
    if (k < -1022) return y * pow2(-1022) * pow2(k + 1022);
    return y * pow2(k);
  }

  function dlog(x) {
    if (x !== x || x < 0) return NaN;
    if (x === 0) return -Infinity;
    if (x === Infinity) return Infinity;
    var e = 0, m = x;
    while (m >= TWO64) { m *= INV_TWO64; e += 64; }
    while (m < INV_TWO64) { m *= TWO64; e -= 64; }
    while (m >= SQRT2) { m *= 0.5; e += 1; }
    while (m < SQRT1_2) { m *= 2; e -= 1; }
    // log m = 2 atanh(s), s = (m-1)/(m+1), |s| <= 0.1716
    var s = (m - 1) / (m + 1), s2 = s * s;
    var t = 0;
    for (var j = 31; j >= 3; j -= 2) t = 1 / j + s2 * t;   // 1/3 + s2/5 + ... + s2^14/31
    var logm = 2 * s + 2 * s * s2 * t;
    return e * LN2_HI + (e * LN2_LO + logm);
  }

  function isOddInt(b) { return Math.floor(b) === b && Math.floor(b / 2) * 2 !== b; }

  // a^b = dexp(b * dlog(a)), with the usual special cases (0, 1, negative base with integer b).
  function dpow(a, b) {
    if (b === 0) return 1;
    if (a === 1) return 1;
    if (a !== a || b !== b) return NaN;
    if (b === 1) return a;
    if (a === 0) return b > 0 ? 0 : Infinity;
    if (a < 0) {
      if (Math.floor(b) !== b) return NaN;
      var v = dexp(b * dlog(-a));
      return isOddInt(b) ? -v : v;
    }
    return dexp(b * dlog(a));
  }

  // Split integer `total` proportionally to `weights` so the parts sum exactly to total.
  // Floors first, then +1 to the largest fractional remainders; ties broken by tieKeys
  // (ascending string order), then by index. Non-positive/non-finite weights count as 0;
  // if all weights are 0 the total is split evenly by the same rule.
  function roundLargestRemainder(weights, total, tieKeys) {
    var n = weights.length, i;
    var out = new Array(n);
    if (n === 0) return out;
    total = Math.floor(total);
    var w = new Array(n), W = 0;
    for (i = 0; i < n; i++) { var x = +weights[i]; w[i] = (x > 0 && isFinite(x)) ? x : 0; W += w[i]; }
    if (W === 0) { for (i = 0; i < n; i++) w[i] = 1; W = n; }
    var rem = new Array(n), used = 0;
    for (i = 0; i < n; i++) {
      var exact = w[i] * total / W;
      var f = Math.floor(exact);
      out[i] = f; rem[i] = exact - f; used += f;
    }
    var left = total - used;
    if (left !== 0) {
      var idx = [];
      for (i = 0; i < n; i++) idx.push(i);
      idx.sort(function (p, q) {
        if (rem[p] !== rem[q]) return rem[q] - rem[p];
        var kp = tieKeys ? String(tieKeys[p]) : '', kq = tieKeys ? String(tieKeys[q]) : '';
        if (kp !== kq) return kp < kq ? -1 : 1;
        return p - q;
      });
      var step = left > 0 ? 1 : -1;
      if (step < 0) idx.reverse();           // float slack the other way: take from the smallest remainders
      for (var j = 0; left !== 0; j = (j + 1) % n) {
        if (step < 0 && out[idx[j]] <= 0) { continue; }
        out[idx[j]] += step; left -= step;
      }
    }
    return out;
  }

  return { dexp: dexp, dlog: dlog, dpow: dpow, roundLargestRemainder: roundLargestRemainder, pow2: pow2,
           LN2: LN2_HI + LN2_LO };
})();
if (typeof module !== 'undefined') module.exports = RC.core.num;
