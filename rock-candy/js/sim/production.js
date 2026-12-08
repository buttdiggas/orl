/* ROCK CANDY — sim/production.js: 03 §7 R1–R2 for one player (buy, release tanks, cook). Pure.
   run(state, pid, plan) -> {
     inv:{node:{item:deltaDag}},          // add to state inventory (purchases, use, output, released tanks)
     produced:{HC,BR,SYR} (dag),          // BR = put into tanks this week (sellable next week)
     released:{BR} (dag),                 // tanks whose ready week has come; moved into kitchen stock
     tanks:[{p,qty,ready,k}],             // the player's NEW tank list (replaces state tanks)
     costs:{ingredients, production, total} (cents), buys:[{item,src,q,cost}],
     use:{node:{SUG,CS,SYR,FC}}, stove:{K1:{used,cap}}, labour:{K1:{used,cap}}, rush:{K1:bool},
     quality:{HC,BR} (per mille, stock-weighted after cooking), heatParts:{cook,facility} (tenths),
     plan (the repaired plan actually executed), warnings }
   The plan is passed through RC.sim.plan.repair first, so stock can never go negative.
   Market-wide smuggler caps (03 R1 pro rata) are applied by resolve before calling run. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.sim = RC.sim || {};
RC.sim.production = (function () {
  'use strict';

  function dep() {
    if (typeof require !== 'undefined') {
      if (!RC.sim.rules) require('./rules.js');
      if (!RC.sim.state) require('./state.js');
      if (!RC.sim.plan) require('./plan.js');
    }
  }

  function run(state, pid, plan) {
    dep();
    var R = RC.sim.rules.get(state.rules || 1), cat = RC.content.catalogue;
    var P = state.players[pid];
    var rep = RC.sim.plan.repair(state, pid, plan), pl = rep.plan;
    var res = { inv: {}, produced: { HC: 0, BR: 0, SYR: 0 }, released: { BR: 0 }, tanks: [],
                costs: { ingredients: 0, production: 0, total: 0 }, buys: [], use: {}, stove: {}, labour: {}, rush: {},
                quality: {}, heatParts: { cook: 0, facility: 0 }, plan: pl, warnings: rep.warnings.slice() };
    function d(node, item, q) {
      if (!q) return;
      res.inv[node] = res.inv[node] || {};
      res.inv[node][item] = (res.inv[node][item] || 0) + q;
    }
    var k0 = P.kitchens[0];
    function nodeOf(kid) { for (var i = 0; i < P.kitchens.length; i++) if (P.kitchens[i].id === kid) return P.kitchens[i].node; return k0.node; }

    // R1 buys (delivered to the first kitchen)
    var blackDag = 0;
    pl.buy.forEach(function (b) {
      var S = R.buy[b.item][b.src], c = Math.round(S.price * b.q / 100);
      res.buys.push({ item: b.item, src: b.src, q: b.q, cost: c });
      res.costs.ingredients += c;
      d(k0.node, b.item, b.q);
      if (b.item === 'SUG' && b.src !== 'legal') blackDag += b.q;
    });
    res.heatParts.cook = Math.round(blackDag * R.blackHeatPer100kg / 10000);

    // release tanks that are ready; keep the rest
    (P.tanks || []).forEach(function (t) {
      if (t.ready <= state.week) { d(nodeOf(t.k), t.p, t.qty); res.released[t.p] = (res.released[t.p] || 0) + t.qty; }
      else res.tanks.push({ p: t.p, qty: t.qty, ready: t.ready, k: t.k });
    });

    // R2 cook: per kitchen, BR first (its syrup is usable this week), SYR before CS
    var newQ = { HC: 0, BR: 0 };   // dag cooked × quality, for the stock-weighted mean
    P.kitchens.forEach(function (k) {
      var K = R.kitchens[k.kind], n = { HC: 0, BR: 0 };
      pl.cook.forEach(function (c) { if (c.k === k.id) n[c.p] += c.batches; });
      var x = RC.sim.plan.cookNeeds(R, n);
      res.stove[k.id] = { used: x.stove, cap: K.stoveH };
      res.labour[k.id] = { used: x.labour, cap: K.labourH };
      var rush = x.stove * 1000 > K.stoveH * R.rush.utilPm;
      res.rush[k.id] = rush;
      var q = Math.max(0, K.q - (rush ? R.rush.penalty : 0));
      var inv = P.inv[k.node] || {}, delta = res.inv[k.node] || {};
      var syrAvail = (inv.SYR || 0) + (delta.SYR || 0) + x.syr;
      var syrUse = Math.min(syrAvail, x.need.CS);
      res.use[k.node] = { SUG: x.need.SUG, CS: x.need.CS - syrUse, SYR: syrUse, FC: x.need.FC };
      d(k.node, 'SUG', -x.need.SUG); d(k.node, 'FC', -x.need.FC);
      d(k.node, 'CS', -(x.need.CS - syrUse));
      d(k.node, 'SYR', x.syr - syrUse);
      res.produced.SYR += x.syr;
      ['BR', 'HC'].forEach(function (p) {
        if (!n[p]) return;
        var pr = cat.product(p), out = pr.yield * n[p];
        res.produced[p] += out;
        res.costs.production += RC.sim.state.batchCost(R, pr) * n[p];
        newQ[p] += out * q;
        if (pr.tankDays > 0) {
          for (var i = 0; i < n[p]; i++) res.tanks.push({ p: p, qty: pr.yield, ready: state.week + R.tankWeeks, k: k.id });
        } else d(k.node, p, out);
      });
      // facility heat (03 §2.1): 1.0 + 0.1 per consecutive week at the same site, cap 2.0 (tenths)
      res.heatParts.facility += Math.min(K.heatCap, K.heatBase + K.heatPerWeek * Math.max(0, state.week - (k.since || state.week)));
    });
    res.costs.total = res.costs.ingredients + res.costs.production;

    // stock-weighted quality of everything the player holds after cooking (incl. tanks)
    R.products.forEach(function (p) {
      var old = 0;
      Object.keys(P.inv).sort().forEach(function (node) { old += P.inv[node][p] || 0; });
      (P.tanks || []).forEach(function (t) { if (t.p === p) old += t.qty; });
      var tot = old + res.produced[p];
      res.quality[p] = tot > 0 ? Math.round((old * P.quality[p] + newQ[p]) / tot) : (res.produced[p] ? Math.round(newQ[p] / res.produced[p]) : P.quality[p]);
    });
    return res;
  }

  return { run: run };
})();
if (typeof module !== 'undefined') module.exports = RC.sim.production;
