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
      cookData: cookData(s, pid)
    };
  }

  // Forecast own demand in territory j for product p at the player's own last price (dag):
  // potential D0·S·E (sim/demand) × own MNL share against the rivals' LAST public prices (q 0.70, R 0.9, b 0)
  // and the NPC street dealer (03 §4.2–4.3). No elasticity term, no stock limits: a planning estimate only.
  function forecastDem(s, pid, j, p, R) {
    var pot;
    if (RC.sim.demand && RC.sim.demand.potential) pot = RC.sim.demand.potential(s, j, p, s.week);
    else pot = RC.content.county.node(j).base[p] * 100;
    var N = RC.core.num, P0 = R.P0[p], prod = RC.content.catalogue.product(p), M = R.market;
    var last = s.market[j].lastPrices || {};
    function U(price, q, rep, brand) {
      return -prod.beta * N.dlog(price / P0) + prod.gamma * (q - M.qRef) / 1000 + M.rho * (rep - 900) / 1000 + brand;
    }
    var me = s.players[pid];
    var own = N.dexp(U((last[pid] || {})[p] || P0, me.quality[p], me.rep[j], (me.brand[j] || 0) / 1000));
    var tot = own + N.dexp(U(M.npc.priceFrac * P0, M.npc.q, M.npc.rep, M.npc.brand));
    Object.keys(s.players).sort().forEach(function (q) {
      if (q !== pid) tot += N.dexp(U((last[q] || {})[p] || P0, R.kitchens.FREEZER.q, 900, 0));
    });
    return Math.round(pot * own / tot);
  }

  // cookData(s, pid): the cook-desk data block read by RC.gams.bridge (verbatim) and models/mix.
  // Top-level fields use the GAMS symbol names of RC.gams.templates.cookSymbols in GAMS units:
  //   a['r.p'] kg/batch, yield/byp/dem/stock/ration kg, stove/labour/capStove/capLabour hours,
  //   tank/tanks count, opc $/batch (energy + wages + packaging), price/cost/rationPrice $/kg.
  // cookData.int repeats everything in CONTRACTS units (dag, cents, cents/kg) for integer code,
  // plus caps the GAMS block cannot express (CS grocery cap, smugA cap).
  function cookData(s, pid) {
    var R = RC.sim.rules.get(s.rules || 1), cat = RC.content.catalogue, me = s.players[pid];
    if (!me) return null;
    var kit = me.kitchens[0], K = R.kitchens[kit.kind];
    var inv = me.inv[kit.node] || {};
    var busy = (me.tanks || []).filter(function (t) { return t.ready > s.week; }).length;
    var RAW = ['SUG', 'CS', 'FC', 'SYR'];
    var I = { a: {}, yield: {}, byp: {}, stoveH: {}, labourH: {}, tank: {}, opc: {}, price: {}, dem: {}, demBy: {},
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
      var sumP = 0, sumD = 0; I.demBy[p] = {};
      R.territories.forEach(function (j) {
        var d = forecastDem(s, pid, j, p, R), pr_ = (s.market[j].lastPrices[pid] || {})[p] || R.P0[p];
        I.demBy[p][j] = d; sumD += d; sumP += pr_ * Math.max(1, d);
      });
      var wsum = 0; R.territories.forEach(function (j) { wsum += Math.max(1, I.demBy[p][j]); });
      I.dem[p] = sumD;
      I.price[p] = Math.round(sumP / wsum);   // demand-weighted mean of own last prices, cents/kg
    });
    I.cost = { SUG: R.buy.SUG.smugA.price, CS: R.buy.CS.grocery.price, FC: R.buy.FC.grocery.price, SYR: 0 };
    RAW.forEach(function (r) { I.stock[r] = inv[r] || 0; });
    var g = { a: {}, yield: {}, byp: {}, stove: {}, labour: {}, tank: {}, opc: {}, price: {}, dem: {}, cost: {}, stock: {},
              capStove: I.capStove, capLabour: I.capLabour, tanks: I.tanks, ration: I.rationDag / 100, rationPrice: I.rationPrice / 100,
              int: I };
    Object.keys(I.a).sort().forEach(function (k) { g.a[k] = I.a[k] / 100; });
    R.products.forEach(function (p) {
      g.yield[p] = I.yield[p] / 100; g.byp[p] = I.byp[p] / 100; g.stove[p] = I.stoveH[p]; g.labour[p] = I.labourH[p];
      g.tank[p] = I.tank[p]; g.opc[p] = I.opc[p] / 100; g.price[p] = I.price[p] / 100; g.dem[p] = I.dem[p] / 100;
    });
    RAW.forEach(function (r) { g.cost[r] = I.cost[r] / 100; g.stock[r] = I.stock[r] / 100; });
    return g;
  }

  // cents per batch for energy + packaging + wages (ingredients are paid when bought)
  function batchCost(R, pr) {
    return Math.round(R.energyPerStoveH * pr.stoveH) + Math.round((R.packPerKg[pr.id] || 0) * pr.yield / 100) +
           Math.round(R.wagePerLabourH * pr.labourH);
  }

  return { create: create, hash: hash, check: check, view: view, cookData: cookData, batchCost: batchCost };
})();
if (typeof module !== 'undefined') module.exports = RC.sim.state;
