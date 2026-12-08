/* ROCK CANDY — models/hindsight.js : the post-mortem's "optimum on the SAME revealed market" (04 §4.1).
   evaluate(stateBefore, pid, playerPlan, revealed) -> Report.hindsight
     revealed (any of): { plans:{pid:Plan} }  every player's plan as played (rivals are held fixed)
                        { offers:{node:{p:[{pid,q,price,quality,rep}]}} }  the cleared offers, if the resolver kept them
                        { demand:{node:{p:dag}}, demandAt?:{node:{p:cents}} }  what the player could sell at its posted price
                          (or at demandAt) — approximate mode, demand moved along the elasticity ε
                        { report: Report }  the player's real report: anchors hindsight.profit = report.profit + gap
   Yardstick (same for player and optimum): revenue on the revealed market − ingredients − operating cost (energy,
     packaging, wages per batch) − road cost (van runs per lane, sim/logistics prices)
     + carry value of the change in finished stock (BR in tanks at 60 % of P0 [TUNE]; HC at its ingredient cost).
   Fixed costs and heat are identical in both plans and drop out of the gap.
   Search: price grid of 5 points (0.8..1.2 × reference price) + the player's own price per (territory, product);
     the market answers through RC.sim.market.clear (rivals fixed as played) or, if unavailable, an elasticity
     approximation (marked approx). One LP chooses cook + buy + ship + a convex mix of grid prices (S2 relaxation,
     03 §6.6); the heaviest price per cell is kept and an integer re-solve gives the plan.
   Layers: price = best grid price for the quantities you delivered; ship = best shipping of your own production;
     cook = the rest (cook + buy). Each layer's value is the max of the previous one, so losses are ≥ 0 and sum to the gap. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
if (typeof require !== 'undefined' && !(RC.models && RC.models.mix)) { require('./common.js'); require('./mix.js'); }
RC.models.hindsight = (function () {
  var M = RC.models.common, GRID = [0.8, 0.9, 1.0, 1.1, 1.2], BIG = 1000000; // dag: "unlimited own stock"
  var PNAME = { HC: 'hard candy', BR: 'blue rock' };

  function clone(o) { return JSON.parse(JSON.stringify(o || {})); }
  function round50(c) { return Math.max(50, Math.round(c / 50) * 50); }
  function sumShip(plan, j, p, pidFilter) {
    var q = 0; ((plan && plan.ship) || []).forEach(function (s) { if (s && s.to === j && s.p === p) q += s.q || 0; }); return q;
  }

  // ---------- market oracle ----------
  function oracle(state, pid, c, playerPlan, revealed) {
    var mk = RC.sim && RC.sim.market && RC.sim.market.clear;
    var useClear = !!(mk && (revealed.offers || revealed.plans || revealed.reports));
    var me = (state.players && state.players[pid]) || {}, cache = {};
    function q01(v) { return typeof v === 'number' ? v : 700; }
    function rivals(j, p) {
      if (revealed.offers) return ((revealed.offers[j] && revealed.offers[j][p]) || []).filter(function (o) { return o.pid !== pid; });
      var out = [];
      if (revealed.reports) {   // exact: what each rival put on the shelf = sold + corner stock left after clearing
        Object.keys(revealed.reports).sort().forEach(function (r) {
          if (r === pid) return;
          var rp = revealed.reports[r] || {}, cell = rp.sold && rp.sold[j] && rp.sold[j][p], pr = (state.players && state.players[r]) || {};
          var q = (cell ? M.num(cell.q, 0) : 0) + M.num(rp.unsold && rp.unsold[j] && rp.unsold[j][p], 0);
          if (q <= 0) return;
          out.push({ pid: r, q: q, price: M.num(cell && cell.price, c.refPrice(j, p)), quality: q01(pr.quality && pr.quality[p]),
            rep: M.num(pr.rep && pr.rep[j], 900), brand: M.num(pr.brand && pr.brand[j], 0) });
        });
        return out;
      }
      Object.keys(revealed.plans).sort().forEach(function (r) {
        if (r === pid) return;
        var pl = revealed.plans[r], pr = (state.players && state.players[r]) || {};
        var q = sumShip(pl, j, p) + M.num(pr.inv && pr.inv[j] && pr.inv[j][p], 0);
        if (q <= 0) return;
        var last = state.market && state.market[j] && state.market[j].lastPrices && state.market[j].lastPrices[r];
        var price = M.num(pl.price && pl.price[j] && pl.price[j][p], M.num(last && last[p], c.refPrice(j, p)));
        out.push({ pid: r, q: q, price: price, quality: q01(pr.quality && pr.quality[p]), rep: M.num(pr.rep && pr.rep[j], 900), brand: M.num(pr.brand && pr.brand[j], 0) });
      });
      return out;
    }
    function sold(j, p, price, q) {
      if (q <= 0) return 0;
      var key = j + '|' + p + '|' + price + '|' + q;
      if (cache[key] !== undefined) return cache[key];
      var s = 0;
      if (useClear) {
        var offers = rivals(j, p).concat([{ pid: pid, q: q, price: price, quality: q01(me.quality && me.quality[p]), rep: M.num(me.rep && me.rep[j], 900), brand: M.num(me.brand && me.brand[j], 0) }]);
        var res = mk(state, j, p, offers) || [];
        res.forEach(function (r) { if (r.pid === pid) s = r.sold || 0; });
      } else {
        var at = revealed.demandAt && revealed.demandAt[j] && revealed.demandAt[j][p], own = typeof at === 'number' ? at : c.priceOf(playerPlan, j, p);
        var D = (revealed.demand && revealed.demand[j] && typeof revealed.demand[j][p] === 'number') ? revealed.demand[j][p] : c.forecast(j, p, own);
        s = Math.min(q, Math.max(0, Math.round(D * M.elastic(price / own, c.prod[p].eps))));
      }
      cache[key] = s;
      return s;
    }
    return { sold: sold, approx: !useClear };
  }

  // ---------- yardstick ----------
  function srcPrice(c, item, src) {
    var l = c.src[item] || [], hit = null; l.forEach(function (s) { if (s.src === src) hit = s; });
    return hit ? hit.price : (l[0] ? l[0].price : 0);
  }
  // road cost of a plan: per lane ceil(q / van capacity) out-and-back runs, priced by sim/logistics (03 §2.3);
  // the flattened ¢/kg-km rate when sim/logistics is not loaded
  function roadCost(c, plan) {
    var L = RC.sim && RC.sim.logistics, lanes = {}, order = [], tot = 0;
    (plan.ship || []).forEach(function (s) {
      if (!s || !(s.q > 0)) return;
      var k = s.from + '|' + s.to; if (lanes[k] === undefined) { lanes[k] = 0; order.push(k); } lanes[k] += s.q;
    });
    order.sort().forEach(function (k) {
      var ab = k.split('|'), q = lanes[k];
      if (L && L.path && L.runCost && L.params) {
        try { var prm = L.params(), pa = L.path(ab[0], ab[1]);
          if (pa) { tot += Math.ceil(q / prm.vanCapDag) * L.runCost(pa, prm); return; } } catch (e) { /* fall through */ }
      }
      tot += q / 100 * c.rate * c.dist(ab[0], ab[1]);
    });
    return tot;
  }
  // lane pruning with the true per-run cost: drop a lane (and its cargo) when the run costs more than it earns
  function pruneLanes(c, O, plan) {
    var best = plan, bv = value(c, O, plan).value, improved = true, guard = 0;
    while (improved && guard++ < 8) {
      improved = false;
      var lanes = []; (best.ship || []).forEach(function (s) { var k = s.from + '|' + s.to; if (lanes.indexOf(k) < 0) lanes.push(k); });
      lanes.sort().forEach(function (k) {
        if (improved) return;
        var trial = clone(best); trial.ship = trial.ship.filter(function (s) { return s.from + '|' + s.to !== k; });
        trial = bestPrices(c, O, trial);
        var tv = value(c, O, trial).value;
        if (tv > bv) { best = trial; bv = tv; improved = true; }
      });
    }
    return best;
  }
  function delivered(c, plan, j, p) { return c.invAt(j, p) + sumShip(plan, j, p); }
  function value(c, O, plan) {
    var ing = 0, tr = 0, rev = 0, carry = 0, cells = {}, prod = {};
    (plan.buy || []).forEach(function (b) { ing += (b.q || 0) / 100 * srcPrice(c, b.item, b.src); });
    tr = roadCost(c, plan);
    c.P.forEach(function (p) {
      var n = 0; (plan.cook || []).forEach(function (k) { if (k.p === p) n += k.batches || 0; });
      prod[p] = n * c.prod[p].yield; carry += c.carry[p] * prod[p] / 100; ing += n * (c.prod[p].opc || 0);
    });
    c.terr.forEach(function (j) {
      cells[j] = {};
      c.P.forEach(function (p) {
        var q = delivered(c, plan, j, p), price = c.priceOf(plan, j, p), s = O.sold(j, p, price, q);
        rev += price * s / 100; carry -= c.carry[p] * s / 100;
        cells[j][p] = { q: q, price: price, sold: s };
      });
    });
    return { value: Math.round(rev - ing - tr + carry), revenue: Math.round(rev), ingredients: Math.round(ing), transport: Math.round(tr), carry: Math.round(carry), cells: cells, produced: prod };
  }

  function candidates(c, plan, j, p) {
    var center = c.refPrice(j, p), out = GRID.map(function (g) { return round50(g * center); });
    var own = c.priceOf(plan, j, p); if (out.indexOf(own) < 0) out.push(own);
    return out.sort(function (a, b) { return a - b; });
  }
  // price layer: per cell, the best candidate price for the quantity delivered (cells clear independently)
  function bestPrices(c, O, plan) {
    var out = clone(plan); out.price = out.price || {};
    c.terr.forEach(function (j) {
      out.price[j] = out.price[j] || {};
      c.P.forEach(function (p) {
        var q = delivered(c, plan, j, p), cur = c.priceOf(plan, j, p);
        if (q <= 0) { out.price[j][p] = cur; return; }
        var best = cur, bv = (cur - c.carry[p]) * O.sold(j, p, cur, q);
        candidates(c, plan, j, p).forEach(function (pi) { var v = (pi - c.carry[p]) * O.sold(j, p, pi, q); if (v > bv + 1e-9) { bv = v; best = pi; } });
        out.price[j][p] = best;
      });
    });
    return out;
  }

  // ---------- joint LP: cook + buy + ship + price ----------
  function optimise(c, O, playerPlan, fixCook) {
    var S = M.solver(), K = c.kitchen.node, srcs = [K];
    if (c.P.some(function (p) { return c.invAt(c.hub, p) > 0; })) srcs.push(c.hub);
    var cand = {}, ladder = {};
    c.terr.forEach(function (j) { c.P.forEach(function (p) {
      var key = j + '|' + p; cand[key] = candidates(c, playerPlan, j, p);
      ladder[key] = cand[key].map(function (pi) { return O.sold(j, p, pi, BIG); });
    }); });
    function lpFor(choice, withInt) {
      var B = M.lp('max');
      RC.models.mix.addKitchen(B, c);
      c.P.forEach(function (p) { B.c[B.idx['n_' + p]] = c.carry[p] * c.prod[p].yield / 100; });
      if (fixCook) c.P.forEach(function (p) {
        var n = 0; (playerPlan.cook || []).forEach(function (k) { if (k.p === p) n += k.batches || 0; }); B.fix('n_' + p, n);
      });
      c.P.forEach(function (p) {
        srcs.forEach(function (s) {
          c.terr.forEach(function (j) { B.v('x_' + p + '_' + s + '_' + j, -c.rate * c.dist(s, j)); });
          var co = c.terr.map(function (j) { return ['x_' + p + '_' + s + '_' + j, 1]; });
          if (s === K && !c.prod[p].tank) co.push(['n_' + p, -c.prod[p].yield / 100]);
          B.row('sup_' + p + '_' + s, co, '<=', c.invAt(s, p) / 100);
        });
        c.terr.forEach(function (j) {
          var key = j + '|' + p, ys = [], lam = [];
          cand[key].forEach(function (pi, t) {
            var d = ladder[key][t] / 100;
            if (d <= 1e-9 || (choice && choice[key] !== t)) return;
            var y = 'y_' + p + '_' + j + '_' + t; B.v(y, pi - c.carry[p]); ys.push([y, 1]); lam.push([y, 1 / d]);
          });
          if (!ys.length) return;
          B.row('del_' + p + '_' + j, ys.concat(srcs.map(function (s) { return ['x_' + p + '_' + s + '_' + j, -1]; })), '<=', c.invAt(j, p) / 100);
          B.row('lam_' + p + '_' + j, lam, '<=', 1);
        });
      });
      var prob = B.problem(withInt);
      var res = withInt ? S.solveMILP(prob, { nodeLimit: 300 }) : S.solveLP(prob);
      return { B: B, res: res, v: res.x ? M.byName(B.map(), res.x) : null };
    }
    var relax = lpFor(null, false);
    if (!relax.v) return null;
    var choice = {};
    c.terr.forEach(function (j) { c.P.forEach(function (p) {
      var key = j + '|' + p, best = -1, bw = 1e-9;
      cand[key].forEach(function (pi, t) { var d = ladder[key][t] / 100, y = relax.v['y_' + p + '_' + j + '_' + t] || 0;
        if (d > 1e-9 && y / d > bw) { bw = y / d; best = t; } });
      if (best < 0) best = cand[key].indexOf(c.priceOf(playerPlan, j, p));
      choice[key] = best;
    }); });
    var fin = lpFor(choice, true);
    if (!fin.v) fin = relax;
    var v = fin.v, plan = { v: 1, buy: [], cook: [], ship: [], price: {}, src: 'hindsight', notes: '' };
    if (fixCook) { plan.buy = clone(playerPlan.buy || []); plan.cook = clone(playerPlan.cook || []); }
    else {
      var frag = RC.models.mix.decode(fin.res.x, fin.B.map(), c);
      // integer batches: floor relaxed values when the integer pass failed
      frag.cook = frag.cook.map(function (k) { return { k: k.k, p: k.p, batches: Math.floor((v['n_' + k.p] || 0) + 1e-6) }; }).filter(function (k) { return k.batches > 0; });
      plan.buy = frag.buy; plan.cook = frag.cook;
    }
    c.P.forEach(function (p) { srcs.forEach(function (s) { c.terr.forEach(function (j) {
      var q = Math.floor((v['x_' + p + '_' + s + '_' + j] || 0) * 100 + 1e-6); if (q > 0) plan.ship.push({ from: s, to: j, p: p, q: q }); }); }); });
    c.terr.forEach(function (j) { plan.price[j] = {}; c.P.forEach(function (p) {
      var key = j + '|' + p; plan.price[j][p] = choice[key] >= 0 ? cand[key][choice[key]] : c.priceOf(playerPlan, j, p); }); });
    // keep the player's own shipping origin labels/prices for cells the optimum does not serve
    return plan;
  }

  // ---------- teaching texts ----------
  function cookText(c, loss, player, opt, shadow) {
    if (loss <= 0) return 'Cook: nothing lost. Your batches matched the best mix for this market.';
    var nb = function (pl, p) { var n = 0; (pl.cook || []).forEach(function (k) { if (k.p === p) n += k.batches || 0; }); return n; };
    var s = 'Cook: the best mix was ' + c.P.map(function (p) { return nb(opt, p) + ' ' + p; }).join(' + ') +
      ' batches (you cooked ' + c.P.map(function (p) { return nb(player, p) + ' ' + p; }).join(' + ') + '). ';
    var used = { SUG: 0, stoveH: 0, tank: 0 };
    c.P.forEach(function (p) { var n = nb(player, p); used.SUG += n * c.prod[p].recipe.SUG; used.stoveH += n * c.prod[p].stoveH; if (c.prod[p].tank) used.tank += n; });
    var sugHave = c.invAt(c.kitchen.node, 'SUG'); (player.buy || []).forEach(function (b) { if (b.item === 'SUG') sugHave += b.q || 0; });
    if (shadow.SUG > 0 && sugHave - used.SUG >= 100) s += 'You left ' + M.kg(sugHave - used.SUG) + ' of sugar idle while its shadow price was ' + M.money(shadow.SUG) + '/kg.';
    else if (shadow.tank > 0 && used.tank < c.tanksFree) s += 'A crystallisation tank stood empty while its shadow price was ' + M.money(shadow.tank) + '.';
    else if (shadow.stoveH > 0 && c.kitchen.stoveH - used.stoveH >= 1) s += 'You left ' + M.r2(c.kitchen.stoveH - used.stoveH) + ' stove hours idle while each was worth ' + M.money(shadow.stoveH) + ' (shadow price).';
    else if (shadow.labourH > 0) s += 'Crew hours were the bottleneck (shadow price ' + M.money(shadow.labourH) + '/h): spend them on the product that earns most per hour.';
    else s += 'Product-mix LP: compare what each batch earns per unit of the binding resource.';
    return s;
  }
  function shipText(c, loss, before, after) {
    if (loss <= 0) return 'Ship: nothing lost. Your stock went where it earned most.';
    var best = null, gain = 0;
    c.terr.forEach(function (j) { c.P.forEach(function (p) { var d = after.cells[j][p].q - before.cells[j][p].q; if (d > gain) { gain = d; best = [j, p]; } }); });
    var s = 'Ship: the same stock, sent differently, earns ' + M.money(loss) + ' more. ';
    if (best) s += 'Send ' + M.kg(gain) + ' more ' + PNAME[best[1]] + ' to ' + best[0] + '. ';
    return s + 'Hitchcock: put each kg where price minus road cost is highest; a cell with negative reduced cost (MODI) means the plan can still improve.';
  }
  function priceText(c, loss, before, after) {
    if (loss <= 0) return 'Price: nothing lost. Your prices were the best on the grid for what you delivered.';
    var best = null, gain = 0;
    c.terr.forEach(function (j) { c.P.forEach(function (p) {
      var b = before.cells[j][p], a = after.cells[j][p], g = (a.price * a.sold - b.price * b.sold) - c.carry[p] * (a.sold - b.sold);
      if (g > gain) { gain = g; best = { j: j, p: p, b: b, a: a }; } }); });
    var s = 'Price: ';
    if (best) s += 'in ' + best.j + ' ' + PNAME[best.p] + ' you asked ' + M.money(best.b.price) + '/kg and sold ' + M.kg(best.b.sold) + '; ' +
      M.money(best.a.price) + '/kg would have sold ' + M.kg(best.a.sold) + ' and earned ' + M.money(gain / 100) + ' more. ';
    return s + 'With limited stock, the best price is where demand meets the stock you deliver (03 §6.6).';
  }

  var KEYS = ['plans', 'offers', 'reports', 'report', 'demand', 'demandAt'];
  // accepts the structured form, or a bare {node:{p:dag}} demand map (app/controller) plus extra {reports, plans}
  function normRevealed(revealed, extra, pid) {
    var r = {}, src = revealed || {}, structured = KEYS.some(function (k) { return src[k] !== undefined; });
    if (structured) KEYS.forEach(function (k) { if (src[k] !== undefined) r[k] = src[k]; });
    else if (revealed && typeof revealed === 'object') r.demand = revealed;
    extra = extra || {};
    if (!r.plans && extra.plans) r.plans = extra.plans;
    if (!r.reports && extra.reports) r.reports = extra.reports;
    if (!r.report && r.reports && r.reports[pid]) r.report = r.reports[pid];
    return r;
  }

  function evaluate(stateBefore, pid, playerPlan, revealed, extra) {
    revealed = normRevealed(revealed, extra, pid);
    playerPlan = playerPlan || { buy: [], cook: [], ship: [], price: {} };
    var c = M.ctx(stateBefore, { pid: pid }), O = oracle(stateBefore, pid, c, playerPlan, revealed);
    var v0 = value(c, O, playerPlan);
    var pA = bestPrices(c, O, playerPlan), vA = value(c, O, pA);
    var best = vA.value >= v0.value ? { plan: pA, val: vA } : { plan: playerPlan, val: v0 };
    var v1 = best.val.value, afterPrice = best.val;
    var shipPlan = optimise(c, O, playerPlan, true);
    if (shipPlan) { var pB = pruneLanes(c, O, bestPrices(c, O, shipPlan)), vB = value(c, O, pB); if (vB.value > best.val.value) best = { plan: pB, val: vB }; }
    var v2 = best.val.value, afterShip = best.val;
    var fullPlan = optimise(c, O, playerPlan, false);
    if (fullPlan) { var pC = pruneLanes(c, O, bestPrices(c, O, fullPlan)), vC = value(c, O, pC); if (vC.value > best.val.value) best = { plan: pC, val: vC }; }
    var v3 = best.val.value;
    var gap = Math.max(0, v3 - v0.value);
    var shadow = {};
    try { shadow = RC.models.mix.solve(stateBefore, playerPlan, { pid: pid, exact: false }).shadow || {}; } catch (e) { shadow = {}; }
    var rep = revealed.report;
    var profit = (rep && typeof rep.profit === 'number') ? rep.profit + gap : v3;
    var base = Math.abs(profit) > 0 ? Math.abs(profit) : Math.max(1, Math.abs(v3));
    var lossP = v1 - v0.value, lossS = v2 - v1, lossC = v3 - v2;
    return {
      profit: Math.round(profit), plan: best.plan, gap: gap, gapPct: Math.round(1000 * gap / base) / 10,
      explain: [
        { layer: 'cook', loss: lossC, text: cookText(c, lossC, playerPlan, best.plan, shadow) },
        { layer: 'ship', loss: lossS, text: shipText(c, lossS, afterPrice, afterShip) },
        { layer: 'price', loss: lossP, text: priceText(c, lossP, v0, afterPrice) }
      ],
      playerValue: v0.value, optValue: v3, approx: O.approx, shadow: shadow,
      yardstick: 'revenue on the revealed market − ingredients − road cost + carry value of stock change; fixed costs and heat excluded'
    };
  }

  return { evaluate: evaluate, value: function (state, pid, plan, revealed, extra) { var c = M.ctx(state, { pid: pid }), r = normRevealed(revealed, extra, pid); return value(c, oracle(state, pid, c, plan, r), plan); },
    GRID: GRID };
})();
if (typeof module !== 'undefined') module.exports = RC.models.hindsight;
