/* ROCK CANDY — sim/score.js: weekly score for one player. Pure, integer cents.
   week(state, pid) -> {profit, netWorth, heat}
     profit   = profit of the player's last report in state.history (0 before week 1 is resolved);
     netWorth = cash + 50 % of kitchen and vehicle value + inventory at ingredient cost (03 §5.5).
                M0 has no clean/dirty split, so cash counts in full (03's 0.85·dirty arrives with laundering).
                Product stock (incl. tanks and corner stock) is valued at the legal-price ingredient cost per kg
                of its recipe; SYR at the CS price;
     heat     = state heat in tenths. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.sim = RC.sim || {};
RC.sim.score = (function () {
  'use strict';

  function dep() {
    if (typeof require !== 'undefined') {
      if (!RC.sim.rules) require('./rules.js');
      if (!RC.content.catalogue) require('../content/catalogue.js');
    }
  }

  // cents per kg of each inventory item at legal ingredient prices
  function unitValues(R) {
    var cat = RC.content.catalogue, v = {};
    v.SUG = R.buy.SUG.legal.price; v.CS = R.buy.CS.grocery.price; v.FC = R.buy.FC.grocery.price; v.SYR = v.CS;
    R.products.forEach(function (p) {
      var pr = cat.product(p), c = 0;
      Object.keys(pr.recipe).sort().forEach(function (r) { c += (v[r] !== undefined ? v[r] : cat.ingredient(r).price) * pr.recipe[r]; });
      v[p] = c / pr.yield;            // (cents/kg × dag) / dag = cents per kg of product
    });
    return v;
  }

  function inventoryValue(state, pid) {
    dep();
    var R = RC.sim.rules.get(state.rules || 1), P = state.players[pid], v = unitValues(R), t = 0;
    Object.keys(P.inv || {}).sort().forEach(function (n) {
      R.items.forEach(function (k) { t += (P.inv[n][k] || 0) * (v[k] || 0) / 100; });
    });
    (P.tanks || []).forEach(function (tk) { t += tk.qty * (v[tk.p] || 0) / 100; });
    return Math.round(t);
  }

  function assetValue(state, pid) {
    dep();
    var R = RC.sim.rules.get(state.rules || 1), P = state.players[pid], t = 0;
    (P.kitchens || []).forEach(function (k) { t += R.kitchens[k.kind].value; });
    (P.fleet || []).forEach(function (f) { t += R.vehicles[f.kind].value; });
    return Math.round(t * R.netWorth.assetFrac);
  }

  function week(state, pid) {
    dep();
    var P = state.players[pid], profit = 0, h = state.history || [];
    for (var i = h.length - 1; i >= 0; i--) {
      var r = h[i].reports && h[i].reports[pid];
      if (r) { profit = r.profit || 0; break; }
    }
    return { profit: profit, netWorth: P.cash + assetValue(state, pid) + inventoryValue(state, pid), heat: P.heat };
  }

  return { week: week, inventoryValue: inventoryValue, assetValue: assetValue, unitValues: unitValues };
})();
if (typeof module !== 'undefined') module.exports = RC.sim.score;
