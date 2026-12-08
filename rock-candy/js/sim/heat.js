/* ROCK CANDY — sim/heat.js: heat accrual, 03 §5.1 (no raids in M0).
   State heat is an int in tenths (0..1000 ≙ 0..100). Parts are ints in tenths:
     sell     = Σ η_p · m_j · sold_kg                          (sales)
     ship     = Σ runs Σ loaded arcs h_a · vm_v                (from logistics)
     facility = FREEZER/RV: 1.0 + 0.1 per consecutive week at the site (cap 2.0)
     cook     = 0.5 · black-market SUG kg / 100                (purchases)
     (resolve adds corner stock 0.01/kg left in territories to `sell`, 03 §5.1)
   H' = clamp(0, 1000, round(δ·H + Σ parts)), δ = 0.70. Constants from RC.sim.rules when present. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.sim = RC.sim || {};
RC.sim.heat = (function () {
  'use strict';

  var FACILITY = { FREEZER: { base: 1.0, step: 0.1, cap: 2.0 }, RV: { base: 1.0, step: 0.1, cap: 2.0 },
                   BASEMENT: { base: 2.0, step: 0, cap: 2.0 }, BAKERY: { base: 0.5, step: 0, cap: 0.5 } };

  function delta() {
    var r = RC.sim.demand.rules(), h = r.heat || {};
    if (typeof h.deltaPm === 'number') return h.deltaPm / 1000;
    return (typeof h.delta === 'number' && h.delta > 0 && h.delta < 1) ? h.delta : 0.70;
  }

  function maxHeat() {
    var h = RC.sim.demand.rules().heat || {};
    return typeof h.max === 'number' ? h.max : 1000;
  }

  // Corner-stock heat (03 §5.1: 0.01 per kg per week), tenths, unrounded. rules.heat.cornerTenthsPerKg if set.
  function cornerRaw(dag) {
    var h = RC.sim.demand.rules().heat || {};
    var per = typeof h.cornerTenthsPerKg === 'number' ? h.cornerTenthsPerKg : 0.1;
    return per * dag / 100;
  }

  // Sales heat for selling `soldDag` of p in node j, tenths (unrounded).
  function sellRaw(j, p, soldDag) {
    var pr = RC.sim.demand.product(p) || {}, n = RC.sim.demand.node(j) || {};
    var eta = typeof pr.eta === 'number' ? pr.eta : 0, m = typeof n.m === 'number' ? n.m : 1;
    return eta * m * (soldDag / 100) * 10;
  }

  // Facility heat for the player's kitchens this week, tenths (unrounded).
  // A kitchen may carry `since` (first week at its site); otherwise it is assumed parked since week 1.
  function facilityRaw(state, pid) {
    var pl = state.players[pid], ks = (pl && pl.kitchens) || [], h = 0;
    var rk = RC.sim.demand.rules().kitchens || {};
    for (var i = 0; i < ks.length; i++) {
      var K = rk[ks[i].kind], f;
      if (K && typeof K.heatBase === 'number') f = { base: K.heatBase / 10, step: (K.heatPerWeek || 0) / 10, cap: (K.heatCap || K.heatBase) / 10 };
      else f = FACILITY[ks[i].kind] || FACILITY.FREEZER;
      var since = typeof ks[i].since === 'number' ? ks[i].since : 1;
      var weeks = Math.max(0, (state.week || 1) - since);         // consecutive weeks before this one
      h += Math.min(f.cap, f.base + f.step * weeks);
    }
    return h * 10;
  }

  // Black-market purchase heat from a (repaired) plan, tenths (unrounded).
  function purchaseRaw(plan) {
    var b = (plan && plan.buy) || [], kg = 0;
    for (var i = 0; i < b.length; i++) {
      if (b[i] && b[i].item === 'SUG' && typeof b[i].src === 'string' && b[i].src.indexOf('smug') === 0) kg += (b[i].q || 0) / 100;
    }
    var per = RC.sim.demand.rules().blackHeatPer100kg;
    return (typeof per === 'number' ? per : 5) * kg / 100;
  }

  // Contract: accrue(state, pid, parts) → newHeat (int tenths). parts in tenths.
  function accrue(state, pid, parts) {
    var H = (state.players[pid] && state.players[pid].heat) || 0, inflow = 0;
    var keys = ['cook', 'ship', 'sell', 'facility'];
    for (var i = 0; i < keys.length; i++) if (parts && typeof parts[keys[i]] === 'number') inflow += parts[keys[i]];
    var h = Math.round(delta() * H + inflow);
    var mx = maxHeat();
    return h < 0 ? 0 : (h > mx ? mx : h);
  }

  return { accrue: accrue, cornerRaw: cornerRaw, sellRaw: sellRaw, facilityRaw: facilityRaw, purchaseRaw: purchaseRaw, delta: delta };
})();
if (typeof module !== 'undefined') module.exports = RC.sim.heat;
