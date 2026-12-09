/* ROCK CANDY — models/hindsight.js : the post-mortem's "best plan on the SAME revealed market" (04 §4.1).
   evaluate(stateBefore, pid, playerPlan, revealed, extra) -> Report.hindsight
     revealed (any of): { plans:{pid:Plan} }  every player's plan as played (rivals are held fixed)
                        { offers:{node:{p:[{pid,q,price,quality,rep}]}} }  the cleared offers, if the resolver kept them
                        { demand:{node:{p:dag}}, demandAt?:{node:{p:cents}} }  what the player could sell at its posted price
                          (or at demandAt) — approximate mode, demand moved along the elasticity ε
                        { report: Report }  the player's real report
   SIMULATED mode (RC.sim.resolve loaded and every player's plan known — the game always has both):
     every candidate plan is played through the real week (sim/resolve.week on the same state, rivals' plans as played):
     the same repair, production, freight, market clearing, heat and finance as the books. So
       hindsight.profit  = the cash profit the best plan REALLY earns in the sim (not an estimate), and
       the yardstick     = cash profit + value of the change in stock (finished candy and ingredients, see stockValues),
     because BR cooked this week sells next week and a plan that cooks it must get credit for the tank.
     The player's own plan is one of the candidates, so gap = best − yours ≥ 0 by construction, and the player's
     simulated profit equals the real report (same state, same plans, deterministic sim).
   Candidates: the player's plan; price changes (wide grid 0.5–2 × usual price, clamped to the legal 0.3–3 × P0,
     then a cell-by-cell polish in the sim); shipping (LP over the player's cook + prices, the forecast min-cost
     transport plan, lane pruning); cook mixes (n_HC, n_BR around the LP optimum and the player's, each with its best
     buy / ship / price from the LP generator, then polished). The LP generator reads the market through
     RC.sim.market.clear with the rivals fixed; it only PROPOSES plans, the sim scores them.
   APPROXIMATE mode (no sim/resolve or no rival plans): the old yardstick on the oracle (marked approx).
   Layers (sequential, each the max of the previous): price = best prices for what you delivered; ship = best
     shipping of your own cook (+ prices); cook = the rest. Losses are ≥ 0 and add up to the gap exactly. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
if (typeof require !== 'undefined' && !(RC.models && RC.models.mix)) { require('./common.js'); require('./mix.js'); require('./transport.js'); }
RC.models.hindsight = (function () {
  var M = RC.models.common, BIG = 1000000; // dag: "unlimited own stock"
  // price grid as multiples of the usual (reference) price; clamped to the legal range of the sim (priceBounds)
  var GRID = [0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.35, 1.5, 1.75, 2.0];
  var POLISH = [0.6, 0.7, 0.8, 0.85, 0.9, 0.95, 1.05, 1.1, 1.15, 1.2, 1.35, 1.5];   // relative to the cell's current price
  var PNAME = { HC: 'hard candy', BR: 'blue rock' };
  var MIN_LINE = 500;   // cents: suggestions worth less than $5 are not spelled out

  function clone(o) { return JSON.parse(JSON.stringify(o || {})); }
  function round50(c) { return Math.max(50, Math.round(c / 50) * 50); }
  function sumShip(plan, j, p) {
    var q = 0; ((plan && plan.ship) || []).forEach(function (s) { if (s && s.to === j && s.p === p) q += s.q || 0; }); return q;
  }
  function nb(pl, p) { var n = 0; ((pl && pl.cook) || []).forEach(function (k) { if (k.p === p) n += k.batches || 0; }); return n; }
  function nodeName(j) {
    try { var n = RC.content && RC.content.county && RC.content.county.node && RC.content.county.node(j); if (n && n.name) return n.name; } catch (e) { /* id */ }
    return j;
  }
  function bounds(p) {
    var pb = { lo: 0.3, hi: 3.0 }, P0 = 0;
    try { var R = RC.sim.rules.get(1); if (R.priceBounds) pb = R.priceBounds; P0 = R.P0[p]; } catch (e) { /* defaults */ }
    if (!P0) P0 = (M.DEFAULTS.products[p] || {}).P0 || 1000;
    return { lo: Math.ceil(pb.lo * P0), hi: Math.floor(pb.hi * P0) };
  }
  function clampP(p, x) { var b = bounds(p); return Math.max(b.lo, Math.min(b.hi, Math.round(x))); }

  // ---------- market oracle (candidate generation; approximate mode's yardstick) ----------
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

  // ---------- stock values (yardstick) ----------
  // Every kg left at the end of the week is valued at what it saves or earns next week:
  //   ingredients at their marginal purchase price (the last source of the list: Smuggler A $7 for sugar; SYR = CS),
  //   hard candy at its marginal cost (those ingredients + operating cost per kg: overcooking gains nothing),
  //   blue rock (tank product, sold next week) at carryShare·P0 (60 %).
  function stockValues(c) {
    var v = {}, marg = {};
    c.ING.forEach(function (r) { var l = c.src[r] || []; marg[r] = l.length ? l[l.length - 1].price : 0; v[r] = marg[r]; });
    v.SYR = marg.CS || 0;
    c.P.forEach(function (p) {
      var pr = c.prod[p];
      if (pr.tank) { v[p] = Math.round(M.DEFAULTS.carryShare * pr.P0); return; }
      var cost = 0; c.ING.forEach(function (r) { cost += pr.recipe[r] * marg[r]; });
      v[p] = Math.round((cost + pr.opc * 100) / Math.max(1, pr.yield));
    });
    return v;   // cents per kg
  }

  // ---------- approximate yardstick (no sim) ----------
  function srcPrice(c, item, src) {
    var l = c.src[item] || [], hit = null; l.forEach(function (s) { if (s.src === src) hit = s; });
    return hit ? hit.price : (l[0] ? l[0].price : 0);
  }
  function roadCost(c, plan) {
    var tot = 0;
    (plan.ship || []).forEach(function (s) { if (s && s.q > 0) tot += s.q * c.cpk(s.from, s.to) / 100; });
    return tot;
  }
  function delivered(c, plan, j, p) { return c.invAt(j, p) + sumShip(plan, j, p); }
  function approxValue(c, O, plan, SV) {
    var ing = 0, rev = 0, carry = 0, cells = {}, prod = {};
    (plan.buy || []).forEach(function (b) { ing += (b.q || 0) / 100 * srcPrice(c, b.item, b.src); carry += (b.q || 0) / 100 * (SV[b.item] || 0); });
    c.P.forEach(function (p) {
      var n = nb(plan, p);
      c.ING.forEach(function (r) { carry -= n * c.prod[p].recipe[r] / 100 * (SV[r] || 0); });
      prod[p] = n * c.prod[p].yield; carry += SV[p] * prod[p] / 100; ing += n * (c.prod[p].opc || 0);
    });
    c.terr.forEach(function (j) {
      cells[j] = {};
      c.P.forEach(function (p) {
        var q = delivered(c, plan, j, p), price = c.priceOf(plan, j, p), s = O.sold(j, p, price, q);
        rev += price * s / 100; carry -= SV[p] * s / 100;
        cells[j][p] = { q: q, price: price, sold: s };
      });
    });
    var tr = roadCost(c, plan), profit = Math.round(rev - ing - tr);
    return { value: Math.round(rev - ing - tr + carry), profit: profit, stock: Math.round(carry), revenue: Math.round(rev), transport: Math.round(tr), cells: cells, produced: prod };
  }

  // ---------- simulated evaluation ----------
  function simulator(stateBefore, pid, c, revealed, SV) {
    var R = RC.sim && RC.sim.resolve;
    if (!(R && R.week && revealed.plans && stateBefore && stateBefore.players)) return null;
    var lite = {}; Object.keys(stateBefore).forEach(function (k) { lite[k] = stateBefore[k]; }); lite.history = [];
    var totals = R.invTotals || function () { return {}; }, before = totals(stateBefore.players[pid] || {}), cache = {};
    function run(plan) {
      var key = JSON.stringify([plan.buy, plan.cook, plan.ship, plan.price]);
      if (cache[key]) return cache[key];
      var plans = {}; Object.keys(revealed.plans).sort().forEach(function (q) { plans[q] = revealed.plans[q]; });
      plans[pid] = plan;
      var res = R.week(lite, plans), rep = res.reports[pid], after = totals(res.state.players[pid]), stock = 0;
      Object.keys(SV).forEach(function (k) { stock += ((after[k] || 0) - (before[k] || 0)) * SV[k] / 100; });
      var cells = {};
      c.terr.forEach(function (j) { cells[j] = {}; c.P.forEach(function (p) {
        var so = rep.sold && rep.sold[j] && rep.sold[j][p], un = (rep.unsold && rep.unsold[j] && rep.unsold[j][p]) || 0;
        cells[j][p] = { q: (so ? so.q : 0) + un, price: so ? so.price : c.priceOf(plan, j, p), sold: so ? so.q : 0 };
      }); });
      var out = { value: Math.round(rep.profit + stock), profit: rep.profit, stock: Math.round(stock), revenue: rep.revenue,
        transport: rep.costs.transport, cells: cells, plan: (rep.decisions && rep.decisions.plan) || plan, report: rep };
      cache[key] = out;
      return out;
    }
    return { run: run };
  }

  // ---------- candidate generators ----------
  function candidates(c, plan, j, p) {
    var center = c.refPrice(j, p), out = [];
    GRID.forEach(function (g) { var x = clampP(p, round50(g * center)); if (out.indexOf(x) < 0) out.push(x); });
    var own = c.priceOf(plan, j, p); if (out.indexOf(own) < 0) out.push(own);
    return out.sort(function (a, b) { return a - b; });
  }
  // per cell, the best grid price for the quantity delivered (oracle; cells cleared independently)
  function bestPrices(c, O, plan, SV) {
    var out = clone(plan); out.price = out.price || {};
    c.terr.forEach(function (j) {
      out.price[j] = out.price[j] || {};
      c.P.forEach(function (p) {
        var q = delivered(c, plan, j, p), cur = c.priceOf(plan, j, p);
        if (q <= 0) { out.price[j][p] = cur; return; }
        var best = cur, bv = (cur - SV[p]) * O.sold(j, p, cur, q);
        candidates(c, plan, j, p).forEach(function (pi) { var v = (pi - SV[p]) * O.sold(j, p, pi, q); if (v > bv + 1e-9) { bv = v; best = pi; } });
        out.price[j][p] = best;
      });
    });
    return out;
  }
  // joint LP: cook + buy + ship + a convex mix of grid prices (S2 relaxation, 03 §6.6), then an integer re-solve.
  // fix: null (free cook) | 'player' (keep the player's cook + buy) | {HC:n, BR:m} (batches fixed, buy free)
  function optimise(c, O, playerPlan, SV, fix) {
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
      // a batch costs its operating cost (set by addKitchen) and its output is credited at the stock value; a kg sold
      // earns price − stock value (y columns). So an unsold HC batch is worth (value − operating cost), never a free lunch.
      c.P.forEach(function (p) { B.c[B.idx['n_' + p]] = SV[p] * c.prod[p].yield / 100 - (c.prod[p].opc || 0); });
      if (fix === 'player') c.P.forEach(function (p) { B.fix('n_' + p, nb(playerPlan, p)); });
      else if (fix && typeof fix === 'object') c.P.forEach(function (p) { B.fix('n_' + p, fix[p] || 0); });
      c.P.forEach(function (p) {
        srcs.forEach(function (s) {
          c.terr.forEach(function (j) { B.v('x_' + p + '_' + s + '_' + j, -c.cpk(s, j)); });
          var co = c.terr.map(function (j) { return ['x_' + p + '_' + s + '_' + j, 1]; });
          if (s === K && !c.prod[p].tank) co.push(['n_' + p, -c.prod[p].yield / 100]);
          B.row('sup_' + p + '_' + s, co, '<=', c.invAt(s, p) / 100);
        });
        c.terr.forEach(function (j) {
          var key = j + '|' + p, ys = [], lam = [];
          cand[key].forEach(function (pi, t) {
            var d = ladder[key][t] / 100;
            if (d <= 1e-9 || (choice && choice[key] !== t)) return;
            var y = 'y_' + p + '_' + j + '_' + t; B.v(y, pi - SV[p]); ys.push([y, 1]); lam.push([y, 1 / d]);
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
    if (fix === 'player') { plan.buy = clone(playerPlan.buy || []); plan.cook = clone(playerPlan.cook || []); }
    else {
      var frag = RC.models.mix.decode(fin.res.x, fin.B.map(), c);
      frag.cook = frag.cook.map(function (k) { return { k: k.k, p: k.p, batches: Math.floor((v['n_' + k.p] || 0) + 1e-6) }; }).filter(function (k) { return k.batches > 0; });
      plan.buy = frag.buy; plan.cook = frag.cook;
    }
    c.P.forEach(function (p) { srcs.forEach(function (s) { c.terr.forEach(function (j) {
      var q = Math.floor((v['x_' + p + '_' + s + '_' + j] || 0) * 100 + 1e-6); if (q > 0) plan.ship.push({ from: s, to: j, p: p, q: q }); }); }); });
    c.terr.forEach(function (j) { plan.price[j] = {}; c.P.forEach(function (p) {
      var key = j + '|' + p; plan.price[j][p] = choice[key] >= 0 ? cand[key][choice[key]] : c.priceOf(playerPlan, j, p); }); });
    return plan;
  }
  // the transport model the player was taught (forecast columns, min cost) for the player's own cook and prices
  function forecastShip(stateBefore, pid, playerPlan) {
    try {
      var r = RC.models.transport.solve(stateBefore, playerPlan, { pid: pid });
      if (r.status !== 'optimal') return null;
      var pl = clone(playerPlan); pl.ship = r.fragment.ship; return pl;
    } catch (e) { return null; }
  }

  // ---------- teaching texts ----------
  function money(x) { return M.money(x); }
  function cookText(c, loss, player, opt, shadow) {
    if (loss <= 0) return 'Cook: nothing lost. Your batches matched the best mix for this market.';
    var s = 'Cook: the best mix was ' + c.P.map(function (p) { return nb(opt, p) + ' ' + p; }).join(' + ') +
      ' batches (you cooked ' + c.P.map(function (p) { return nb(player, p) + ' ' + p; }).join(' + ') + '). ';
    var usedTank = 0; c.P.forEach(function (p) { if (c.prod[p].tank) usedTank += nb(player, p); });
    var optTank = 0; c.P.forEach(function (p) { if (c.prod[p].tank) optTank += nb(opt, p); });
    if (optTank > usedTank) s += 'A crystallisation tank stood empty: blue rock cooked now sells NEXT week, so judge a tank against next week\'s demand' + (shadow.tank > 0 ? ' (tank shadow price ' + money(shadow.tank) + ')' : '') + '.';
    else if (nb(opt, 'HC') < nb(player, 'HC')) s += 'Extra hard candy beyond what the towns buy only ties up sugar, hours and cash: the market row yld·n ≤ D̂ is a real limit.';
    else if (shadow.stoveH > 0) s += 'Stove hours were the bottleneck (shadow price ' + money(shadow.stoveH) + ' per hour): spend them on the candy that earns most per stove hour.';
    else s += 'Compare what one more batch earns (price × kg it sells − ingredients − operating cost) with what it uses.';
    return s;
  }
  function shipText(c, loss, before, after, fair) {
    if (loss <= 0) return 'Ship: nothing lost. Your stock went where it earned most.';
    var best = null, gain = 0;
    c.terr.forEach(function (j) { c.P.forEach(function (p) { var d = after.cells[j][p].q - before.cells[j][p].q; if (d > gain) { gain = d; best = [j, p]; } }); });
    var s = 'Ship: on the market that actually showed up, the same stock sent differently earns ' + money(loss) + ' more. ';
    if (best && gain >= 100 && loss >= MIN_LINE) s += 'Send ' + M.kg(gain) + ' more ' + PNAME[best[1]] + ' to ' + nodeName(best[0]) + '. ';
    if (fair) s += 'Your plan was already the cheapest plan for YOUR forecast (what NWC → MODI gives): the difference comes from demand that differed from the forecast, not from the method.';
    else s += 'In the tableau, an empty cell with f = u + v − c > 0 means the plan can still be improved.';
    return s;
  }
  function priceText(c, loss, before, after) {
    if (loss <= 0) return 'Price: nothing lost. No price on the grid would have earned more for what you delivered.';
    var best = null, gain = 0;
    c.terr.forEach(function (j) { c.P.forEach(function (p) {
      var b = before.cells[j][p], a = after.cells[j][p], g = a.price * a.sold - b.price * b.sold;
      if (g > gain) { gain = g; best = { j: j, p: p, b: b, a: a }; } }); });
    var s = 'Price: ';
    if (best && gain / 100 >= MIN_LINE) s += 'in ' + nodeName(best.j) + ' ' + PNAME[best.p] + ' you asked ' + money(best.b.price) + '/kg and sold ' + M.kg(best.b.sold) + '; ' +
      money(best.a.price) + '/kg would have sold ' + M.kg(best.a.sold) + '. ';
    return s + 'Raise a price while the margin gained on the kg you keep beats the margin lost on the kg you lose; with limited stock, price where demand meets the stock you deliver.';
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
    var c = M.ctx(stateBefore, { pid: pid }), O = oracle(stateBefore, pid, c, playerPlan, revealed), SV = stockValues(c);
    var SIM = simulator(stateBefore, pid, c, revealed, SV);
    function score(plan) {
      var r = SIM ? SIM.run(plan) : approxValue(c, O, plan, SV);
      return { plan: plan, val: r };
    }
    function better(a, b) { return b && (!a || b.val.value > a.val.value) ? b : a; }
    // cell-by-cell price polish in the evaluator (sim when available): keeps a change only if the yardstick improves
    function polish(cur, rounds) {
      for (var k = 0; k < (rounds || 2); k++) {
        var improved = false;
        c.terr.forEach(function (j) { c.P.forEach(function (p) {
          if (delivered(c, cur.plan, j, p) <= 0) return;
          var base = c.priceOf(cur.plan, j, p), tried = {};
          POLISH.concat(GRID.map(function (g) { return g * c.refPrice(j, p) / Math.max(1, base); })).forEach(function (f) {
            var x = clampP(p, round50(base * f)); if (x === base || tried[x]) return; tried[x] = true;
            var t = clone(cur.plan); t.price = t.price || {}; t.price[j] = t.price[j] || {}; t.price[j][p] = x;
            var sc = score(t); if (sc.val.value > cur.val.value) { cur = sc; improved = true; }
          });
        }); });
        if (!improved) break;
      }
      return cur;
    }
    function pruneLanes(cur) {   // drop a whole lane when its freight costs more than its cargo earns
      var lanes = []; (cur.plan.ship || []).forEach(function (s) { var k = s.from + '|' + s.to; if (lanes.indexOf(k) < 0) lanes.push(k); });
      lanes.sort().forEach(function (k) {
        var t = clone(cur.plan); t.ship = t.ship.filter(function (s) { return s.from + '|' + s.to !== k; });
        cur = better(cur, score(t));
      });
      return cur;
    }
    function gen(plan) { return plan ? score(bestPrices(c, O, plan, SV)) : null; }

    // 0. the player's plan
    var mine = score(playerPlan), v0 = mine.val.value, best = mine;
    // 1. price layer: same buy, cook, ship
    var pl = better(mine, gen(playerPlan));
    pl = polish(pl, 2);
    var afterPrice = pl.val, v1 = Math.max(v0, pl.val.value); best = better(best, pl);
    // 2. ship layer: same buy + cook, shipping and prices free
    var fs = forecastShip(stateBefore, pid, playerPlan), fsScore = fs ? score(fs) : null;
    function shipStep(seed) {
      var sh = seed;
      [optimise(c, O, seed.plan, SV, 'player'), seed === mine ? fs : forecastShip(stateBefore, pid, seed.plan)].forEach(function (p) { if (p) sh = better(sh, gen(p)); });
      return polish(pruneLanes(sh), 2);
    }
    var sh = shipStep(best);
    if (fsScore) sh = better(sh, polish(fsScore, 1));
    best = better(best, sh);
    var afterShip = best.val, v2 = best.val.value;
    // 3. cook layer: batches around the LP optimum and around the seed's mix; buy / ship / price from the LP generator
    function cookStep(seed) {
      var free = optimise(c, O, seed.plan, SV, null), tried = {}, ck = seed;
      var hcC = [nb(seed.plan, 'HC')], brMax = Math.max(0, c.tanksFree || 0);
      if (free) { hcC.push(nb(free, 'HC')); ck = better(ck, gen(free)); }
      var hcSet = {}; hcC.forEach(function (h) { for (var d = -3; d <= 3; d++) if (h + d >= 0) hcSet[h + d] = true; });
      Object.keys(hcSet).map(Number).sort(function (x, y) { return x - y; }).forEach(function (h) {
        for (var b = 0; b <= brMax; b++) {
          var key = h + ':' + b; if (tried[key]) continue; tried[key] = true;
          var pc = optimise(c, O, seed.plan, SV, { HC: h, BR: b });
          if (pc) ck = better(ck, gen(pc));
        }
      });
      return polish(pruneLanes(ck), 2);
    }
    best = better(best, cookStep(best));
    // keep improving from the best plan found (cook → ship → prices) until a round finds nothing better
    for (var round = 0; round < 3; round++) {
      var nx = shipStep(cookStep(best));
      if (nx.val.value <= best.val.value) break;
      best = nx;
    }
    var v3 = best.val.value;
    var gap = v3 - v0;                       // ≥ 0: the player's plan is a candidate and best is the max
    var shadow = {};
    try { shadow = RC.models.mix.solve(stateBefore, playerPlan, { pid: pid, exact: false }).shadow || {}; } catch (e) { shadow = {}; }
    var lossP = v1 - v0, lossS = v2 - v1, lossC = v3 - v2;
    // fairness: the player shipped as well as the taught min-cost plan for its own forecast
    var fair = !!(fsScore && mine.val.value >= fsScore.val.value - 100);
    var base = Math.max(1, Math.abs(v3));
    return {
      profit: Math.round(best.val.profit),                 // cash profit the best plan earns (simulated: really earned in the sim)
      stockValue: best.val.stock,                          // + value of its stock change
      optValue: v3, playerValue: v0,                       // yardstick = profit + stock value change
      playerProfit: Math.round(mine.val.profit), playerStock: mine.val.stock,
      plan: best.plan, gap: gap, gapPct: Math.round(1000 * gap / base) / 10,   // percent of the optimum's yardstick value
      explain: [
        { layer: 'cook', loss: lossC, text: cookText(c, lossC, playerPlan, best.plan, shadow) },
        { layer: 'ship', loss: lossS, text: shipText(c, lossS, afterPrice, afterShip, fair && lossS > 0) },
        { layer: 'price', loss: lossP, text: priceText(c, lossP, mine.val, afterPrice) }
      ],
      simulated: !!SIM, approx: O.approx && !SIM, shadow: shadow, shipFair: fair,
      yardstick: 'cash profit of the plan played through this week\'s sim (rivals as played) + stock change valued at next week\'s worth (ingredients at their marginal price, hard candy at its cost, blue rock at 60 % of its usual price)'
    };
  }

  return { evaluate: evaluate, stockValues: stockValues,
    value: function (state, pid, plan, revealed, extra) {
      var c = M.ctx(state, { pid: pid }), r = normRevealed(revealed, extra, pid), SV = stockValues(c), SIM = simulator(state, pid, c, r, SV);
      return SIM ? SIM.run(plan) : approxValue(c, oracle(state, pid, c, plan, r), plan, SV);
    },
    GRID: GRID };
})();
if (typeof module !== 'undefined') module.exports = RC.models.hindsight;
