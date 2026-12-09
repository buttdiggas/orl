/* ROCK CANDY — models/mix.js : the cook desk's product-mix LP (03 §6.3, M0 kitchen).
   Variables (LP units): n_p batches, s_p kg sold (forecast), buy_<r>_<src> kg, use_SYR kg.
     max  Σ_p price_p·s_p − Σ_(r,src) cost·buy − Σ_p opc_p·n_p           (forecast revenue − ingredients − operating cost;
                                                                          opc = energy + packaging + wages, as sim/production charges)
     s.t. SUG     Σ_p a_SUG,p·n_p − Σ_src buy_SUG ≤ stock SUG           dual = what one more kg of sugar earns
          CS      Σ_p a_CS,p·n_p − Σ buy_CS − use_SYR ≤ stock CS       SYR substitutes 1:1 for CS (§10.3)
          SYR     use_SYR − 6·n_BR ≤ stock SYR                          by-product balance
          FC      Σ_p a_FC,p·n_p − buy_FC ≤ stock FC
          stoveH  Σ_p st_p·n_p ≤ 30 ; labourH Σ_p lb_p·n_p ≤ 40 ; tank n_BR ≤ free tanks
          make_p  s_p − yield_p·n_p ≤ 0 ; dem_p s_p ≤ D̂_p: HC this week's forecast − stock on hand,
                                                          BR next week's forecast − stock left after this week (capRule)
     buy bounds: legal SUG ≤ 40 kg, CS grocery ≤ 60 kg, smuggler A ≤ its cap.
   Duals are read on the LP relaxation; the integer plan comes from solveMILP (2 integer columns). */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
if (typeof require !== 'undefined' && !(RC.models && RC.models.common)) require('./common.js');
RC.models.mix = (function () {
  var M = RC.models.common;

  // Adds the kitchen block (batches, purchases, resource rows) to an LP builder. Shared with hindsight.
  function addKitchen(B, c) {
    var k = c.kitchen, node = k.node;
    c.P.forEach(function (p) { B.v('n_' + p, -(c.prod[p].opc || 0), 0, Infinity, true); });   // operating cost per batch
    c.ING.forEach(function (r) {
      c.src[r].forEach(function (s) { B.v('buy_' + r + '_' + s.src, -s.price, 0, s.cap === Infinity ? Infinity : s.cap / 100); });
    });
    B.v('use_SYR', 0);
    c.ING.forEach(function (r) {
      var co = c.P.map(function (p) { return ['n_' + p, c.prod[p].recipe[r] / 100]; });
      c.src[r].forEach(function (s) { co.push(['buy_' + r + '_' + s.src, -1]); });
      if (r === 'CS') co.push(['use_SYR', -1]);
      B.row(r, co, '<=', c.invAt(node, r) / 100);
    });
    B.row('SYR', [['use_SYR', 1]].concat(c.P.map(function (p) { return ['n_' + p, -c.prod[p].syr / 100]; })), '<=', c.invAt(node, 'SYR') / 100);
    B.row('stoveH', c.P.map(function (p) { return ['n_' + p, c.prod[p].stoveH]; }), '<=', k.stoveH);
    B.row('labourH', c.P.map(function (p) { return ['n_' + p, c.prod[p].labourH]; }), '<=', k.labourH);
    B.row('tank', c.P.filter(function (p) { return c.prod[p].tank; }).map(function (p) { return ['n_' + p, 1]; }), '<=', c.tanksFree);
  }

  // stock of finished product the player already holds (dag) — sold before new batches
  function onHand(c, p) {
    var s = c.invAt(c.kitchen.node, p) + c.invAt(c.hub, p);
    c.terr.forEach(function (j) { s += c.invAt(j, p); });
    return s + (c.prod[p].tank ? (c.tankPending[p] || 0) : 0);
  }

  // The demand-cap rule shared with the GAMS data (sim/state.capDem): HC = this week's forecast − stock on hand;
  // BR (tank, sells next week) = next week's forecast − the stock still left after this week's sales.
  function capRule(isTank, now, next, stock) {
    if (RC.sim && RC.sim.state && RC.sim.state.capDem) return RC.sim.state.capDem(isTank, now, next, stock);
    return isTank ? Math.max(0, next - Math.max(0, stock - now)) : Math.max(0, now - stock);
  }
  // forecast demand (dag) and forecast-weighted price (cents/kg) per product at the player's prices:
  // dem = this week's forecast, next = next week's (tank products), stock = finished stock held, cap = the model's D̂_p.
  function demand(c, plan) {
    var out = {};
    c.P.forEach(function (p) {
      var q = 0, qn = 0, rev = 0, tank = !!c.prod[p].tank;
      c.terr.forEach(function (j) {
        var pr = c.priceOf(plan, j, p), d = c.forecast(j, p, pr), dn = tank ? c.forecastNext(j, p, pr) : d;
        q += d; qn += dn; rev += (tank ? dn : d) * pr;
      });
      var base = tank ? qn : q, stock = onHand(c, p);
      out[p] = { dem: q, next: qn, price: base > 0 ? rev / base : c.priceOf(plan, c.terr[0], p), stock: stock,
        cap: capRule(tank, q, qn, stock), tank: tank };
    });
    return out;
  }

  function build(view, plan, opts) {
    opts = opts || {};
    var c = opts._ctx || M.ctx(view, opts), B = M.lp('max'), D = demand(c, plan);
    addKitchen(B, c);
    c.P.forEach(function (p) {
      var capKg = (opts.netOfStock === false ? (D[p].tank ? D[p].next : D[p].dem) : D[p].cap) / 100;
      B.v('s_' + p, Math.round(D[p].price));   // whole cents, = the 2-decimal $ price in the GAMS data
      B.row('make_' + p, [['s_' + p, 1], ['n_' + p, -c.prod[p].yield / 100]], '<=', 0);
      B.row('dem_' + p, [['s_' + p, 1]], '<=', capKg);
    });
    return { problem: B.problem(true), map: B.map(), meta: { ctx: c, demand: D, builder: B } };
  }

  function decode(x, map, c) {
    var v = M.byName(map, x), k = (c && c.kitchen) || { id: 'K1' }, frag = { cook: [], buy: [] };
    M.P.forEach(function (p) {
      var b = Math.max(0, Math.round(v['n_' + p] || 0));
      if (b > 0) frag.cook.push({ k: k.id, p: p, batches: b });
    });
    map.vars.forEach(function (name) {
      var m = /^buy_([A-Z]+)_(\w+)$/.exec(name);
      if (!m) return;
      var q = Math.ceil((v[name] || 0) * 100 - 1e-6);
      if (q > 0) frag.buy.push({ item: m[1], src: m[2], q: q });
    });
    return frag;
  }

  // per ingredient, the cheapest source the LP relaxation did NOT buy up to its cap (the marginal source)
  var SRC_NAME = { legal: 'the ration', smugA: 'Smuggler A', smugB: 'Smuggler B', grocery: 'the grocery' };
  function marginalSources(c, x, map) {
    var v = M.byName(map, x), out = {};
    ['SUG', 'CS'].forEach(function (r) {
      (c.src[r] || []).forEach(function (s) {
        if (out[r]) return;
        var q = v['buy_' + r + '_' + s.src] || 0, cap = s.cap === Infinity ? Infinity : s.cap / 100;
        if (q < cap - 1e-6) out[r] = { src: s.src, price: s.price, name: SRC_NAME[s.src] || s.src };
      });
    });
    return out;
  }
  var SHADOW = ['SUG', 'stoveH', 'labourH', 'tank', 'CS'];
  function solve(view, plan, opts) {
    opts = opts || {};
    var S = M.solver(), built = build(view, plan, opts), c = built.meta.ctx, prob = built.problem;
    var lpP = { sense: prob.sense, c: prob.c, A: prob.A, ops: prob.ops, b: prob.b, lb: prob.lb, ub: prob.ub };
    var lpRes = S.solveLP(lpP);
    if (lpRes.status !== 'optimal') return { status: lpRes.status, fragment: { cook: [], buy: [] }, obj: 0, duals: {}, rowDuals: {}, shadow: {}, explain: null };
    var rowDuals = {}; built.map.rows.forEach(function (r, i) { rowDuals[r] = lpRes.duals[i]; });
    var shadow = {}; SHADOW.forEach(function (r) { shadow[r] = Math.round(rowDuals[r] || 0); });
    var x = lpRes.x, obj = lpRes.obj, status = 'optimal', tree = null, gap = 0;
    if (opts.exact !== false) {
      var mi = S.solveMILP(prob, opts.timeLimitMs ? { nodeLimit: opts.nodeLimit || 400, timeLimitMs: opts.timeLimitMs } : { nodeLimit: opts.nodeLimit || 400 });
      tree = mi.tree || null;
      if (mi.x) { x = mi.x; obj = mi.obj; status = mi.status; gap = lpRes.obj - mi.obj; }
      else status = mi.status;
    }
    var res = { status: status, fragment: decode(x, built.map, c), obj: Math.round(obj), lpObj: Math.round(lpRes.obj), gap: Math.round(gap),
      // duals = Report.shadow shape (cents per unit); rowDuals = every row, raw
      duals: shadow, rowDuals: rowDuals, shadow: shadow, x: M.byName(built.map, x), lp: { x: lpRes.x, problem: lpP, map: built.map }, tree: tree,
      demand: built.meta.demand, marginal: marginalSources(c, lpRes.x, built.map) };
    res.explain = explain(res);
    return res;
  }

  var MEANING = {
    SUG: ['One more kg of sugar in stock would add ', ' to the plan this week.', 'Sugar is not scarce: one more kg adds nothing.'],
    stoveH: ['One more stove hour would add ', '.', 'The stove has spare hours: one more adds nothing.'],
    labourH: ['One more crew hour would add ', ' (after wages: the $25 wage is already in the operating cost).', 'The crew has spare hours: one more adds nothing.'],
    tank: ['One more crystallisation tank would add ', ' (its batch sells NEXT week).', 'A tank stands empty: another one adds nothing.'],
    CS: ['One more kg of corn syrup in stock would add ', '.', 'Corn syrup (or blue-rock syrup) is not scarce.']
  };
  var LABEL = { SUG: 'Sugar (kg)', stoveH: 'Stove hour', labourH: 'Crew hour', tank: 'BR tank', CS: 'Corn syrup (kg)' };
  // An ingredient row whose dual equals the price of a source that still had stock to sell is not a bottleneck:
  // the dual of a balance row with an open purchase column is the marginal purchase price (a saving, not earnings).
  function explain(result) {
    if (!result || !result.lp) return { shadowPrices: [], binding: [], slack: [] };
    var sl = M.rowSlack(result.lp.problem, result.lp.x), binding = [], slack = [], mp = result.marginal || {};
    result.lp.map.rows.forEach(function (r, i) {
      if (Math.abs(sl[i]) < 1e-6) binding.push(r); else slack.push({ row: r, slack: M.r2(sl[i]) });
    });
    var sp = SHADOW.map(function (r) {
      var v = result.shadow[r] || 0, t = MEANING[r], m;
      if (v > 0 && mp[r] && Math.abs(v - mp[r].price) <= 1) {
        m = 'Shadow price ' + M.money(v) + ' = ' + 'the price at ' + mp[r].name + ': buying was still open, so one more kg in stock only saves what it costs to buy. Not a bottleneck.';
        return { name: r, label: LABEL[r], value: v, meaning: m, marginalPurchase: true };
      }
      return { name: r, label: LABEL[r], value: v, meaning: v > 0 ? t[0] + M.money(v) + t[1] : t[2] };
    });
    return { shadowPrices: sp, binding: binding, slack: slack };
  }

  // THE cook data block (GAMS symbols of RC.gams.templates.cookSymbols, kg / h / $) at the player's draft prices.
  // models/mix.build and RC.gams.bridge (Notebook) read the same numbers, so the Professor and a correct GAMS model
  // solve the same instance: dem(p) = the cap rule above, price(p) = forecast-weighted draft price, cap(r) = buy limits.
  function cookData(view, plan, opts) {
    var c = (opts && opts._ctx) || M.ctx(view, opts), D = demand(c, plan), node = c.kitchen.node, R = ['SUG', 'CS', 'FC', 'SYR'];
    var g = { a: {}, yield: {}, byp: {}, stove: {}, labour: {}, tank: {}, opc: {}, price: {}, dem: {}, cost: {}, cap: {}, stock: {},
      capStove: c.kitchen.stoveH, capLabour: c.kitchen.labourH, tanks: c.tanksFree, ration: 0, rationPrice: 0 };
    c.P.forEach(function (p) {
      var pr = c.prod[p];
      R.forEach(function (r) { g.a[r + '.' + p] = (pr.recipe[r] || 0) / 100; });
      g.yield[p] = pr.yield / 100; g.byp[p] = pr.syr / 100; g.stove[p] = pr.stoveH; g.labour[p] = pr.labourH;
      g.tank[p] = pr.tank ? 1 : 0; g.opc[p] = (pr.opc || 0) / 100; g.price[p] = M.r2(D[p].price / 100);
      g.dem[p] = M.r2(D[p].cap / 100);
    });
    // beyond the ration: the last (most expensive, uncapped-ish) source of each item, its cap in kg
    var beyond = function (r) { var l = c.src[r]; return l.length ? l[l.length - 1] : null; };
    c.src.SUG.forEach(function (s) { if (s.src === 'legal') { g.ration = s.cap / 100; g.rationPrice = s.price / 100; } });
    ['SUG', 'CS', 'FC'].forEach(function (r) { var b = beyond(r); g.cost[r] = b ? b.price / 100 : 0; g.cap[r] = b && isFinite(b.cap) ? b.cap / 100 : 10000; });
    g.cost.SYR = 0; g.cap.SYR = 0;
    R.forEach(function (r) { g.stock[r] = c.invAt(node, r) / 100; });
    g.int = { demand: D };
    return g;
  }
  var gamsData = cookData;
  // one-line GAMS data for `$include week` (06_tech §1.5): the bridge's own formatter when loaded, same symbols otherwise.
  function prelude(view, plan, opts) {
    var g = gamsData(view, plan, opts);
    if (RC.gams && RC.gams.bridge && RC.gams.bridge.prelude && RC.gams.templates && RC.gams.templates.cookSymbols) return RC.gams.bridge.prelude('cook', g);
    var n2 = M.r2, P = M.P, R = ['SUG', 'CS', 'FC', 'SYR'], parts = ['Set p /HC,BR/', 'Set r /SUG,CS,FC,SYR/'];
    var par = function (name, dom, keys) { parts.push('Parameter ' + name + '(' + dom + ') /' + keys.map(function (k) { return k + ' ' + n2(g[name][k] || 0); }).join(', ') + '/'); };
    var rp = []; R.forEach(function (r) { P.forEach(function (p) { rp.push(r + '.' + p); }); });
    par('a', 'r,p', rp);
    ['yield', 'byp', 'stove', 'labour', 'tank', 'opc', 'price', 'dem'].forEach(function (n) { par(n, 'p', P); });
    par('cost', 'r', R); par('cap', 'r', R); par('stock', 'r', R);
    ['capStove', 'capLabour', 'tanks', 'ration', 'rationPrice'].forEach(function (n) { parts.push('Scalar ' + n + ' /' + n2(g[n]) + '/'); });
    return parts.join('; ') + ';';
  }

  return { build: build, solve: solve, decode: decode, prelude: prelude, gamsData: gamsData, cookData: cookData, capRule: capRule, explain: explain, addKitchen: addKitchen, demand: demand, onHand: onHand, SHADOW: SHADOW };
})();
if (typeof module !== 'undefined') module.exports = RC.models.mix;
