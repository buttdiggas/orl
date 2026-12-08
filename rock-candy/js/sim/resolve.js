/* ROCK CANDY — sim/resolve.js: the only entry point that advances a week (03 §7, 06 §3).
   PURE and deterministic: clones the state, never calls the solver, no Math.random / Date,
   only RC.core.num for exp/log. Order:
     1. per player (sorted pid): release ready tanks → repair plan → production → logistics
     2. per territory (county order) × product (catalogue order): market.clear across players + NPC
        (integer split by largest remainder), stock leaves the territory, reliability update
     3. heat accrual (parts in tenths), 4. finance (integer cents), 5. tanks advance (BR ready next week),
     6. spoilage (shelfWk ≤ 1 spoils at week end; no lot ages in M0), 7. reports, history, week++.
   Report.hindsight stays null (models/hindsight fills it in the controller); Report.shadow = {}. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.sim = RC.sim || {};
RC.sim.resolve = (function () {
  'use strict';

  var DEF_FIXED = { FREEZER: 30000, RV: 30000, BASEMENT: 90000, BAKERY: 200000 };   // cents/wk (03 §2.1)
  var DEF_VAN_FIXED = 15000;                                                          // one van owned at start (03 §2.5)

  function sortedKeys(o) { return o ? Object.keys(o).sort() : []; }
  function clone(x) { return RC.core.util.clone(x); }
  function isNum(x) { return typeof x === 'number' && isFinite(x); }

  function territories() {
    var r = RC.sim.demand.rules();
    if (r.territories && r.territories.length) return r.territories.slice();
    var ns = (RC.content.county && RC.content.county.nodes) || [], out = [];
    for (var i = 0; i < ns.length; i++) if (ns[i].territory) out.push(ns[i].id);
    return out;
  }
  function productIds() {
    var r = RC.sim.demand.rules();
    if (r.products && r.products.length) return r.products.slice();
    var ps = (RC.content.catalogue && RC.content.catalogue.products) || [], out = [];
    for (var i = 0; i < ps.length; i++) out.push(ps[i].id);
    return out;
  }
  function isProduct(id) { return !!RC.sim.demand.product(id); }

  function ensureInv(pl, node) {
    pl.inv = pl.inv || {};
    if (!pl.inv[node]) pl.inv[node] = {};
    return pl.inv[node];
  }
  function addInv(pl, node, item, q) {
    var n = ensureInv(pl, node);
    n[item] = (n[item] || 0) + q;
  }

  function kitchenNode(pl, tank) {
    var ks = pl.kitchens || [];
    if (tank && tank.node) return tank.node;
    if (tank && tank.k) for (var i = 0; i < ks.length; i++) if (ks[i].id === tank.k) return ks[i].node;
    return ks.length ? ks[0].node : 'N5';
  }

  // Move tanks with ready ≤ week into the kitchen's inventory. Returns dag released per product.
  function releaseTanks(pl, week) {
    var keep = [], rel = {}, ts = pl.tanks || [];
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i];
      if (t && t.ready <= week) {
        addInv(pl, kitchenNode(pl, t), t.p, t.qty || 0);
        rel[t.p] = (rel[t.p] || 0) + (t.qty || 0);
      } else keep.push(t);
    }
    pl.tanks = keep;
    return rel;
  }

  function emptyPlan(state, pid) {
    if (RC.sim.plan && RC.sim.plan.empty) return RC.sim.plan.empty(state, pid);
    return { v: 1, buy: [], cook: [], ship: [], price: {}, src: 'standing', notes: '' };
  }

  // Split a production result's costs into ingredients (purchases) and production (energy, packaging,
  // wages and any other variable line); fixed costs are booked by finance.
  function prodCosts(c) {
    if (isNum(c)) return { ingredients: 0, production: Math.round(c) };
    if (!c) return { ingredients: 0, production: 0 };
    var keys = sortedKeys(c), ing = isNum(c.ingredients) ? c.ingredients : 0, other = 0, any = false;
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] === 'fixed' || keys[i] === 'total' || keys[i] === 'ingredients') continue;
      if (isNum(c[keys[i]])) { other += c[keys[i]]; any = true; }
    }
    if (!any && !isNum(c.ingredients) && isNum(c.total)) other = c.total;
    return { ingredients: Math.round(ing), production: Math.round(other) };
  }

  // 03 §7 R1: market-wide smuggler caps, pro rata, rounded down to 0.1 kg (10 dag). Mutates the plans' buy lines.
  function smugglerCaps(plans, pids) {
    var r = RC.sim.demand.rules(), buy = r.buy || {}, items = sortedKeys(buy), notes = [];
    for (var a = 0; a < items.length; a++) {
      var srcs = sortedKeys(buy[items[a]]);
      for (var b = 0; b < srcs.length; b++) {
        var cap = buy[items[a]][srcs[b]].marketCapDag;
        if (!isNum(cap)) continue;
        var tot = 0, i, k, L;
        for (i = 0; i < pids.length; i++) {
          L = (plans[pids[i]].buy || []);
          for (k = 0; k < L.length; k++) if (L[k].item === items[a] && L[k].src === srcs[b]) tot += L[k].q || 0;
        }
        if (tot <= cap) continue;
        for (i = 0; i < pids.length; i++) {
          L = (plans[pids[i]].buy || []);
          for (k = 0; k < L.length; k++) if (L[k].item === items[a] && L[k].src === srcs[b]) {
            var q = Math.floor(L[k].q * cap / tot / 10) * 10;
            notes.push({ pid: pids[i], text: items[a] + ' from ' + srcs[b] + ' cut to ' + (q / 100) + ' kg (market cap, pro rata)' });
            L[k].q = q;
          }
        }
      }
    }
    return notes;
  }

  // Run production on the working state, coping with either a mutating or a delta-returning implementation.
  function runProduction(st, pid, plan) {
    var pl = st.players[pid];
    var invBefore = RC.core.canon.stringify(pl.inv || {}), tanksBefore = RC.core.canon.stringify(pl.tanks || []);
    var cashBefore = pl.cash;
    var res = RC.sim.production.run(st, pid, plan) || {};
    var invMutated = RC.core.canon.stringify(pl.inv || {}) !== invBefore;
    var tanksMutated = RC.core.canon.stringify(pl.tanks || []) !== tanksBefore;
    if (!invMutated) {
      var d = res.inv || res.invDelta || res.deltas || {};
      var nodes = sortedKeys(d);
      for (var i = 0; i < nodes.length; i++) {
        var items = sortedKeys(d[nodes[i]]);
        for (var j = 0; j < items.length; j++) if (isNum(d[nodes[i]][items[j]])) addInv(pl, nodes[i], items[j], d[nodes[i]][items[j]]);
      }
    }
    if (!tanksMutated && Array.isArray(res.tanks)) pl.tanks = clone(res.tanks);   // production returns the NEW tank list
    if (res.quality) {
      var qk = sortedKeys(res.quality);
      pl.quality = pl.quality || {};
      for (var qi = 0; qi < qk.length; qi++) if (isNum(res.quality[qk[qi]])) pl.quality[qk[qi]] = res.quality[qk[qi]];
    }
    var cashPaid = cashBefore - pl.cash;          // if production already charged cash itself
    pl.cash = cashBefore;                         // finance books every line once, below
    var pc = prodCosts(res.costs);
    if (pc.ingredients + pc.production === 0 && cashPaid > 0) pc.production = cashPaid;
    return { produced: res.produced || {}, costs: pc, warnings: res.warnings || [], heatParts: res.heatParts || null,
             plan: res.plan || null, raw: res };
  }

  function fixedCosts(st, pid) {
    if (RC.sim.finance && typeof RC.sim.finance.fixed === 'function') return RC.sim.finance.fixed(st, pid);
    var r = RC.sim.demand.rules(), pl = st.players[pid], ks = pl.kitchens || [], f = 0, i;
    for (i = 0; i < ks.length; i++) {
      var kr = (r.kitchens && r.kitchens[ks[i].kind]) || {};
      f += isNum(kr.fixed) ? kr.fixed : (DEF_FIXED[ks[i].kind] || DEF_FIXED.FREEZER);
    }
    if (Array.isArray(pl.fleet)) {
      for (i = 0; i < pl.fleet.length; i++) {
        var vr = (r.vehicles && r.vehicles[pl.fleet[i].kind]) || {};
        f += isNum(vr.fixed) ? vr.fixed : DEF_VAN_FIXED;
      }
    } else f += DEF_VAN_FIXED;                                   // 03 §2.5: one van owned at start
    return f;
  }

  function offerPrice(st, pid, plan, node, p) {
    var pr = RC.sim.demand.product(p), P0 = pr.P0, x = null;
    if (plan.price && plan.price[node] && isNum(plan.price[node][p])) x = plan.price[node][p];
    else {
      var m = st.market && st.market[node], lp = m && m.lastPrices && m.lastPrices[pid];
      if (lp && isNum(lp[p])) x = lp[p];
      else if (m && m.refPrice && isNum(m.refPrice[p])) x = m.refPrice[p];
      else x = P0;
    }
    x = Math.round(x);
    var pb = RC.sim.demand.rules().priceBounds || { lo: 0.5, hi: 2.0 };
    var lo = Math.ceil(pb.lo * P0), hi = Math.floor(pb.hi * P0);
    return x < lo ? lo : (x > hi ? hi : x);
  }

  function invTotals(pl) {
    var t = {}, nodes = sortedKeys(pl.inv);
    for (var i = 0; i < nodes.length; i++) {
      var items = sortedKeys(pl.inv[nodes[i]]);
      for (var j = 0; j < items.length; j++) t[items[j]] = (t[items[j]] || 0) + (pl.inv[nodes[i]][items[j]] || 0);
    }
    var ts = pl.tanks || [];
    for (var k = 0; k < ts.length; k++) t[ts[k].p] = (t[ts[k].p] || 0) + (ts[k].qty || 0);
    return t;
  }

  function stateHash(st) {
    if (RC.sim.state && RC.sim.state.hash) return RC.sim.state.hash(st);
    return RC.core.hash.fnv1a(RC.core.canon.stringify(st));
  }

  // Contract: week(state, plansByPid) → {state, reports:{pid:Report}, events:[], hash}
  function week(state, plansByPid) {
    var st = clone(state), plansIn = plansByPid || {};
    var w = st.week || 1, pids = sortedKeys(st.players), terr = territories(), prods = productIds();
    var ctx = {}, events = [], i, j, k;

    // ---- 1. per player: repair (all), market-wide smuggler caps, then production → logistics
    var plans = {};
    for (i = 0; i < pids.length; i++) {
      var pid = pids[i], pl = st.players[pid];
      releaseTanks(pl, w);
      var c = ctx[pid] = { warnings: [], cashBefore: pl.cash, heatBefore: pl.heat || 0, revenue: 0, sold: {}, fillNum: {}, fillDen: {} };
      c.totalsBefore = invTotals(pl);
      var plan = plansIn[pid] ? clone(plansIn[pid]) : emptyPlan(st, pid);
      if (RC.sim.plan && RC.sim.plan.repair) {
        var rep = RC.sim.plan.repair(st, pid, plan) || {};
        if (rep.plan) plan = rep.plan;
        if (rep.warnings) c.warnings = c.warnings.concat(rep.warnings);
      }
      plans[pid] = plan;
    }
    var capNotes = smugglerCaps(plans, pids);
    for (i = 0; i < capNotes.length; i++) ctx[capNotes[i].pid].warnings.push(capNotes[i].text);
    for (i = 0; i < pids.length; i++) {
      pid = pids[i]; pl = st.players[pid]; c = ctx[pid];
      var prod = runProduction(st, pid, plans[pid]);
      c.plan = prod.plan || plans[pid];
      c.produced = prod.produced; c.prodCosts = prod.costs; c.prodHeat = prod.heatParts;
      for (k = 0; k < prod.warnings.length; k++) if (c.warnings.indexOf(prod.warnings[k]) < 0) c.warnings.push(prod.warnings[k]);
      var lg = RC.sim.logistics.run(st, pid, c.plan);
      for (k = 0; k < lg.moved.length; k++) {
        var mv = lg.moved[k];
        addInv(pl, mv.from, mv.p, -mv.q);
        addInv(pl, mv.to, mv.p, mv.q);
      }
      c.transport = lg.cost; c.shipHeat = lg.heatParts.ship || 0; c.lanes = lg.lanes;
      c.warnings = c.warnings.concat(lg.warnings || []);
      c.sellHeat = 0;
    }

    // ---- 2. markets
    for (j = 0; j < terr.length; j++) {
      var node = terr[j];
      if (!st.market) st.market = {};
      if (!st.market[node]) st.market[node] = { refPrice: {}, lastPrices: {} };
      var mk = st.market[node];
      mk.lastPrices = mk.lastPrices || {};
      for (var pi = 0; pi < prods.length; pi++) {
        var p = prods[pi], offers = [];
        if (RC.sim.demand.potential(st, node, p, w) <= 0) continue;
        for (i = 0; i < pids.length; i++) {
          var q0 = (st.players[pids[i]].inv && st.players[pids[i]].inv[node] && st.players[pids[i]].inv[node][p]) || 0;
          if (q0 <= 0) continue;
          var P = st.players[pids[i]];
          offers.push({ pid: pids[i], q: q0, price: offerPrice(st, pids[i], ctx[pids[i]].plan, node, p),
                        quality: (P.quality && isNum(P.quality[p])) ? P.quality[p] : 700,
                        rep: (P.rep && isNum(P.rep[node])) ? P.rep[node] : 900,
                        brand: (P.brand && isNum(P.brand[node])) ? P.brand[node] : 0 });
        }
        var det = RC.sim.market.detail(st, node, p, offers, w);
        var pub = [];
        for (k = 0; k < det.rows.length; k++) {
          var r = det.rows[k];
          pub.push({ pid: r.pid, price: r.price, quality: r.quality, share: r.share, sold: r.sold, demand: r.demand, offered: r.offered });
          if (r.npc) continue;
          var pc = ctx[r.pid], pp = st.players[r.pid];
          pp.inv[node][p] -= r.sold;
          pc.revenue += r.revenue;
          if (!pc.sold[node]) pc.sold[node] = {};
          pc.sold[node][p] = { q: r.sold, price: r.price, share: r.share, demand: r.demand, revenue: r.revenue };
          pc.fillNum[node] = (pc.fillNum[node] || 0) + r.sold;
          pc.fillDen[node] = (pc.fillDen[node] || 0) + r.share * det.Q;
          pc.sellHeat += RC.sim.heat.sellRaw(node, p, r.sold);
          if (!mk.lastPrices[r.pid]) mk.lastPrices[r.pid] = {};
          mk.lastPrices[r.pid][p] = r.price;
        }
        events.push({ type: 'market', week: w, node: node, p: p, potential: det.potential, Q: det.Qdag,
                      Pbar: Math.round(det.Pbar), npcCap: det.npcCap, rows: pub });
      }
      // reliability and brand updates (03 §4.6). fill = Σ sold / Σ s·Q over the products offered here.
      var MR = RC.sim.demand.rules().market || {}, rel = MR.reliability || { keep: 0.7, fill: 0.3 };
      var br = MR.brand || { up: 0.15, upFill: 0.8, down: 0.30, max: 1.2 };
      for (i = 0; i < pids.length; i++) {
        var cc = ctx[pids[i]], PL = st.players[pids[i]];
        var offered = node in cc.fillDen;
        if (offered) {
          var fill = cc.fillDen[node] > 1e-9 ? Math.min(1, cc.fillNum[node] / cc.fillDen[node]) : 1;
          PL.rep = PL.rep || {};
          var R0 = isNum(PL.rep[node]) ? PL.rep[node] : 900;
          PL.rep[node] = Math.round(rel.keep * R0 + rel.fill * 1000 * fill);
          if (PL.brand && fill >= br.upFill) {
            PL.brand[node] = Math.min(Math.round(br.max * 1000), (PL.brand[node] || 0) + Math.round(br.up * 1000));
          }
        } else if (PL.brand && isNum(PL.brand[node])) {
          PL.brand[node] = Math.max(0, PL.brand[node] - Math.round(br.down * 1000));
        }
      }
    }

    // ---- 3–7. heat, finance, tanks, spoilage, report
    var reports = {};
    for (i = 0; i < pids.length; i++) {
      var id = pids[i], X = ctx[id], Pl = st.players[id];
      var corner = 0;
      for (j = 0; j < terr.length; j++) {
        var ci = Pl.inv && Pl.inv[terr[j]];
        if (ci) for (k = 0; k < prods.length; k++) corner += ci[prods[k]] > 0 ? ci[prods[k]] : 0;
      }
      var ph = X.prodHeat || {};
      var parts = { cook: isNum(ph.cook) ? ph.cook : Math.round(RC.sim.heat.purchaseRaw(X.plan)), ship: Math.round(X.shipHeat),
                    sell: Math.round(X.sellHeat + RC.sim.heat.cornerRaw(corner)),
                    facility: isNum(ph.facility) ? Math.round(ph.facility) : Math.round(RC.sim.heat.facilityRaw(st, id)) };
      Pl.heat = RC.sim.heat.accrue(st, id, parts);

      // finance (03 §7 R5): every line in integer cents, booked once
      var F = RC.sim.finance || {};
      var ingredients = X.prodCosts.ingredients, production = X.prodCosts.production, fixed = fixedCosts(st, id);
      var interest = (typeof F.interest === 'function') ? F.interest(st, id) : 0;
      var lines = { revenue: X.revenue, ingredients: ingredients, production: production, transport: X.transport,
                    fixed: fixed, interest: interest };
      var cash = X.cashBefore + X.revenue - ingredients - production - X.transport - fixed - interest;
      var other = 0;
      if (typeof F.settle === 'function') {
        var fc = F.settle(st, id, lines);
        if (isNum(fc)) { other = cash - Math.round(fc); cash = Math.round(fc); }
      }
      Pl.cash = cash;

      releaseTanks(Pl, w + 1);                                 // BR cooked this week is sellable next week

      var spoiled = {};
      var nodes = sortedKeys(Pl.inv);
      for (k = 0; k < nodes.length; k++) {
        for (var q = 0; q < prods.length; q++) {
          var pr = RC.sim.demand.product(prods[q]), have = Pl.inv[nodes[k]][prods[q]] || 0;
          if (have > 0 && pr && isNum(pr.shelfWk) && pr.shelfWk <= 1) {
            spoiled[prods[q]] = (spoiled[prods[q]] || 0) + have;
            Pl.inv[nodes[k]][prods[q]] = 0;
          }
        }
      }

      var unsold = {};
      for (j = 0; j < terr.length; j++) {
        var inv = Pl.inv && Pl.inv[terr[j]];
        if (!inv) continue;
        for (q = 0; q < prods.length; q++) if ((inv[prods[q]] || 0) > 0) {
          if (!unsold[terr[j]]) unsold[terr[j]] = {};
          unsold[terr[j]][prods[q]] = inv[prods[q]];
        }
      }
      // Contract shape: total = ingredients + fixed + transport. `ingredients` carries every variable
      // production cost (purchases + energy/packaging/wages); `fixed` carries fixed costs + loan interest.
      // The finer split is in costs.detail.
      var costs = { ingredients: ingredients + production, fixed: fixed + interest + other, transport: X.transport,
                    detail: { purchases: ingredients, production: production, fixed: fixed, interest: interest, other: other } };
      costs.total = costs.ingredients + costs.fixed + costs.transport;
      var produced = { HC: X.produced.HC || 0, BR: X.produced.BR || 0, SYR: X.produced.SYR || 0 };
      reports[id] = {
        week: w, pid: id, revenue: X.revenue, costs: costs, profit: X.revenue - costs.total, cashAfter: cash,
        sold: X.sold, unsold: unsold, produced: produced, spoiled: spoiled,
        heat: { before: X.heatBefore, after: Pl.heat, parts: parts },
        transport: { lanes: X.lanes },
        decisions: { plan: X.plan }, hindsight: null, shadow: {}, warnings: X.warnings
      };
    }

    st.history = st.history || [];
    st.history.push({ week: w, reports: reports, events: events });
    st.week = w + 1;
    return { state: st, reports: reports, events: events, hash: stateHash(st) };
  }

  return { week: week, invTotals: invTotals };
})();
if (typeof module !== 'undefined') module.exports = RC.sim.resolve;
