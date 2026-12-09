/* ROCK CANDY — ai/rivals.js: AI rival planners (M0).
   RC.ai.rivals.plan(state, pid, persona) -> Plan (CONTRACTS_M0 §3), plus plan.explain (the "case file" text).
   Personas:
     'tuco'      Tuco Salamanca, "more is more", greedy (01_story §2): cooks the best margin-per-stove-hour product until capacity runs out,
                 ('max' and 'harlan' are kept as backward-compatible aliases of 'tuco'.)
                 buys the legal ration then Smuggler A, ships to territories in order of margin minus distance cost,
                 prices at 0.7 x street ticker + 0.3 x list (proto GREEDY).
     'naive'     rules of thumb: equal stove time per product, even split over territories, 3.5 x ingredient-cost markup.
     'optimizer' logit best response to last week's prices + exact mix/transport search (enumerates integer batches,
                 Lagrangian split of supply over territories); cross-checked against RC.models.mix/transport when present.
   Deterministic: no Math.random/Date/Math.exp/log/pow; noise only from RC.core.rng.stream(seed, week, 'ai', pid).
   Units: money integer cents, prices cents/kg, quantities integer dag (10 g). */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.ai = RC.ai || {};

RC.ai.rivals = (function () {
  'use strict';

  // ---------- fallbacks (03_simulation numbers, M0 subset); real values are read from RC.content / RC.sim.rules ----------
  var DEF = {
    products: [
      { id: 'HC', pack: 50, recipe: { SUG: 1000, CS: 400, FC: 6 }, stoveH: 1.5, labourH: 2, tankDays: 0, yield: 1250, P0: 3200, eps: 1.6, beta: 3.0, gamma: 3 },
      { id: 'BR', pack: 50, recipe: { SUG: 2000, FC: 2 }, stoveH: 2, labourH: 1, tankDays: 7, yield: 1200, P0: 9500, eps: 1.3, beta: 2.0, gamma: 10, byproduct: { SYR: 600 } }
    ],
    price: { SUG: 300, CS: 220, FC: 4500 },     // cents/kg, legal / grocery
    smugA: 700,                                  // cents/kg (03: first tier of Smuggler A)
    legalSugCap: 4000,                           // dag/wk (40 kg)
    kitchen: { stoveH: 30, labourH: 40, tanks: 2, q: 700, fixed: 30000 },
    energyPerStoveH: 600, wagePerLabourH: 2500, packagingPerKg: 50,
    van: { kg: 300, perKm: 80, driverPerH: 2500, kmh: 45 },
    territories: ['N1', 'N3', 'N4', 'N12'],
    base: { N1: { HC: 80, BR: 30 }, N3: { HC: 40, BR: 24 }, N4: { HC: 70, BR: 16 }, N12: { HC: 60, BR: 10 } },
    km: { 'N5|N1': 47, 'N5|N3': 63, 'N5|N4': 27, 'N5|N12': 52 },
    rho: 2.0, theta: 0.5, spill: 0.6, qRef: 0.75,
    npc: { priceMult: 1.10, q: 0.55, R: 1.0, b: 0.8, capFrac: 0.25 }
  };
  var ITEMS = ['SUG', 'CS', 'FC'];

  function num() {
    var n = RC.core && RC.core.num;
    if ((!n || !n.dexp) && typeof require !== 'undefined') { try { n = require('../core/num.js'); } catch (e) { n = null; } }
    if (!n || !n.dexp) throw new Error('rivals: RC.core.num (dexp/dlog) is required');
    return n;
  }
  function rngFor(state, pid) {
    var r = RC.core && RC.core.rng;
    if ((!r || !r.stream) && typeof require !== 'undefined') { try { r = require('../core/rng.js'); } catch (e) { r = null; } }
    return (r && r.stream) ? r.stream(state.seed >>> 0, state.week | 0, 'ai', pid) : null;
  }
  function has(o, k) { return o != null && Object.prototype.hasOwnProperty.call(o, k); }
  function pick(o, keys, d) { for (var i = 0; i < keys.length; i++) if (o && typeof o[keys[i]] === 'number') return o[keys[i]]; return d; }
  function clamp(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function rint(x) { return Math.round(x); }
  function kgOf(dag) { return dag / 100; }
  function money(c) { return '$' + (c / 100).toFixed(0); }

  // ---------- context: everything a persona needs, read from the player's own books + public market ----------
  function context(state, pid, persona) {
    var N = num(), cat = (RC.content && RC.content.catalogue) || {}, cty = (RC.content && RC.content.county) || {};
    var rules = {};
    try { if (RC.sim && RC.sim.rules && RC.sim.rules.get) rules = RC.sim.rules.get(state.rules || 1) || {}; } catch (e) { rules = {}; }
    var me = state.players[pid];
    var pids = Object.keys(state.players).sort();
    var m0ids = (rules.products && rules.products.length) ? rules.products : DEF.products.map(function (d) { return d.id; });
    var products = DEF.products.filter(function (d) { return m0ids.indexOf(d.id) >= 0; }).map(function (d) {
      var c = null;
      (cat.products || []).forEach(function (p) { if (p.id === d.id) c = p; });
      if (!c) return d;
      var recipe = {};
      ITEMS.forEach(function (it) { if (c.recipe && typeof c.recipe[it] === 'number' && c.recipe[it] > 0) recipe[it] = c.recipe[it]; });
      return { id: d.id, recipe: recipe, stoveH: pick(c, ['stoveH'], d.stoveH), labourH: pick(c, ['labourH'], d.labourH),
        tankDays: pick(c, ['tankDays'], d.tankDays), yield: pick(c, ['yield'], d.yield), P0: pick(c, ['P0'], d.P0),
        eps: pick(c, ['eps'], d.eps), beta: pick(c, ['beta'], d.beta), gamma: pick(c, ['gamma'], d.gamma),
        pack: (rules.packPerKg && typeof rules.packPerKg[d.id] === 'number') ? rules.packPerKg[d.id] : pick(c, ['pack'], DEF.packagingPerKg) };
    });
    // buying: rules.buy[item][src] = {price, capDag}; fall back to 03 numbers
    var B = rules.buy || {};
    function bp(it, src, d) { return (B[it] && B[it][src] && typeof B[it][src].price === 'number') ? B[it][src].price : d; }
    var price = { SUG: bp('SUG', 'legal', DEF.price.SUG), CS: bp('CS', 'grocery', DEF.price.CS), FC: bp('FC', 'grocery', DEF.price.FC) };
    var smugA = bp('SUG', 'smugA', DEF.smugA);
    var legalCap = (B.SUG && B.SUG.legal && typeof B.SUG.legal.capDag === 'number') ? B.SUG.legal.capDag : DEF.legalSugCap;
    var csCap = (B.CS && B.CS.grocery && typeof B.CS.grocery.capDag === 'number') ? B.CS.grocery.capDag : 6000;
    var k0 = (me.kitchens && me.kitchens[0]) || { id: 'K1', kind: 'FREEZER', node: 'N5' };
    var kr = (rules.kitchens && rules.kitchens[k0.kind]) || {};
    var kit = { id: k0.id, node: k0.node, stoveH: pick(kr, ['stoveH'], DEF.kitchen.stoveH), labourH: pick(kr, ['labourH'], DEF.kitchen.labourH),
      tanks: pick(kr, ['tanks'], DEF.kitchen.tanks), fixed: pick(rules, ['fixedPerWeek'], pick(kr, ['fixed'], DEF.kitchen.fixed)) };
    var terr = (rules.territories && rules.territories.length) ? rules.territories.slice()
      : ((RC.content && RC.content.m0 && RC.content.m0.territories) || DEF.territories).slice();
    var base = {};
    terr.forEach(function (t) {
      var n = null; (cty.nodes || []).forEach(function (x) { if (x.id === t) n = x; });
      base[t] = (n && n.base) || DEF.base[t] || { HC: 0, BR: 0 };
    });
    var L = RC.sim && RC.sim.logistics;
    function km(a, b) {
      if (a === b) return 5;
      var d = cty.dist || {};
      if (typeof d[a + '|' + b] === 'number') return d[a + '|' + b];
      return DEF.km[a + '|' + b] || DEF.km[b + '|' + a] || 50;
    }
    // cents for one van run a->b (round trip): the sim's own formula when available
    function tripCost(a, b) {
      if (L && L.path && L.runCost && L.params) { try { var pa = L.path(a, b); if (pa) return L.runCost(pa, L.params()); } catch (e) { /* fall through */ } }
      var k = km(a, b); return rint(2 * k * DEF.van.perKm + 2 * (k / DEF.van.kmh) * DEF.van.driverPerH);
    }
    var vanDag = DEF.van.kg * 100;
    if (L && L.params) { try { vanDag = L.params().vanCapDag || vanDag; } catch (e) { /* keep */ } }
    function shipPerKg(a, b) {   // cents per kg: the sim's proportional M0 freight when available
      if (L && L.costPerKg) { try { var cp = L.costPerKg(a, b); if (typeof cp === 'number') return cp; } catch (e) { /* fall through */ } }
      return tripCost(a, b) / kgOf(vanDag);
    }
    var inv = me.inv || {}, kinv = inv[kit.node] || {};
    var stock = {}; ['HC', 'BR', 'SUG', 'CS', 'FC', 'SYR'].forEach(function (it) { stock[it] = Math.max(0, kinv[it] | 0); });
    var tankBusy = 0;
    (me.tanks || []).forEach(function (t) { if ((t.ready | 0) <= (state.week | 0)) stock[t.p] = (stock[t.p] || 0) + (t.qty | 0); else tankBusy++; });
    var corner = {};
    terr.forEach(function (t) { var s = inv[t] || {}; corner[t] = { HC: Math.max(0, s.HC | 0), BR: Math.max(0, s.BR | 0) }; });
    var potential = {};
    terr.forEach(function (t) {
      potential[t] = {};
      products.forEach(function (p) {
        var v = null;
        try { if (RC.sim && RC.sim.demand && RC.sim.demand.potential) v = RC.sim.demand.potential(state, t, p.id, state.week); } catch (e) { v = null; }
        potential[t][p.id] = (typeof v === 'number' && v >= 0) ? v : (base[t][p.id] || 0) * 100;
      });
    });
    // public street ticker and rivals' last offers
    function street(t, p) {
      var m = state.market && state.market[t], s = 0, n = 0, P0 = prod(p).P0;
      if (m && m.lastPrices) pids.forEach(function (q) { var lp = m.lastPrices[q]; if (lp && lp[p] > 0) { s += lp[p]; n++; } });
      if (n) return s / n;
      if (m && m.refPrice && m.refPrice[p] > 0) return m.refPrice[p];
      return P0;
    }
    // did seller q put product p on the shelf in t last week? (public market report: sold or unsold stock there)
    var lastH = (state.history && state.history.length) ? state.history[state.history.length - 1] : null;
    function offeredLast(q, t, p) {
      if (!lastH || !lastH.reports || !lastH.reports[q]) return null;            // unknown
      var r = lastH.reports[q], s1 = r.sold && r.sold[t] && r.sold[t][p], u = r.unsold && r.unsold[t] && r.unsold[t][p];
      return !!((s1 && (s1.q > 0 || s1.share > 0)) || u > 0);
    }
    function pm(obj, t, d) { return (obj && typeof obj[t] === 'number') ? obj[t] / 1000 : d; }
    function rivals(t, p) {
      var m = state.market && state.market[t], out = [];
      pids.forEach(function (q) {
        if (q === pid) return;
        if (p === 'BR' && (state.week | 0) <= 1) return;                                  // nobody has BR in week 1
        var lp = m && m.lastPrices && m.lastPrices[q], pr = lp && lp[p] > 0 ? lp[p] : prod(p).P0;
        if (offeredLast(q, t, p) === false) return;
        var P = state.players[q], oq = P.quality && P.quality[p];
        out.push({ price: pr, q: (typeof oq === 'number' ? oq : DEF.kitchen.q) / 1000, R: pm(P.rep, t, 0.9), b: pm(P.brand, t, 0) });
      });
      return out;
    }
    function prod(id) { for (var i = 0; i < products.length; i++) if (products[i].id === id) return products[i]; return null; }
    var mk = rules.market || {}, npc = mk.npc || {};
    return { state: state, pid: pid, me: me, pids: pids, N: N, rules: rules, persona: persona, products: products, prod: prod,
      price: price, smugA: smugA, legalCap: legalCap, csCap: csCap, kit: kit, terr: terr, base: base, km: km, tripCost: tripCost, shipPerKg: shipPerKg,
      stock: stock, tankFree: Math.max(0, kit.tanks - tankBusy), corner: corner, potential: potential, street: street, rivals: rivals,
      cash: me.cash | 0, quality: function (p) { var q = me.quality && me.quality[p]; return (typeof q === 'number' ? q : DEF.kitchen.q) / 1000; },
      myR: function (t) { return pm(me.rep, t, 0.9); }, myB: function (t) { return pm(me.brand, t, 0); },
      rho: pick(mk, ['rho'], DEF.rho), theta: pick(mk, ['theta'], DEF.theta), spill: pick(mk, ['lambdaS', 'spill'], DEF.spill),
      qRef: typeof mk.qRef === 'number' ? mk.qRef / 1000 : DEF.qRef,
      npc: { priceMult: pick(npc, ['priceFrac', 'priceMult'], DEF.npc.priceMult), q: typeof npc.q === 'number' ? npc.q / 1000 : DEF.npc.q,
        R: typeof npc.rep === 'number' ? npc.rep / 1000 : DEF.npc.R, b: pick(npc, ['brand', 'b'], DEF.npc.b), capFrac: pick(npc, ['capFrac'], DEF.npc.capFrac) },
      energy: pick(rules, ['energyPerStoveH'], DEF.energyPerStoveH), wage: pick(rules, ['wagePerLabourH'], DEF.wagePerLabourH),
      priceLo: rules.priceBounds ? rules.priceBounds.lo : 0.5, priceHi: rules.priceBounds ? rules.priceBounds.hi : 2.0,
      nSellers: pids.length + 1 };
  }

  // ---------- economics helpers ----------
  // non-sugar variable cost of one batch, cents (CS at grocery price, FC, energy, wages, packaging)
  function batchCostExSugar(C, p) {
    var c = 0;
    if (p.recipe.CS) c += p.recipe.CS * C.price.CS / 100;
    if (p.recipe.FC) c += p.recipe.FC * C.price.FC / 100;
    return c + p.stoveH * C.energy + p.labourH * C.wage + kgOf(p.yield) * p.pack;
  }
  function batchCost(C, p, sugPrice) { return batchCostExSugar(C, p) + (p.recipe.SUG || 0) * sugPrice / 100; }
  // ingredients needed for a cook set and the buy lines (legal ration first, then Smuggler A); returns {buy, cost}
  function buyFor(C, cook) {
    var need = { SUG: 0, CS: 0, FC: 0 }, syr = C.stock.SYR + syrMade(C, cook);
    cook.forEach(function (c) { var p = C.prod(c.p); ITEMS.forEach(function (it) { need[it] += (p.recipe[it] || 0) * c.batches; }); });
    var buy = [], cost = 0;
    var sug = Math.max(0, need.SUG - C.stock.SUG), legal = Math.min(sug, C.legalCap), smug = sug - legal;
    if (legal > 0) { buy.push({ item: 'SUG', src: 'legal', q: legal }); cost += legal * C.price.SUG / 100; }
    if (smug > 0) { buy.push({ item: 'SUG', src: 'smugA', q: smug }); cost += smug * C.smugA / 100; }
    var cs = Math.max(0, need.CS - C.stock.CS - syr);
    if (cs > 0) { buy.push({ item: 'CS', src: 'grocery', q: cs }); cost += cs * C.price.CS / 100; }
    var fc = Math.max(0, need.FC - C.stock.FC);
    if (fc > 0) { buy.push({ item: 'FC', src: 'grocery', q: fc }); cost += fc * C.price.FC / 100; }
    return { buy: buy, cost: rint(cost), need: need };
  }
  // mother syrup made by this week's BR batches (sim/production lets it replace CS in the same week)
  function syrMade(C, cook) {
    var by = (C.rules.byproduct) || {}, q = 0;
    cook.forEach(function (c) { var b = by[c.p] || (c.p === 'BR' ? { qty: 600 } : null); if (b) q += (b.qty | 0) * c.batches; });
    return q;
  }
  // full weekly outlay for a cook set (ingredients bought + energy + wages + packaging), cents
  function cookOutlay(C, cook) {
    var o = buyFor(C, cook).cost;
    cook.forEach(function (c) { var p = C.prod(c.p); o += c.batches * (p.stoveH * C.energy + p.labourH * C.wage + kgOf(p.yield) * p.pack); });
    return rint(o);
  }
  function fits(C, cook) {
    var st = 0, lb = 0, br = 0;
    cook.forEach(function (c) { var p = C.prod(c.p); st += p.stoveH * c.batches; lb += p.labourH * c.batches; if (p.tankDays > 0) br += c.batches; });
    var cs = 0; cook.forEach(function (c) { cs += (C.prod(c.p).recipe.CS || 0) * c.batches; });
    return st <= C.kit.stoveH + 1e-9 && lb <= C.kit.labourH + 1e-9 && br <= C.tankFree &&
      cs <= C.stock.CS + C.stock.SYR + syrMade(C, cook) + C.csCap;                       // corn syrup ration (SYR substitutes 1:1)
  }
  function clampPrice(C, p, x) { var P0 = C.prod(p).P0; return rint(clamp(x, Math.max(0.5, C.priceLo) * P0, Math.min(2, C.priceHi) * P0)); }

  // expected sales (dag) in territory t for product p at my price (cents/kg): 03 §4.3-4.5 with rivals at last week's prices
  function expectedSales(C, t, p, myPrice, potOverride) {
    var N = C.N, pr = C.prod(p), D = (potOverride != null ? potOverride : C.potential[t][p]);
    if (D <= 0) return 0;
    function U(price, q, R, b) { return -pr.beta * N.dlog(price / pr.P0) + pr.gamma * (q - C.qRef) + C.rho * (R - 0.9) + b; }
    var offers = [{ me: true, price: myPrice, q: C.quality(p), e: N.dexp(U(myPrice, C.quality(p), C.myR(t), C.myB(t))) }];
    C.rivals(t, p).forEach(function (r) { offers.push({ price: r.price, q: r.q, e: N.dexp(U(r.price, r.q, r.R, r.b)) }); });
    var npcP = C.npc.priceMult * pr.P0;
    offers.push({ npc: true, price: npcP, q: C.npc.q, e: N.dexp(U(npcP, C.npc.q, C.npc.R, C.npc.b)) });
    var tot = 0; offers.forEach(function (o) { tot += o.e; });
    var pbar = 0, qbar = 0; offers.forEach(function (o) { o.s = o.e / tot; pbar += o.s * o.price; qbar += o.s * o.q; });
    var Q = D * N.dpow(pbar / pr.P0, -pr.eps) * (1 + C.theta * (qbar - C.qRef));
    var mine = offers[0].s * Q, npc = offers[offers.length - 1], npcA = npc.s * Q, cap = C.npc.capFrac * D;
    if (npcA > cap) mine += C.spill * (npcA - cap) * offers[0].s / (1 - npc.s);
    return Math.max(0, mine);
  }

  // ---------- plan assembly ----------
  function emptyPlan(C) {
    var price = {};
    C.terr.forEach(function (t) { price[t] = {}; C.products.forEach(function (p) { price[t][p.id] = p.P0; }); });
    return { v: 1, buy: [], cook: [], ship: [], price: price, src: 'ai', notes: '' };
  }
  function finish(C, plan, lines, summary) {
    plan.cook = plan.cook.filter(function (c) { return c.batches > 0; });
    plan.ship = plan.ship.filter(function (s) { return s.q > 0; });
    plan.buy = buyFor(C, plan.cook).buy;
    plan.notes = summary;
    var explain = lines.join('\n');
    if (RC.sim && RC.sim.plan && RC.sim.plan.repair) {
      try {
        var r = RC.sim.plan.repair(C.state, C.pid, plan);
        if (r && r.plan) {
          plan = r.plan;
          if (r.warnings && r.warnings.length) explain += '\n(Repairs: ' + r.warnings.join('; ') + ')';
        }
      } catch (e) { /* keep unrepaired plan */ }
    }
    plan.src = 'ai';
    plan.explain = explain;
    return plan;
  }
  // available to ship this week at the kitchen: stock + this week's cook (products without a tank step)
  function shippable(C, cook) {
    var a = { HC: C.stock.HC, BR: C.stock.BR };
    cook.forEach(function (c) { var p = C.prod(c.p); if (!(p.tankDays > 0)) a[c.p] += p.yield * c.batches; });
    return a;
  }
  function reduceForCash(C, cook, reserve) {
    // drop batches from the end of the cook list until the outlay fits the cash on hand
    var guard = 0;
    while (cookOutlay(C, cook) > C.cash - reserve && guard++ < 200) {
      var i = cook.length - 1; while (i >= 0 && cook[i].batches === 0) i--;
      if (i < 0) break;
      cook[i].batches--;
    }
    return cook;
  }

  // ---------- persona: Tuco, "more is more" (greedy) ----------
  function planTuco(C) {
    var plan = emptyPlan(C), lines = [], rng = rngFor(C.state, C.pid), node = C.kit.node;
    lines.push('TUCO (more is more), week ' + C.state.week + ': "Best seller first, and lots of it. More is more, ese."');
    // 1. price: 0.7 street + 0.3 list, with a little skill-0.5 noise
    C.terr.forEach(function (t) {
      C.products.forEach(function (p) {
        var noise = rng ? (rng.next() - 0.5) * 0.04 : 0;
        plan.price[t][p.id] = clampPrice(C, p.id, (0.7 * C.street(t, p.id) + 0.3 * p.P0) * (1 + noise));
      });
    });
    lines.push('Pricing: 0.7 x last week\'s street price + 0.3 x list (e.g. ' + C.terr[0] + ' HC ' + money(plan.price[C.terr[0]].HC) + '/kg, BR ' + money(plan.price[C.terr[0]].BR) + '/kg). No demand curve, just follow the street.');
    // 2. rank products by margin per stove hour (legal-sugar cost), cook each until stove, labour, tanks or cash run out
    var rank = C.products.map(function (p) {
      var avg = 0; C.terr.forEach(function (t) { avg += plan.price[t][p.id]; }); avg /= C.terr.length;
      var m = avg * kgOf(p.yield) - batchCost(C, p, C.price.SUG);
      return { p: p, perH: m / p.stoveH, avg: avg };
    }).sort(function (a, b) { return b.perH - a.perH || (a.p.id < b.p.id ? -1 : 1); });
    lines.push('Menu ranking by margin per stove hour: ' + rank.map(function (r) { return r.p.id + ' ' + money(r.perH) + '/h'; }).join(', ') + '.');
    var cook = [];
    rank.forEach(function (r) {
      if (r.perH <= 0) return;
      var p = r.p, totPot = 0;
      C.terr.forEach(function (t) { totPot += Math.max(0, C.potential[t][p.id] - C.corner[t][p.id]); });
      var ceil = Math.ceil(Math.max(0, totPot - C.stock[p.id]) / p.yield);   // "I can sell the whole market"
      var c = { k: C.kit.id, p: p.id, batches: 0 };
      cook.push(c);
      while (c.batches < ceil) { c.batches++; if (!fits(C, cook)) { c.batches--; break; } }
    });
    reduceForCash(C, cook, C.kit.fixed);
    plan.cook = cook.map(function (c) { return { k: c.k, p: c.p, batches: c.batches }; });
    var b = buyFor(C, plan.cook);
    var sugBuy = 0, smug = 0; b.buy.forEach(function (x) { if (x.item === 'SUG') { sugBuy += x.q; if (x.src === 'smugA') smug += x.q; } });
    lines.push('Cook: ' + plan.cook.map(function (c) { return c.batches + ' x ' + c.p; }).join(', ') + ' (fills the kitchen; never asks what sugar is worth). Sugar: ' +
      kgOf(sugBuy).toFixed(1) + ' kg, of which ' + kgOf(smug).toFixed(1) + ' kg from Smuggler A at ' + money(C.smugA) + '/kg.');
    // 3. ship: territories by margin minus distance cost; fair share first, then flood up to the whole market
    var avail = shippable(C, plan.cook), fair = 1 / C.nSellers;
    var shipped = {};
    rank.forEach(function (r) {
      var p = r.p;
      var order = C.terr.slice().sort(function (a, b2) {
        var ma = plan.price[a][p.id] - C.shipPerKg(node, a), mb = plan.price[b2][p.id] - C.shipPerKg(node, b2);
        return mb - ma || (a < b2 ? -1 : 1);
      });
      var q = {}; order.forEach(function (t) { q[t] = 0; });
      [fair, 1].forEach(function (frac) {
        order.forEach(function (t) {
          var want = Math.max(0, rint(C.potential[t][p.id] * frac) - C.corner[t][p.id] - q[t]);
          var x = Math.min(want, avail[p.id]);
          if (x > 0) { q[t] += x; avail[p.id] -= x; }
        });
      });
      order.forEach(function (t) { if (q[t] > 0) plan.ship.push({ from: node, to: t, p: p.id, q: q[t] }); });
      shipped[p.id] = order.filter(function (t) { return q[t] > 0; }).map(function (t) { return t + ' ' + kgOf(q[t]).toFixed(1) + 'kg'; });
    });
    lines.push('Ship (nearest money first, fair share then flood): ' + C.products.map(function (p) { return p.id + ': ' + ((shipped[p.id] || []).join(', ') || 'none'); }).join(' | ') + '.');
    lines.push('Blind spot: he never prices sugar at its shadow value and floods every market, so his corner stock and heat pile up.');
    return finish(C, plan, lines, 'Tuco greedy: ' + plan.cook.map(function (c) { return c.batches + 'x' + c.p; }).join(' '));
  }

  // ---------- persona: naive (rules of thumb) ----------
  function planNaive(C) {
    var plan = emptyPlan(C), lines = [], node = C.kit.node;
    lines.push('NAIVE crew, week ' + C.state.week + ': equal stove time per product, even split, fixed markup.');
    C.terr.forEach(function (t) {
      C.products.forEach(function (p) {
        var ing = 0; ITEMS.forEach(function (it) { ing += (p.recipe[it] || 0) * C.price[it] / 100; });
        plan.price[t][p.id] = clampPrice(C, p.id, 3.5 * ing / kgOf(p.yield));
      });
    });
    var share = C.kit.stoveH / C.products.length, cook = [];
    C.products.forEach(function (p) {
      var n = Math.floor(share / p.stoveH + 1e-9);
      if (p.tankDays > 0) n = Math.min(n, C.tankFree);
      cook.push({ k: C.kit.id, p: p.id, batches: n });
      while (cook[cook.length - 1].batches > 0 && !fits(C, cook)) cook[cook.length - 1].batches--;
    });
    reduceForCash(C, cook, C.kit.fixed);
    plan.cook = cook;
    var avail = shippable(C, cook);
    C.products.forEach(function (p) {
      var each = Math.floor(avail[p.id] / C.terr.length);
      if (each > 0) C.terr.forEach(function (t) { plan.ship.push({ from: node, to: t, p: p.id, q: each }); });
    });
    lines.push('Cook ' + cook.map(function (c) { return c.batches + ' x ' + c.p; }).join(', ') + '; price = 3.5 x ingredient cost; ship everything evenly to ' + C.terr.join(', ') + '.');
    return finish(C, plan, lines, 'Naive: ' + cook.map(function (c) { return c.batches + 'x' + c.p; }).join(' '));
  }

  // ---------- persona: optimizer ----------
  var GRID = []; (function () { for (var m = 0.6; m <= 1.6001; m += 0.05) GRID.push(Math.round(m * 100) / 100); })();

  // best split of S dag of product p over territories at chosen prices; Lagrangian on a supply multiplier lambda
  function splitSupply(C, tab, p, S) {
    function at(lam) {
      var res = { q: {}, price: {}, val: 0, tot: 0 };
      C.terr.forEach(function (t) {
        var best = null, row = tab[t][p];
        for (var g = 0; g < row.length; g++) {
          var v = (row[g].price - row[g].c - lam) * row[g].d;
          if (best === null || v > best.v + 1e-9) best = { v: v, g: g };
        }
        var cell = row[best.g], q = best.v > 0 ? cell.d : 0;
        res.price[t] = cell.price; res.q[t] = q; res.tot += q; res.val += (cell.price - cell.c) * q / 100;
      });
      return res;
    }
    var r0 = at(0);
    if (r0.tot <= S) return r0;
    var lo = 0, hi = 2 * C.prod(p).P0, best = at(hi);
    for (var it = 0; it < 30; it++) {
      var mid = (lo + hi) / 2, r = at(mid);
      if (r.tot <= S) { hi = mid; best = r; } else lo = mid;
    }
    // top up with leftover supply into the territory with the best remaining margin (prices kept)
    var left = S - best.tot;
    if (left > 0) {
      var order = C.terr.slice().sort(function (a, b) { return (best.price[b] - tab[b][p][0].c) - (best.price[a] - tab[a][p][0].c) || (a < b ? -1 : 1); });
      var cap = r0.q;
      order.forEach(function (t) {
        var x = Math.min(left, Math.max(0, cap[t] - best.q[t]));
        if (x > 0) { best.q[t] += x; best.tot += x; best.val += (best.price[t] - tab[t][p][0].c) * x / 100; left -= x; }
      });
    }
    return best;
  }

  function planOptimizer(C) {
    var plan = emptyPlan(C), lines = [], node = C.kit.node, week = C.state.week | 0;
    var endWeek = (C.persona && C.persona.endWeek) || 0, last = endWeek && week >= endWeek;
    lines.push('OPTIMIZER, week ' + week + ': best response to last week\'s public prices, exact batch search.');
    // demand tables: for every territory, product and price on the grid, expected sales (dag) net of my corner stock
    var tab = {};
    C.terr.forEach(function (t) {
      tab[t] = {};
      C.products.forEach(function (p) {
        var c = C.shipPerKg(node, t);
        tab[t][p.id] = GRID.map(function (m) {
          var price = clampPrice(C, p.id, m * p.P0);
          return { price: price, c: c, d: Math.max(0, rint(expectedSales(C, t, p.id, price)) - C.corner[t][p.id]) };
        });
      });
    });
    // next-week value of a kg cooked now but sold later (BR always; leftovers): uncapped best margin at today's tables, discounted
    function futureValue(p) {
      if (last) return { perKg: 0, cap: 0 };
      var r = splitSupply(C, tab, p, 1e12), perKg = r.tot > 0 ? r.val / kgOf(r.tot) : 0;
      return { perKg: 0.85 * perKg, cap: r.tot };
    }
    var fv = {}; C.products.forEach(function (p) { fv[p.id] = futureValue(p.id); });
    var memo = {};
    function valueOf(p, S) {
      var key = p + ':' + S; if (has(memo, key)) return memo[key];
      var r = splitSupply(C, tab, p, S);
      return (memo[key] = r);
    }
    // enumerate integer batches (2 products in M0; generic over a cartesian product)
    var maxB = C.products.map(function (p) {
      var m = Math.floor(Math.min(C.kit.stoveH / p.stoveH, C.kit.labourH / p.labourH) + 1e-9);
      return p.tankDays > 0 ? Math.min(m, C.tankFree) : m;
    });
    var best = null, idx = C.products.map(function () { return 0; });
    for (;;) {
      var cook = C.products.map(function (p, i) { return { k: C.kit.id, p: p.id, batches: idx[i] }; });
      if (fits(C, cook)) {
        var outlay = cookOutlay(C, cook);
        if (outlay <= C.cash - C.kit.fixed) {
          var obj = -outlay, avail = shippable(C, cook), parts = {};
          C.products.forEach(function (p, i) {
            var r = valueOf(p.id, avail[p.id]);                       // ship cost per kg is inside the demand table
            var later = (p.tankDays > 0 ? p.yield * idx[i] : 0) + (avail[p.id] - r.tot);
            var fut = fv[p.id].perKg * kgOf(Math.min(later, fv[p.id].cap));
            obj += r.val + fut;
            parts[p.id] = r;
          });
          if (best === null || obj > best.obj + 1e-6) best = { obj: obj, cook: cook, parts: parts };
        }
      }
      var j = 0; while (j < idx.length && idx[j] === maxB[j]) { idx[j] = 0; j++; }
      if (j === idx.length) break;
      idx[j]++;
    }
    if (!best) best = { obj: 0, cook: [], parts: {} };
    plan.cook = best.cook.filter(function (c) { return c.batches > 0; });
    C.products.forEach(function (p) {
      var r = best.parts[p.id] || valueOf(p.id, shippable(C, plan.cook)[p.id]);
      C.terr.forEach(function (t) {
        plan.price[t][p.id] = r.price[t];
        if (r.q[t] > 0) plan.ship.push({ from: node, to: t, p: p.id, q: r.q[t] });
      });
    });
    lines.push('Prices: maximise (price - marginal cost) x expected logit sales against rivals\' last prices and the street dealer; ' +
      C.terr.map(function (t) { return t + ' HC ' + money(plan.price[t].HC) + ' BR ' + money(plan.price[t].BR); }).join(', ') + '.');
    lines.push('Cook: ' + (plan.cook.map(function (c) { return c.batches + ' x ' + c.p; }).join(', ') || 'nothing') + ' (best of every integer batch mix; expected contribution ' + money(best.obj) + ').' +
      (last ? ' Final week: nothing is cooked for next week.' : ' BR cooked now is valued at next week\'s expected margin x 0.85.'));
    // cross-check with the shared models when available (keeps the AI consistent with what the player's desk solves)
    var used = crossCheck(C, plan, best, tab);
    if (used) lines.push(used);
    lines.push('Why it wins: it ships only what the market will take at a profitable price and leaves sugar unbought when its shadow value is below the smuggler price.');
    return finish(C, plan, lines, 'Optimizer: ' + plan.cook.map(function (c) { return c.batches + 'x' + c.p; }).join(' '));
  }

  // evaluate a cook fragment with the optimizer's own objective (for comparing RC.models outputs)
  function scoreCook(C, tab, cook, endWeek) {
    if (!fits(C, cook)) return null;
    var outlay = cookOutlay(C, cook);
    if (outlay > C.cash - C.kit.fixed) return null;
    var obj = -outlay, avail = shippable(C, cook);
    C.products.forEach(function (p) { obj += splitSupply(C, tab, p.id, avail[p.id]).val; });
    return obj;
  }
  function crossCheck(C, plan, best, tab) {
    var M = RC.models && RC.models.mix;
    if (!M || !M.solve) return '';
    try {
      var view = (RC.sim && RC.sim.state && RC.sim.state.view) ? RC.sim.state.view(C.state, C.pid) : C.state;
      var r = M.solve(view, plan, {});
      if (!r || r.status !== 'optimal' || !r.fragment || !r.fragment.cook) return 'Model desk mix LP: ' + (r && r.status || 'no result') + '; kept the exact search.';
      var cook = C.products.map(function (p) {
        var n = 0; r.fragment.cook.forEach(function (c) { if (c.p === p.id) n += Math.max(0, c.batches | 0); });
        return { k: C.kit.id, p: p.id, batches: n };
      });
      var s = scoreCook(C, tab, cook);
      var mine = scoreCook(C, tab, best.cook);
      return 'Model desk mix LP suggests ' + cook.map(function (c) { return c.batches + ' x ' + c.p; }).join(', ') +
        (s === null ? ' (infeasible for cash/capacity here)' : ' (scores ' + money(s) + ' vs ' + money(mine) + ' for the integer search)') + '; kept the integer search.';
    } catch (e) { return ''; }
  }

  var PERSONAS = { tuco: planTuco, max: planTuco /* legacy alias */, harlan: planTuco /* legacy alias */, greedy: planTuco, naive: planNaive, optimizer: planOptimizer };
  function style(persona) {
    if (typeof persona === 'string') return persona;
    if (persona && persona.style) return persona.style;
    if (persona && typeof persona.skill === 'number') return persona.skill > 0.7 ? 'optimizer' : (persona.skill < 0.3 ? 'naive' : 'tuco');
    return 'tuco';
  }

  function plan(state, pid, persona) {
    var s = style(persona);
    if (!has(PERSONAS, s)) throw new Error('rivals: unknown persona ' + s);
    if (!state || !state.players || !state.players[pid]) throw new Error('rivals: no player ' + pid);
    var C = context(state, pid, typeof persona === 'object' ? persona : { style: s });
    return PERSONAS[s](C);
  }

  return { plan: plan, personas: ['tuco', 'naive', 'optimizer'],
    _internal: { context: context, expectedSales: expectedSales, batchCost: batchCost, buyFor: buyFor, splitSupply: splitSupply, DEF: DEF } };
})();

if (typeof module !== 'undefined') module.exports = RC.ai.rivals;
