/* ROCK CANDY — sim/plan.js: empty / validate / repair of a weekly Plan (CONTRACTS_M0 §3). Pure, deterministic.
   repair() clips in 03 §7 R0 order — cash → capacity → stock — and returns a CANONICAL plan
   (entries merged, zero lines dropped, fixed order), so repair(repair(p).plan).plan deep-equals repair(p).plan.
   M0 conventions:
     - every purchase is delivered to the player's first kitchen (K1 at N5);
     - SYR (6 kg per BR batch) is usable in the SAME week, so BR is cooked before HC; SYR is consumed before CS;
     - BR goes into a tank (ready = week+1); HC cooked this week can be shipped this week;
     - ships run from a kitchen node or the hub; hub stock includes this week's inflow (pass-through). */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.sim = RC.sim || {};
RC.sim.plan = (function () {
  'use strict';

  function dep() {
    if (typeof require !== 'undefined') {
      if (!RC.sim.rules) require('./rules.js');
      if (!RC.content.catalogue) require('../content/catalogue.js');
      if (!RC.content.county) require('../content/county.js');
    }
  }

  var SRC_ORDER = ['legal', 'smugA', 'grocery'];
  var SRC_OK = ['human', 'ai', 'gams', 'standing'];

  function isInt(x) { return typeof x === 'number' && isFinite(x) && Math.floor(x) === x; }
  function toQ(x) { var n = +x; return isFinite(n) && n > 0 ? Math.floor(n) : 0; }
  function kg(d) { return (d / 100).toFixed(1) + ' kg'; }
  function cost(price, dag) { return Math.round(price * dag / 100); }

  function lastPrice(state, pid, j, p, R) {
    var m = state.market && state.market[j], lp = m && m.lastPrices && m.lastPrices[pid];
    return (lp && isInt(lp[p])) ? lp[p] : R.P0[p];
  }
  function bounds(R, p) {
    return { lo: Math.ceil(R.priceBounds.lo * R.P0[p]), hi: Math.floor(R.priceBounds.hi * R.P0[p]) };
  }

  function empty(state, pid) {
    dep();
    var R = RC.sim.rules.get(state.rules || 1), price = {};
    R.territories.forEach(function (j) {
      price[j] = {};
      R.products.forEach(function (p) { price[j][p] = lastPrice(state, pid, j, p, R); });
    });
    return { v: 1, buy: [], cook: [], ship: [], price: price, src: 'standing', notes: '' };
  }

  // Per-kitchen ingredient / capacity feasibility of a cook vector n = {HC, BR}.
  function cookNeeds(R, n) {
    var cat = RC.content.catalogue, need = { SUG: 0, CS: 0, FC: 0 }, stove = 0, labour = 0, syr = 0;
    R.products.forEach(function (p) {
      var pr = cat.product(p), k = n[p] || 0;
      need.SUG += (pr.recipe.SUG || 0) * k; need.CS += (pr.recipe.CS || 0) * k; need.FC += (pr.recipe.FC || 0) * k;
      stove += pr.stoveH * k; labour += pr.labourH * k;
      if (pr.byproduct) syr += pr.byproduct.qty * k;
    });
    return { need: need, stove: stove, labour: labour, syr: syr };
  }

  // repair(state, pid, plan) -> {plan, warnings:string[]}
  function repair(state, pid, plan) {
    dep();
    var R = RC.sim.rules.get(state.rules || 1), cat = RC.content.catalogue;
    var P = state.players[pid], W = [];
    plan = (plan && typeof plan === 'object') ? plan : {};
    var out = { v: 1, buy: [], cook: [], ship: [], price: {}, src: SRC_OK.indexOf(plan.src) >= 0 ? plan.src : 'human',
                notes: typeof plan.notes === 'string' ? plan.notes.slice(0, 280) : '' };
    var kit = P.kitchens[0], kNode = kit.node;

    // ---- 1. buys: merge, check sources, caps, then cash ----------------------------------------
    var bq = {};
    (Array.isArray(plan.buy) ? plan.buy : []).forEach(function (b) {
      if (!b || typeof b !== 'object') { W.push('buy: malformed line dropped'); return; }
      var srcs = R.buy[b.item];
      if (!srcs || !srcs[b.src]) { W.push('buy: ' + b.item + ' from ' + b.src + ' not available, dropped'); return; }
      if (!isInt(b.q) && toQ(b.q) > 0) W.push('buy ' + b.item + ' ' + b.src + ': quantity rounded down to whole dag');
      var key = b.item + '|' + b.src;
      bq[key] = (bq[key] || 0) + toQ(b.q);
    });
    var budget = Math.max(0, P.cash);
    R.ingredients.forEach(function (item) {
      SRC_ORDER.forEach(function (src) {
        var q = bq[item + '|' + src]; if (!q) return;
        var S = R.buy[item][src];
        if (S.capDag !== null && q > S.capDag) { W.push('buy ' + item + ' ' + src + ': clipped to the weekly cap ' + kg(S.capDag)); q = S.capDag; }
        var c = cost(S.price, q);
        if (c > budget) {
          var q2 = Math.floor(budget * 100 / S.price);
          W.push('buy ' + item + ' ' + src + ': not enough cash, clipped from ' + kg(q) + ' to ' + kg(q2));
          q = q2; c = cost(S.price, q);
        }
        budget -= c;
        if (q > 0) out.buy.push({ item: item, src: src, q: q });
      });
    });
    var bought = { SUG: 0, CS: 0, FC: 0 };
    out.buy.forEach(function (b) { bought[b.item] += b.q; });

    // ---- 2. cook: per kitchen, tanks → stove → labour → ingredients --------------------------
    var nq = {};
    (Array.isArray(plan.cook) ? plan.cook : []).forEach(function (c) {
      if (!c || typeof c !== 'object') { W.push('cook: malformed line dropped'); return; }
      var hasK = P.kitchens.some(function (k) { return k.id === c.k; });
      if (!hasK) { W.push('cook: unknown kitchen ' + c.k + ', dropped'); return; }
      if (R.products.indexOf(c.p) < 0) { W.push('cook: product ' + c.p + ' not available, dropped'); return; }
      if (!isInt(c.batches) && toQ(c.batches) > 0) W.push('cook ' + c.p + ': batches rounded down to an integer');
      nq[c.k + '|' + c.p] = (nq[c.k + '|' + c.p] || 0) + toQ(c.batches);
    });
    var made = {};          // per node: HC available from this week's cooking
    var reduceOrder = ['HC', 'BR'];   // when over capacity, cut HC batches first (BR holds the scarce tanks)
    P.kitchens.forEach(function (k, ki) {
      var K = R.kitchens[k.kind], n = {};
      R.products.forEach(function (p) { n[p] = nq[k.id + '|' + p] || 0; });
      var busy = (P.tanks || []).filter(function (t) { return t.k === k.id && t.ready > state.week; }).length;
      var freeT = Math.max(0, K.tanks - busy);
      if (n.BR > freeT) { W.push('cook BR at ' + k.id + ': only ' + freeT + ' free crystallisation tank(s)'); n.BR = freeT; }
      var inv = P.inv[k.node] || {};
      var avail = { SUG: inv.SUG || 0, CS: inv.CS || 0, FC: inv.FC || 0, SYR: inv.SYR || 0 };
      if (ki === 0) { avail.SUG += bought.SUG; avail.CS += bought.CS; avail.FC += bought.FC; }
      // pre-clamp each product alone to its stove / labour bound so the one-batch loop below stays short
      R.products.forEach(function (p) {
        var pr = cat.product(p);
        var ub = Math.min(Math.floor(K.stoveH / pr.stoveH), Math.floor(K.labourH / pr.labourH));
        if (n[p] > ub) { W.push('cook ' + p + ' at ' + k.id + ': clipped from ' + n[p] + ' to ' + ub + ' batches (stove/labour hours)'); n[p] = ub; }
      });
      var guard = 0;
      for (;;) {
        var x = cookNeeds(R, n), why = null, cut = null;
        if (x.stove > K.stoveH) why = 'stove hours (' + K.stoveH + ' h)';
        else if (x.labour > K.labourH) why = 'labour hours (' + K.labourH + ' h)';
        else if (x.need.SUG > avail.SUG) why = 'sugar on hand';
        else if (x.need.FC > avail.FC) why = 'flavour kit on hand';
        else if (x.need.CS > avail.CS + avail.SYR + x.syr) { why = 'corn syrup + syrup on hand'; cut = 'HC'; }
        if (!why || ++guard > 100000) break;
        var p = cut;
        if (!p) for (var i = 0; i < reduceOrder.length; i++) if (n[reduceOrder[i]] > 0) { p = reduceOrder[i]; break; }
        if (!p || !n[p]) break;
        n[p] -= 1;
        W.push('cook ' + p + ' at ' + k.id + ': one batch cut, not enough ' + why);
      }
      made[k.node] = made[k.node] || { HC: 0, BR: 0 };
      R.products.forEach(function (p) {
        if (n[p] > 0) out.cook.push({ k: k.id, p: p, batches: n[p] });
        var pr = cat.product(p);
        if (!pr.tankDays) made[k.node][p] += pr.yield * n[p];
      });
    });

    // ---- 3. ships: from kitchen nodes, then from the hub; clip to stock --------------------
    var order = RC.content.county.nodeIds;
    var sq = {};
    (Array.isArray(plan.ship) ? plan.ship : []).forEach(function (s) {
      if (!s || typeof s !== 'object') { W.push('ship: malformed line dropped'); return; }
      var fromOk = s.from === R.hub || P.kitchens.some(function (k) { return k.node === s.from; });
      var toOk = s.to === R.hub || R.territories.indexOf(s.to) >= 0;
      if (!fromOk || !toOk || s.from === s.to) { W.push('ship ' + s.from + '→' + s.to + ': lane not allowed, dropped'); return; }
      if (R.products.indexOf(s.p) < 0) { W.push('ship: product ' + s.p + ' not available, dropped'); return; }
      var key = s.from + '|' + s.to + '|' + s.p;
      sq[key] = (sq[key] || 0) + toQ(s.q);
    });
    var stock = {};
    function have(node, p) {
      var key = node + '|' + p;
      if (stock[key] === undefined) {
        var v = ((P.inv[node] || {})[p] || 0) + ((made[node] || {})[p] || 0);
        (P.tanks || []).forEach(function (t) {
          var k = P.kitchens.filter(function (kk) { return kk.id === t.k; })[0];
          if (t.p === p && t.ready <= state.week && (k ? k.node : kNode) === node) v += t.qty;
        });
        stock[key] = v;
      }
      return stock[key];
    }
    var froms = order.filter(function (n) { return n !== R.hub; }).concat([R.hub]);   // hub last: it receives first
    froms.forEach(function (from) {
      order.forEach(function (to) {
        R.products.forEach(function (p) {
          var q = sq[from + '|' + to + '|' + p]; if (!q) return;
          var h = have(from, p);
          if (q > h) { W.push('ship ' + p + ' ' + from + '→' + to + ': clipped from ' + kg(q) + ' to stock ' + kg(h)); q = h; }
          if (q <= 0) return;
          stock[from + '|' + p] = h - q;
          if (to === R.hub) stock[to + '|' + p] = have(to, p) + q;
          out.ship.push({ from: from, to: to, p: p, q: q });
        });
      });
    });

    // ---- 4. prices: every territory × product, integer cents/kg in [0.3·P0, 3·P0] -------------
    var pin = (plan.price && typeof plan.price === 'object') ? plan.price : {};
    R.territories.forEach(function (j) {
      out.price[j] = {};
      R.products.forEach(function (p) {
        var v = pin[j] ? pin[j][p] : undefined, b = bounds(R, p);
        if (typeof v !== 'number' || !isFinite(v)) {
          v = lastPrice(state, pid, j, p, R);
          if (pin[j] && pin[j][p] !== undefined) W.push('price ' + j + ' ' + p + ': invalid, kept last price');
        }
        var r = Math.round(v);
        if (r < b.lo) { W.push('price ' + j + ' ' + p + ': raised to the floor ' + b.lo + ' c/kg'); r = b.lo; }
        if (r > b.hi) { W.push('price ' + j + ' ' + p + ': lowered to the ceiling ' + b.hi + ' c/kg'); r = b.hi; }
        out.price[j][p] = r;
      });
    });
    return { plan: out, warnings: W };
  }

  // validate(state, pid, plan) -> {ok, errors}: errors = everything repair() would have to change
  // (structure, units, caps, capacity, stock, price bounds). A canonical reordering is not an error.
  function validate(state, pid, plan) {
    var errors = [];
    if (!plan || typeof plan !== 'object') return { ok: false, errors: ['plan: not an object'] };
    ['buy', 'cook', 'ship'].forEach(function (k) { if (plan[k] !== undefined && !Array.isArray(plan[k])) errors.push(k + ': must be an array'); });
    (plan.buy || []).forEach(function (b, i) { if (b && !(isInt(b.q) && b.q >= 0)) errors.push('buy[' + i + '].q must be integer dag >= 0'); });
    (plan.cook || []).forEach(function (c, i) { if (c && !(isInt(c.batches) && c.batches >= 0)) errors.push('cook[' + i + '].batches must be an integer >= 0'); });
    (plan.ship || []).forEach(function (s, i) { if (s && !(isInt(s.q) && s.q >= 0)) errors.push('ship[' + i + '].q must be integer dag >= 0'); });
    var r = repair(state, pid, plan);
    r.warnings.forEach(function (w) { if (errors.indexOf(w) < 0) errors.push(w); });
    return { ok: errors.length === 0, errors: errors };
  }

  return { empty: empty, validate: validate, repair: repair, cookNeeds: cookNeeds };
})();
if (typeof module !== 'undefined') module.exports = RC.sim.plan;
