/* ROCK CANDY — sim/state.js: create / hash / check / view of the game State (CONTRACTS_M0 §3). Pure. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.sim = RC.sim || {};
RC.sim.state = (function () {
  'use strict';

  function dep() {
    if (typeof require !== 'undefined') {
      if (!RC.core.util) require('../core/util.js');
      if (!RC.core.canon) require('../core/canon.js');
      if (!RC.core.hash) require('../core/hash.js');
      if (!RC.core.num) require('../core/num.js');
      if (!RC.sim.rules) require('./rules.js');
      if (!RC.content.catalogue) require('../content/catalogue.js');
      if (!RC.content.county) require('../content/county.js');
      if (!RC.sim.demand) { try { require('./demand.js'); } catch (e) { /* fallback: D0 only */ } }
    }
    return RC;
  }

  var DEFAULT_SEATS = [
    { pid: 'p0', name: 'You', ai: false, origin: 'chemist' },
    { pid: 'p1', name: 'Tuco', ai: true, origin: 'trucker' }
  ];

  function emptyInv(R) {
    var o = {};
    R.items.forEach(function (k) { o[k] = 0; });
    return o;
  }

  function newPlayer(R, seat) {
    var inv = {}, rep = {}, brand = {}, quality = {};
    R.invNodes.forEach(function (n) { inv[n] = emptyInv(R); });
    R.territories.forEach(function (j) { rep[j] = R.start.rep; brand[j] = R.start.brand; });
    R.products.forEach(function (p) { quality[p] = R.kitchens.FREEZER.q; });
    return {
      name: String(seat.name || seat.pid),
      ai: !!seat.ai,
      origin: seat.origin || 'chemist',
      cash: R.start.cash,
      heat: R.start.heat,
      quality: quality,
      kitchens: R.start.kitchens.map(function (k) { return { id: k.id, kind: k.kind, node: k.node, since: 1 }; }),
      fleet: R.start.fleet.map(function (v) { return { id: v.id, kind: v.kind, node: v.node }; }),
      inv: inv,
      tanks: [],
      rep: rep,           // reliability R_ij in per mille (03 §4.6), starts at 900
      brand: brand,       // brand b_ij in per mille (03 §4.6), starts at 0
      unlocks: { solveMix: false, solveShip: false },
      mastery: {}
    };
  }

  // create({seed, seats:[{pid,name,ai,origin}]}) -> State (week 1, nothing cooked yet)
  function create(setup) {
    dep();
    setup = setup || {};
    var R = RC.sim.rules.get(setup.rules || 1);
    var seats = (setup.seats && setup.seats.length) ? setup.seats : DEFAULT_SEATS;
    var players = {};
    seats.forEach(function (s) { players[s.pid] = newPlayer(R, s); });
    var pids = seats.map(function (s) { return s.pid; }).sort();
    var market = {};
    R.territories.forEach(function (j) {
      var ref = {}, last = {};
      R.products.forEach(function (p) { ref[p] = R.P0[p]; });
      pids.forEach(function (pid) {
        last[pid] = {};
        R.products.forEach(function (p) { last[pid][p] = R.P0[p]; });
      });
      market[j] = { refPrice: ref, lastPrices: last };
    });
    return {
      v: 1, rules: R.v, seed: (setup.seed >>> 0), week: 1, scenario: 'm0',
      players: players, market: market, history: []
    };
  }

  function hash(s) {
    dep();
    return RC.core.hash.fnv1a(RC.core.canon.stringify(s));
  }

  function isInt(x) { return typeof x === 'number' && isFinite(x) && Math.floor(x) === x; }

  // check(s) -> string[] of invariant violations ([] = healthy)
  function check(s) {
    dep();
    var out = [];
    if (!s || typeof s !== 'object') return ['state: not an object'];
    // 1. no NaN / Infinity anywhere
    (function walk(x, path) {
      if (typeof x === 'number') { if (!isFinite(x)) out.push('non-finite number at ' + path); return; }
      if (x && typeof x === 'object') {
        var ks = Object.keys(x).sort();
        for (var i = 0; i < ks.length; i++) walk(x[ks[i]], path + '.' + ks[i]);
      }
    })(s, '$');
    if (!isInt(s.week) || s.week < 1) out.push('week must be an integer >= 1');
    if (!isInt(s.seed) || s.seed < 0) out.push('seed must be a uint32');
    var R;
    try { R = RC.sim.rules.get(s.rules || 1); } catch (e) { out.push('unknown rules version ' + s.rules); return out; }
    var pids = Object.keys(s.players || {}).sort();
    if (!pids.length) out.push('no players');
    pids.forEach(function (pid) {
      var P = s.players[pid], pre = 'players.' + pid;
      if (!isInt(P.cash)) out.push(pre + '.cash not integer cents');
      if (!isInt(P.heat) || P.heat < 0 || P.heat > R.heat.max) out.push(pre + '.heat out of [0,' + R.heat.max + ']: ' + P.heat);
      R.products.forEach(function (p) {
        var q = P.quality && P.quality[p];
        if (!isInt(q) || q < 0 || q > 1000) out.push(pre + '.quality.' + p + ' out of [0,1000]: ' + q);
      });
      Object.keys(P.inv || {}).sort().forEach(function (n) {
        Object.keys(P.inv[n]).sort().forEach(function (k) {
          var v = P.inv[n][k];
          if (!isInt(v)) out.push(pre + '.inv.' + n + '.' + k + ' not integer dag: ' + v);
          else if (v < 0) out.push(pre + '.inv.' + n + '.' + k + ' negative stock: ' + v);
        });
      });
      (P.tanks || []).forEach(function (t, i) {
        if (!isInt(t.qty) || t.qty < 0) out.push(pre + '.tanks[' + i + '].qty invalid: ' + t.qty);
        if (!isInt(t.ready)) out.push(pre + '.tanks[' + i + '].ready not integer');
      });
      (P.kitchens || []).forEach(function (k) {
        var K = R.kitchens[k.kind];
        if (!K) { out.push(pre + ': unknown kitchen kind ' + k.kind); return; }
        var busy = (P.tanks || []).filter(function (t) { return t.k === k.id && t.ready > s.week; }).length;
        if (busy > K.tanks) out.push(pre + ': kitchen ' + k.id + ' uses ' + busy + ' tanks > ' + K.tanks);
      });
      Object.keys(P.rep || {}).sort().forEach(function (j) {
        var r = P.rep[j];
        if (!isInt(r) || r < 0 || r > 1000) out.push(pre + '.rep.' + j + ' out of [0,1000]: ' + r);
      });
    });
    return out;
  }

  // view(s, pid) -> PlayerView: own books exact; rivals only through last week's public report.
  function view(s, pid) {
    dep();
    var U = RC.core.util;
    var me = s.players[pid];
    var market = {}, rivals = {};
    Object.keys(s.market || {}).sort().forEach(function (j) { market[j] = U.clone(s.market[j]); });
    var last = s.history && s.history.length ? s.history[s.history.length - 1] : null;
    Object.keys(s.players).sort().forEach(function (q) {
      if (q === pid) return;
      var P = s.players[q], pub = { prices: {}, sold: {} };
      Object.keys(s.market || {}).sort().forEach(function (j) {
        pub.prices[j] = U.clone((s.market[j].lastPrices || {})[q] || null);
      });
      var rep = last && last.reports && last.reports[q];
      if (rep && rep.sold) {   // public part of the report: per (node, product) price and share; quantities are public market data
        Object.keys(rep.sold).sort().forEach(function (j) {
          pub.sold[j] = {};
          Object.keys(rep.sold[j]).sort().forEach(function (p) {
            var c = rep.sold[j][p];
            pub.sold[j][p] = { q: c.q, price: c.price, share: c.share };
          });
        });
      }
      rivals[q] = { pid: q, name: P.name, ai: P.ai, origin: P.origin, week: last ? last.week : 0, public: pub };
    });
    var mine = (s.history || []).map(function (h) {
      return { week: h.week, report: h.reports ? U.clone(h.reports[pid] || null) : null, events: U.clone(h.events || []) };
    });
    return {
      v: s.v, rules: s.rules, week: s.week, scenario: s.scenario, pid: pid,
      me: U.clone(me), rivals: rivals, market: market, history: mine,
      cookData: cookData(s, pid), ladder: ladders(s, pid, false), ladderNext: ladders(s, pid, true)
    };
  }

  // Forecast own sales in territory j for product p at `price` (dag), week `wk` (default s.week): the market's own
  // clearing rule (sim/market.detail: logit shares incl. the street dealer, market size on the share-weighted price,
  // NPC cap and spill-over) with the rivals at their LAST public prices (q 0.70, R 0.9, b 0), the player's own
  // quality / reliability / brand, and unlimited stock for everyone (a planning estimate, not a promise).
  // Without sim/market: the same logit share × potential, no elasticity term (old estimate).
  var BIG = 100000000;
  function forecastAt(s, pid, j, p, price, R, wk) {
    var week = (typeof wk === 'number') ? wk : s.week, me = s.players[pid], P0 = R.P0[p];
    var last = (s.market && s.market[j] && s.market[j].lastPrices) || {};
    price = Math.round(price || (last[pid] || {})[p] || P0);
    if (RC.sim.market && RC.sim.market.detail && RC.sim.demand && RC.sim.demand.potentialRaw) {
      var offers = [{ pid: pid, q: BIG, price: price, quality: me.quality[p], rep: me.rep[j], brand: me.brand[j] || 0 }];
      Object.keys(s.players).sort().forEach(function (q) {
        if (q !== pid) offers.push({ pid: q, q: BIG, price: (last[q] || {})[p] || P0, quality: R.kitchens.FREEZER.q, rep: 900, brand: 0 });
      });
      var d = RC.sim.market.detail(s, j, p, offers, week), own = 0;
      d.rows.forEach(function (r) { if (r.pid === pid) own = r.sold; });
      return own;
    }
    var pot;
    if (RC.sim.demand && RC.sim.demand.potential) pot = RC.sim.demand.potential(s, j, p, week);
    else pot = RC.content.county.node(j).base[p] * 100;
    var N = RC.core.num, prod = RC.content.catalogue.product(p), M = R.market;
    function U(pr, q, rep, brand) {
      return -prod.beta * N.dlog(pr / P0) + prod.gamma * (q - M.qRef) / 1000 + M.rho * (rep - 900) / 1000 + brand;
    }
    var ownU = N.dexp(U(price, me.quality[p], me.rep[j], (me.brand[j] || 0) / 1000));
    var tot = ownU + N.dexp(U(M.npc.priceFrac * P0, M.npc.q, M.npc.rep, M.npc.brand));
    Object.keys(s.players).sort().forEach(function (q) {
      if (q !== pid) tot += N.dexp(U((last[q] || {})[p] || P0, R.kitchens.FREEZER.q, 900, 0));
    });
    return Math.round(pot * ownU / tot);
  }
  function forecastDem(s, pid, j, p, R) { return forecastAt(s, pid, j, p, null, R); }

  // Sales ladder (03 §4.7): own forecast sales at a grid of prices over the whole allowed range (0.3–3 × P0),
  // {j:{p:[{price, q}]}} for this week (`next` = false) or next week (BR cooked now sells next week).
  var LADDER = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 0.95, 1.0, 1.05, 1.1, 1.15, 1.2, 1.3, 1.4, 1.5, 1.75, 2.0, 2.5, 3.0];
  function ladders(s, pid, next) {
    dep();
    var R = RC.sim.rules.get(s.rules || 1), out = {}, wk = s.week + (next ? 1 : 0);
    if (!s.players[pid]) return out;
    R.territories.forEach(function (j) {
      out[j] = {};
      R.products.forEach(function (p) {
        var P0 = R.P0[p];
        out[j][p] = LADDER.map(function (f) { var pr = Math.round(f * P0); return { price: pr, q: forecastAt(s, pid, j, p, pr, R, wk) }; });
      });
    });
    return out;
  }

  // The ONE demand-cap rule of the cook model (models/mix and the GAMS data both use it), dag:
  //   products sold the week they are cooked (HC): cap = this week's forecast − finished stock on hand;
  //   tank products (BR, sellable next week):    cap = next week's forecast − the part of today's stock that
  //                                               will still be left after this week's sales.
  function capDem(isTank, demNow, demNext, stock) {
    if (isTank) return Math.max(0, demNext - Math.max(0, stock - demNow));
    return Math.max(0, demNow - stock);
  }

  // cookData(s, pid): the cook-desk data block read by RC.gams.bridge (verbatim) and models/mix.
  // Top-level fields use the GAMS symbol names of RC.gams.templates.cookSymbols in GAMS units:
  //   a['r.p'] kg/batch, yield/byp/dem/stock/ration kg, stove/labour/capStove/capLabour hours,
  //   tank/tanks count, opc $/batch (energy + wages + packaging), price/cost/rationPrice $/kg, cap(r) kg buy limit.
  //   dem(p) is the cook model's demand cap (capDem): HC net of stock on hand, BR = next week's forecast net of the
  //   stock that will still be left after this week. models/mix.cookData builds the same block at the draft prices.
  // cookData.int repeats everything in CONTRACTS units (dag, cents, cents/kg) for integer code,
  // plus caps the GAMS block cannot express (CS grocery cap, smugA cap).
  function cookData(s, pid) {
    var R = RC.sim.rules.get(s.rules || 1), cat = RC.content.catalogue, me = s.players[pid];
    if (!me) return null;
    var kit = me.kitchens[0], K = R.kitchens[kit.kind];
    var inv = me.inv[kit.node] || {};
    var busy = (me.tanks || []).filter(function (t) { return t.ready > s.week; }).length;
    var RAW = ['SUG', 'CS', 'FC', 'SYR'];
    var I = { a: {}, yield: {}, byp: {}, stoveH: {}, labourH: {}, tank: {}, opc: {}, price: {}, dem: {}, demBy: {}, demGross: {}, demNext: {}, held: {},
              cost: {}, stock: {}, capStove: K.stoveH, capLabour: K.labourH, tanks: Math.max(0, K.tanks - busy),
              rationDag: R.buy.SUG.legal.capDag, rationPrice: R.buy.SUG.legal.price,
              capDag: { SUG: R.buy.SUG.smugA.capDag, CS: R.buy.CS.grocery.capDag, FC: R.buy.FC.grocery.capDag },
              kitchen: kit.id, node: kit.node, week: s.week };
    R.products.forEach(function (p) {
      var pr = cat.product(p);
      RAW.forEach(function (r) { I.a[r + '.' + p] = pr.recipe[r] || 0; });
      I.yield[p] = pr.yield;
      I.byp[p] = pr.byproduct ? pr.byproduct.qty : 0;
      I.stoveH[p] = pr.stoveH; I.labourH[p] = pr.labourH;
      I.tank[p] = pr.tankDays > 0 ? 1 : 0;
      I.opc[p] = batchCost(R, pr);
      var sumP = 0, sumD = 0, sumN = 0; I.demBy[p] = {};
      R.territories.forEach(function (j) {
        var d = forecastDem(s, pid, j, p, R), pr_ = (s.market[j].lastPrices[pid] || {})[p] || R.P0[p];
        I.demBy[p][j] = d; sumD += d; sumP += pr_ * Math.max(1, d);
        if (I.tank[p]) sumN += forecastAt(s, pid, j, p, null, R, s.week + 1);
      });
      var wsum = 0; R.territories.forEach(function (j) { wsum += Math.max(1, I.demBy[p][j]); });
      // finished stock already held (kitchen, hub, corners, tanks not yet released): sold before new batches
      var held = 0; Object.keys(me.inv || {}).sort().forEach(function (n) { held += (me.inv[n] || {})[p] || 0; });
      (me.tanks || []).forEach(function (t) { if (t.p === p && t.ready > s.week) held += t.qty || 0; });
      I.demGross[p] = sumD; I.demNext[p] = I.tank[p] ? sumN : sumD; I.held[p] = held;
      I.dem[p] = capDem(!!I.tank[p], sumD, I.demNext[p], held);   // the cap the cook model uses (see capDem)
      I.price[p] = Math.round(sumP / wsum);   // demand-weighted mean of own last prices, cents/kg
    });
    I.cost = { SUG: R.buy.SUG.smugA.price, CS: R.buy.CS.grocery.price, FC: R.buy.FC.grocery.price, SYR: 0 };
    RAW.forEach(function (r) { I.stock[r] = inv[r] || 0; });
    var g = { a: {}, yield: {}, byp: {}, stove: {}, labour: {}, tank: {}, opc: {}, price: {}, dem: {}, cost: {}, cap: {}, stock: {},
              capStove: I.capStove, capLabour: I.capLabour, tanks: I.tanks, ration: I.rationDag / 100, rationPrice: I.rationPrice / 100,
              int: I };
    Object.keys(I.a).sort().forEach(function (k) { g.a[k] = I.a[k] / 100; });
    R.products.forEach(function (p) {
      g.yield[p] = I.yield[p] / 100; g.byp[p] = I.byp[p] / 100; g.stove[p] = I.stoveH[p]; g.labour[p] = I.labourH[p];
      g.tank[p] = I.tank[p]; g.opc[p] = I.opc[p] / 100; g.price[p] = I.price[p] / 100; g.dem[p] = I.dem[p] / 100;
    });
    RAW.forEach(function (r) { g.cost[r] = I.cost[r] / 100; g.stock[r] = I.stock[r] / 100; });
    g.cap = gamsCaps(I.capDag);
    return g;
  }

  // purchase caps beyond the ration, kg (GAMS cap(r)): Smuggler A, grocery corn syrup; flavour kit unlimited (10 t stands
  // in for "no cap"); SYR cannot be bought.
  function gamsCaps(capDag) {
    function kg(v) { return (typeof v === 'number' && isFinite(v)) ? v / 100 : 10000; }
    return { SUG: kg(capDag.SUG), CS: kg(capDag.CS), FC: kg(capDag.FC), SYR: 0 };
  }

  // cents per batch for energy + packaging + wages (ingredients are paid when bought)
  function batchCost(R, pr) {
    return Math.round(R.energyPerStoveH * pr.stoveH) + Math.round((R.packPerKg[pr.id] || 0) * pr.yield / 100) +
           Math.round(R.wagePerLabourH * pr.labourH);
  }

  return { create: create, hash: hash, check: check, view: view, cookData: cookData, batchCost: batchCost,
           ladders: ladders, forecastAt: forecastAt, capDem: capDem, gamsCaps: gamsCaps };
})();
if (typeof module !== 'undefined') module.exports = RC.sim.state;
