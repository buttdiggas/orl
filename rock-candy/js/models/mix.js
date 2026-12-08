/* ROCK CANDY — models/mix.js : the cook desk's product-mix LP (03 §6.3, M0 kitchen).
   Variables (LP units): n_p batches, s_p kg sold (forecast), buy_<r>_<src> kg, use_SYR kg.
     max  Σ_p price_p·s_p − Σ_(r,src) cost·buy − Σ_p opc_p·n_p           (forecast revenue − ingredients − operating cost;
                                                                          opc = energy + packaging + wages, as sim/production charges)
     s.t. SUG     Σ_p a_SUG,p·n_p − Σ_src buy_SUG ≤ stock SUG           dual = what one more kg of sugar earns
          CS      Σ_p a_CS,p·n_p − Σ buy_CS − use_SYR ≤ stock CS       SYR substitutes 1:1 for CS (§10.3)
          SYR     use_SYR − 6·n_BR ≤ stock SYR                          by-product balance
          FC      Σ_p a_FC,p·n_p − buy_FC ≤ stock FC
          stoveH  Σ_p st_p·n_p ≤ 30 ; labourH Σ_p lb_p·n_p ≤ 40 ; tank n_BR ≤ free tanks
          make_p  s_p − yield_p·n_p ≤ 0 ; dem_p s_p ≤ forecast at the player's prices (net of stock on hand)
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

  // forecast demand (dag) and forecast-weighted price (cents/kg) per product at the player's prices
  function demand(c, plan) {
    var out = {};
    c.P.forEach(function (p) {
      var q = 0, rev = 0;
      c.terr.forEach(function (j) { var pr = c.priceOf(plan, j, p), d = c.forecast(j, p, pr); q += d; rev += d * pr; });
      out[p] = { dem: q, price: q > 0 ? rev / q : c.priceOf(plan, c.terr[0], p), stock: onHand(c, p) };
    });
    return out;
  }

  function build(view, plan, opts) {
    opts = opts || {};
    var c = opts._ctx || M.ctx(view, opts), B = M.lp('max'), D = demand(c, plan);
    addKitchen(B, c);
    c.P.forEach(function (p) {
      var capKg = Math.max(0, D[p].dem - (opts.netOfStock === false ? 0 : D[p].stock)) / 100;
      B.v('s_' + p, D[p].price);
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
      demand: built.meta.demand };
    res.explain = explain(res);
    return res;
  }

  var MEANING = {
    SUG: ['One more kg of sugar would earn ', ' this week. Pay a smuggler less than this and you gain.', 'Sugar is not scarce: one more kg earns nothing.'],
    stoveH: ['One more stove hour would earn ', '.', 'The stove has spare hours: one more earns nothing.'],
    labourH: ['One more crew hour would earn ', ' (before wages).', 'The crew has spare hours: one more earns nothing.'],
    tank: ['One more crystallisation tank would earn ', ' this week.', 'A tank stands empty: another one earns nothing.'],
    CS: ['One more kg of corn syrup would earn ', '.', 'Corn syrup (or blue-rock syrup) is not scarce.']
  };
  var LABEL = { SUG: 'Sugar (kg)', stoveH: 'Stove hour', labourH: 'Crew hour', tank: 'BR tank', CS: 'Corn syrup (kg)' };
  function explain(result) {
    if (!result || !result.lp) return { shadowPrices: [], binding: [], slack: [] };
    var sl = M.rowSlack(result.lp.problem, result.lp.x), binding = [], slack = [];
    result.lp.map.rows.forEach(function (r, i) {
      if (Math.abs(sl[i]) < 1e-6) binding.push(r); else slack.push({ row: r, slack: M.r2(sl[i]) });
    });
    var sp = SHADOW.map(function (r) {
      var v = result.shadow[r] || 0, t = MEANING[r];
      return { name: r, label: LABEL[r], value: v, meaning: v > 0 ? t[0] + M.money(v) + t[1] : t[2] };
    });
    return { shadowPrices: sp, binding: binding, slack: slack };
  }

  // GAMS data block in the cook-desk symbols of RC.gams.templates.cookSymbols (kg, h, $), at the player's prices.
  function gamsData(view, plan, opts) {
    var c = M.ctx(view, opts), D = demand(c, plan), node = c.kitchen.node, R = ['SUG', 'CS', 'FC', 'SYR'];
    var g = { a: {}, yield: {}, byp: {}, stove: {}, labour: {}, tank: {}, opc: {}, price: {}, dem: {}, cost: {}, stock: {},
      capStove: c.kitchen.stoveH, capLabour: c.kitchen.labourH, tanks: c.tanksFree, ration: 0, rationPrice: 0 };
    c.P.forEach(function (p) {
      var pr = c.prod[p];
      R.forEach(function (r) { g.a[r + '.' + p] = (pr.recipe[r] || 0) / 100; });
      g.yield[p] = pr.yield / 100; g.byp[p] = pr.syr / 100; g.stove[p] = pr.stoveH; g.labour[p] = pr.labourH;
      g.tank[p] = pr.tank ? 1 : 0; g.opc[p] = (pr.opc || 0) / 100; g.price[p] = M.r2(D[p].price / 100);
      g.dem[p] = Math.max(0, D[p].dem - D[p].stock) / 100;
    });
    var beyond = function (r) { var l = c.src[r], best = l.length ? l[l.length - 1].price : 0; return best / 100; };
    c.src.SUG.forEach(function (s) { if (s.src === 'legal') { g.ration = s.cap / 100; g.rationPrice = s.price / 100; } });
    g.cost = { SUG: beyond('SUG'), CS: beyond('CS'), FC: beyond('FC'), SYR: 0 };
    R.forEach(function (r) { g.stock[r] = c.invAt(node, r) / 100; });
    return g;
  }
  // one-line GAMS data for `$include week` (06_tech §1.5): the bridge's own formatter when loaded, same symbols otherwise.
  function prelude(view, plan, opts) {
    var g = gamsData(view, plan, opts);
    if (RC.gams && RC.gams.bridge && RC.gams.bridge.prelude && RC.gams.templates && RC.gams.templates.cookSymbols) return RC.gams.bridge.prelude('cook', g);
    var n2 = M.r2, P = M.P, R = ['SUG', 'CS', 'FC', 'SYR'], parts = ['Set p /HC,BR/', 'Set r /SUG,CS,FC,SYR/'];
    var par = function (name, dom, keys) { parts.push('Parameter ' + name + '(' + dom + ') /' + keys.map(function (k) { return k + ' ' + n2(g[name][k] || 0); }).join(', ') + '/'); };
    var rp = []; R.forEach(function (r) { P.forEach(function (p) { rp.push(r + '.' + p); }); });
    par('a', 'r,p', rp);
    ['yield', 'byp', 'stove', 'labour', 'tank', 'opc', 'price', 'dem'].forEach(function (n) { par(n, 'p', P); });
    par('cost', 'r', R); par('stock', 'r', R);
    ['capStove', 'capLabour', 'tanks', 'ration', 'rationPrice'].forEach(function (n) { parts.push('Scalar ' + n + ' /' + n2(g[n]) + '/'); });
    return parts.join('; ') + ';';
  }

  return { build: build, solve: solve, decode: decode, prelude: prelude, gamsData: gamsData, explain: explain, addKitchen: addKitchen, demand: demand, onHand: onHand, SHADOW: SHADOW };
})();
if (typeof module !== 'undefined') module.exports = RC.models.mix;
