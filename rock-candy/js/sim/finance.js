/* ROCK CANDY — sim/finance.js: 03 §7 R5 money for one player. Pure, integer cents.
   settle(state, pid, lines) -> new cash (cents). `lines` is either
     - an array of {id, cents} with SIGNED cents (revenue > 0, costs < 0), or
     - an object {revenue, ingredients, production, transport, fixed, interest, other} of POSITIVE amounts
       (everything except revenue is a cost). Missing keys count as 0.
   Helpers: fixed(state,pid) weekly fixed costs; interest(state,pid) emergency-loan interest on negative
   cash (10 %/wk, rounded up); lines(state,pid,parts) builds the standard signed line list incl. both. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.sim = RC.sim || {};
RC.sim.finance = (function () {
  'use strict';

  function dep() { if (typeof require !== 'undefined' && !RC.sim.rules) require('./rules.js'); }
  function int(x) { var n = +x; return isFinite(n) ? Math.round(n) : 0; }

  function fixed(state, pid) {
    dep();
    var R = RC.sim.rules.get(state.rules || 1), P = state.players[pid], t = 0;
    (P.kitchens || []).forEach(function (k) { t += R.kitchens[k.kind].fixed; });
    (P.fleet || []).forEach(function (v) { t += R.vehicles[v.kind].fixed; });
    return t;
  }

  function interest(state, pid) {
    dep();
    var R = RC.sim.rules.get(state.rules || 1), c = state.players[pid].cash;
    return c < 0 ? Math.ceil(-c * R.loanRatePct / 100) : 0;
  }

  var COSTS = ['ingredients', 'production', 'transport', 'fixed', 'interest', 'other'];

  function lines(state, pid, parts) {
    parts = parts || {};
    var out = [{ id: 'revenue', cents: int(parts.revenue) }];
    COSTS.forEach(function (k) {
      var v = k === 'fixed' ? (parts.fixed !== undefined ? parts.fixed : fixed(state, pid))
            : k === 'interest' ? (parts.interest !== undefined ? parts.interest : interest(state, pid)) : parts[k];
      out.push({ id: k, cents: -int(v) });
    });
    return out;
  }

  function settle(state, pid, ls) {
    var cash = state.players[pid].cash;
    if (Array.isArray(ls)) {
      ls.forEach(function (l) { cash += int(l && l.cents); });
    } else if (ls && typeof ls === 'object') {
      cash += int(ls.revenue);
      COSTS.forEach(function (k) { cash -= int(ls[k]); });
    }
    return cash;
  }

  return { settle: settle, fixed: fixed, interest: interest, lines: lines };
})();
if (typeof module !== 'undefined') module.exports = RC.sim.finance;
