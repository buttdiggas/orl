/* ROCK CANDY — models/transport.js : Hitchcock transport for the ship desk (03 §6.4).
   Per product p: sources = kitchen (stock + this week's cooked HC; BR only from ready stock) and the hub N11
   when it holds stock; sinks = territories with demand = planned sales (forecast at the player's price
   minus corner stock already there), in whole kg. Cost c_ij = the sim's freight per kg (sim/logistics.costPerKg =
   round(10 ¢ × road km), integer cents/kg), so the tableau optimum is exactly what the books charge for that plan.
   Unbalanced instances get a dummy column 'carry' (stock kept, cost 0) or a dummy row 'short' (demand not met, cost
   P_j − min P: the price lost there relative to the cheapest town, 0 when prices are equal) — the balanced form of the MODI lesson. tableau = {supply, demand, cost, rows, cols} feeds the hand workbench. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
if (typeof require !== 'undefined' && !(RC.models && RC.models.common)) require('./common.js');
RC.models.transport = (function () {
  var M = RC.models.common;

  function cookedDag(c, plan, p) {
    if (c.prod[p].tank) return 0; // BR cooked this week sits in a tank until w+1
    var n = 0; ((plan && plan.cook) || []).forEach(function (ck) { if (ck && ck.p === p) n += ck.batches || 0; });
    return n * c.prod[p].yield;
  }

  // one product's instance in whole kg
  function instance(c, plan, p, opts) {
    var rows = [], supply = [];
    var kq = c.invAt(c.kitchen.node, p) + (opts.includeCooked === false ? 0 : cookedDag(c, plan, p));
    rows.push(c.kitchen.node); supply.push(Math.floor(kq / 100));
    var hq = c.invAt(c.hub, p);
    if (hq > 0 || opts.includeEmpty) { rows.push(c.hub); supply.push(Math.floor(hq / 100)); }
    var cols = c.terr.slice(), demand = cols.map(function (j) {
      var d = opts.demand && opts.demand[j] && typeof opts.demand[j][p] === 'number' ? opts.demand[j][p] : c.forecast(j, p, c.priceOf(plan, j, p));
      return Math.max(0, Math.floor((d - c.invAt(j, p)) / 100));
    });
    var cost = rows.map(function (i) { return cols.map(function (j) { return c.cpk(i, j); }); });
    // unserved demand is not free: a kg short in town j loses its price there. Only differences between towns change the
    // plan (the total shortfall is fixed), so the dummy row costs P_j − min_k P_k (0 when your prices are equal).
    var pr = cols.map(function (j) { return c.priceOf(plan, j, p); }), pmin = Math.min.apply(null, pr.length ? pr : [0]);
    var shortCost = pr.map(function (x) { return Math.round(x - pmin); });
    return { p: p, rows: rows, cols: cols, supply: supply, demand: demand, cost: cost, shortCost: shortCost };
  }

  function build(view, plan, opts) {
    opts = opts || {};
    var c = opts._ctx || M.ctx(view, opts), B = M.lp('min'), inst = {};
    c.P.forEach(function (p) {
      var I = inst[p] = instance(c, plan, p, opts);
      I.rows.forEach(function (i, a) { I.cols.forEach(function (j, b) { B.v('x_' + p + '_' + i + '_' + j, I.cost[a][b]); }); });
      I.rows.forEach(function (i, a) { B.row('sup_' + p + '_' + i, I.cols.map(function (j) { return ['x_' + p + '_' + i + '_' + j, 1]; }), '<=', I.supply[a]); });
      // ship min(supply, demand) in total: demand rows as ≤, plus one "ship everything you can" row
      I.cols.forEach(function (j, b) { B.row('dem_' + p + '_' + j, I.rows.map(function (i) { return ['x_' + p + '_' + i + '_' + j, 1]; }), '<=', I.demand[b]); });
      var all = []; I.rows.forEach(function (i) { I.cols.forEach(function (j) { all.push(['x_' + p + '_' + i + '_' + j, 1]); }); });
      var S = I.supply.reduce(function (s, v) { return s + v; }, 0), D = I.demand.reduce(function (s, v) { return s + v; }, 0);
      B.row('flow_' + p, all, '>=', Math.min(S, D));
    });
    return { problem: B.problem(false), map: B.map(), meta: { ctx: c, inst: inst } };
  }

  function decode(x, map) {
    var v = M.byName(map, x), ship = [];
    map.vars.forEach(function (name) {
      var m = /^x_([A-Z]+)_(N\d+)_(N\d+)$/.exec(name), q = m ? Math.round((v[name] || 0) * 100) : 0;
      if (m && q > 0) ship.push({ from: m[2], to: m[3], p: m[1], q: q });
    });
    return { ship: ship };
  }

  function solve(view, plan, opts) {
    opts = opts || {};
    var built = build(view, plan, opts), c = built.meta.ctx, tabs = {}, ship = [], obj = 0, duals = {}, status = 'optimal';
    c.P.forEach(function (p) {
      var I = built.meta.inst[p], h = M.hitchcock(I.supply, I.demand, I.cost, { rows: I.rows, cols: I.cols, shortCost: I.shortCost });
      tabs[p] = h.tableau;
      if (h.status !== 'optimal') { status = h.status; return; }
      obj += h.obj; duals[p] = { u: h.u, v: h.v };
      I.rows.forEach(function (i, a) { I.cols.forEach(function (j, b) {
        var q = Math.round(h.x[a][b] * 100); if (q > 0) ship.push({ from: i, to: j, p: p, q: q }); }); });
      tabs[p].x = h.x;
    });
    var first = opts.p || (c.P.filter(function (p) { return built.meta.inst[p].supply.some(function (s) { return s > 0; }); })[0] || c.P[0]);
    return { status: status, fragment: { ship: ship }, obj: Math.round(obj), duals: duals, tableau: tabs[first], tableaux: tabs, product: first };
  }

  function explain(result) {
    var out = { shadowPrices: [], binding: [], slack: [] };
    if (!result || !result.tableaux) return out;
    M.P.forEach(function (p) {
      var t = result.tableaux[p], d = result.duals[p];
      if (!t || !d) return;
      t.rows.forEach(function (r, i) { out.shadowPrices.push({ name: p + ':u_' + r, value: M.r2(d.u[i]), meaning: 'MODI potential u of source ' + r + ' (v of the first column = 0; f = u + v − c ≤ 0 on every cell at the optimum).' }); });
      t.cols.forEach(function (col, j) { out.shadowPrices.push({ name: p + ':v_' + col, value: M.r2(d.v[j]), meaning: 'MODI potential of ' + col + ': delivered cost per kg at the margin.' }); });
    });
    return out;
  }

  function prelude(view, plan, opts) {
    var r = build(view, plan, opts || {}), c = r.meta.ctx, lc = function (s) { return s.toLowerCase(); };
    var I = r.meta.inst, k = [c.kitchen.node], h = [c.hub], t = c.terr;
    var sup = [], dem = [], cs = [];
    c.P.forEach(function (p) {
      I[p].rows.forEach(function (i, a) { sup.push(lc(i) + '.' + lc(p) + ' ' + I[p].supply[a]); });
      I[p].cols.forEach(function (j, b) { dem.push(lc(j) + '.' + lc(p) + ' ' + I[p].demand[b]); });
    });
    k.concat(h).forEach(function (i) { t.forEach(function (j) { cs.push(lc(i) + '.' + lc(j) + ' ' + c.cpk(i, j)); }); });
    return 'Sets p products /' + c.P.map(lc).join(', ') + '/, k sources /' + k.concat(h).map(lc).join(', ') + '/, t territories /' + t.map(lc).join(', ') + '/; ' +
      'Parameters supply(k,p) kg /' + sup.join(', ') + '/, demand(t,p) kg /' + dem.join(', ') + '/, c(k,t) cents per kg /' + cs.join(', ') + '/;';
  }

  return { build: build, solve: solve, decode: decode, explain: explain, prelude: prelude, instance: instance };
})();
if (typeof module !== 'undefined') module.exports = RC.models.transport;
