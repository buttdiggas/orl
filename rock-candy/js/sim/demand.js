/* ROCK CANDY — sim/demand.js: reference demand per (territory, product, week), 03 §4.1.
   potential() = D0_jp · S_p(w) · E_jp(w) in dag (integer). The market size at the posted prices
   (constant elasticity on the share-weighted price, 03 §4.4) is computed in market.js. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.sim = RC.sim || {};
RC.sim.demand = (function () {
  'use strict';

  // 03 §1.1 seasonal bumps (Halloween a_p at w=8, Thanksgiving b_p at w=12), used if the catalogue lacks them.
  var BUMPS = { HC: { a: 0.6, b: 0 }, BR: { a: 0.2, b: 0 }, GU: { a: 0.5, b: 0 }, CA: { a: 0.3, b: 0.4 },
                FU: { a: 0.1, b: 0.5 }, LO: { a: 0.7, b: 0 }, CC: { a: 0.5, b: 0 }, TR: { a: 0.1, b: 0.6 } };

  function rules() {
    return (RC.sim.rules && RC.sim.rules.get) ? (RC.sim.rules.get(1) || {}) : {};
  }

  function product(p) {
    var c = RC.content && RC.content.catalogue, list = (c && c.products) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === p) return list[i];
    return null;
  }

  function node(j) {
    var c = RC.content && RC.content.county, list = (c && c.nodes) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === j) return list[i];
    return null;
  }

  // S_p(w) = 1 + a_p·exp(−(w−8)²/2) + b_p·exp(−(w−12)²/1.5)
  function season(p, week) {
    var num = RC.core.num, pr = product(p) || {}, d = BUMPS[p] || { a: 0, b: 0 };
    var a = (typeof pr.a === 'number') ? pr.a : (typeof pr.halloween === 'number' ? pr.halloween : d.a);
    var b = (typeof pr.b === 'number') ? pr.b : (typeof pr.thanksgiving === 'number' ? pr.thanksgiving : d.b);
    var w = +week || 0, s = 1;
    if (a) s += a * num.dexp(-(w - 8) * (w - 8) / 2);
    if (b) s += b * num.dexp(-(w - 12) * (w - 12) / 1.5);
    return s;
  }

  // E_jp(w): product of active event multipliers. M0 has no events; honours state.events[] of
  // shape {week, node, p, mul} if a later system adds them.
  function eventMul(state, j, p, week) {
    var ev = (state && state.events) || [], m = 1;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e && e.week === week && (!e.node || e.node === j) && (!e.p || e.p === p) && typeof e.mul === 'number') m *= e.mul;
    }
    return m;
  }

  // Unrounded potential in dag (market.js uses it for exact arithmetic).
  function potentialRaw(state, j, p, week) {
    var n = node(j);
    if (!n || !n.base || !n.base[p]) return 0;
    return n.base[p] * 100 * season(p, week) * eventMul(state, j, p, week);   // kg → dag
  }

  // Contract: potential(state, node, p, week) → dag (integer).
  function potential(state, j, p, week) {
    return Math.round(potentialRaw(state, j, p, week));
  }

  return { potential: potential, potentialRaw: potentialRaw, season: season, eventMul: eventMul,
           product: product, node: node, rules: rules };
})();
if (typeof module !== 'undefined') module.exports = RC.sim.demand;
