/* ROCK CANDY — sim/market.js: market clearing for one (territory, product), 03 §4.2–4.5.
   Logit shares incl. the street-dealer NPC and a reliability term (master §9.5):
     U_k = −β·ln(π_k/P0) + γ·(q_k − 0.75) + ρ·(R_k − 0.9) + b_k          ρ = 2.0
     s_k = exp(U_k) / Σ exp(U)
   Market size (constant elasticity on the share-weighted price and quality):
     Q = D0·S·E · (P̄/P0)^(−ε) · (1 + θ·(q̄ − 0.75))                      θ = 0.5
   Allocation A_k = s_k·Q, stock limits with spill-over λ_s = 0.6 (≤ 5 passes), then an exact
   integer split (largest remainder) in dag, never above a seller's stock. Revenue in cents.
   Only RC.core.num.dexp/dlog are used. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.sim = RC.sim || {};
RC.sim.market = (function () {
  'use strict';

  var DEF = { rho: 2.0, theta: 0.5, lambdaS: 0.6, qRef: 0.75, rRef: 0.9, passes: 5,
              npc: { priceMul: 1.10, q: 0.55, R: 1.0, b: 0.8, capFrac: 0.25 } };

  function pick(obj, keys, d) {
    for (var i = 0; i < keys.length; i++) {
      var path = keys[i].split('.'), o = obj;
      for (var j = 0; j < path.length && o != null; j++) o = o[path[j]];
      if (typeof o === 'number' && isFinite(o)) return o;
    }
    return d;
  }

  // per-mille → fraction when the rules store a quality/reliability as an int (750) rather than 0.75
  function frac(x, limit) { return (typeof x === 'number' && x > limit) ? x / 1000 : x; }

  // Market parameters from RC.sim.rules (market.*; q/rep in per mille there), else 03 defaults.
  function params() {
    var r = RC.sim.demand.rules();
    return {
      rho: pick(r, ['market.rho', 'rho'], DEF.rho),
      theta: pick(r, ['market.theta', 'theta'], DEF.theta),
      lambdaS: pick(r, ['market.lambdaS', 'lambdaS'], DEF.lambdaS),
      qRef: frac(pick(r, ['market.qRef', 'qRef'], DEF.qRef), 1.5),
      rRef: frac(pick(r, ['market.rRef', 'rRef'], DEF.rRef), 1.5),
      passes: pick(r, ['market.maxPasses'], DEF.passes),
      npcPriceMul: pick(r, ['market.npc.priceFrac', 'market.npc.priceMul', 'npc.priceMul'], DEF.npc.priceMul),
      npcQ: frac(pick(r, ['market.npc.q', 'npc.q'], DEF.npc.q), 1.5),
      npcR: frac(pick(r, ['market.npc.rep', 'market.npc.R', 'npc.R'], DEF.npc.R), 1.5),
      npcB: frac(pick(r, ['market.npc.brand', 'market.npc.b', 'npc.b'], DEF.npc.b), 2.5),
      npcCapFrac: pick(r, ['market.npc.capFrac', 'npc.capFrac'], DEF.npc.capFrac)
    };
  }

  function productParams(p) {
    var pr = RC.sim.demand.product(p);
    if (!pr) throw new Error('market: unknown product ' + p);
    return { P0: pr.P0, eps: pr.eps, beta: pr.beta, gamma: pr.gamma };
  }

  // Utility of one offer. price & P0 in cents/kg; quality, R, b as fractions.
  function utility(pp, prm, price, q, R, b) {
    return -pp.beta * RC.core.num.dlog(price / pp.P0) + pp.gamma * (q - prm.qRef) + prm.rho * (R - prm.rRef) + b;
  }

  // Shares for a list of sellers [{price,q,R,b}] (fractions); returns s[] summing to 1.
  function shares(pp, prm, sellers) {
    var e = [], tot = 0, i, umax = -Infinity, u = [];
    for (i = 0; i < sellers.length; i++) {
      u[i] = utility(pp, prm, sellers[i].price, sellers[i].q, sellers[i].R, sellers[i].b);
      if (u[i] > umax) umax = u[i];
    }
    for (i = 0; i < sellers.length; i++) { e[i] = RC.core.num.dexp(u[i] - umax); tot += e[i]; }
    var s = [];
    for (i = 0; i < sellers.length; i++) s[i] = e[i] / tot;
    return { s: s, u: u };
  }

  // Full clearing with all intermediate numbers (used by reports, hindsight, the post-mortem tooltips).
  // offers: [{pid, q(dag), price(cents/kg), quality(per-mille), rep(per-mille reliability), brand?(per-mille)}]
  function detail(state, j, p, offers, week) {
    var prm = params(), pp = productParams(p), num = RC.core.num;
    var wk = (typeof week === 'number') ? week : (state && state.week) || 1;
    var pot = RC.sim.demand.potentialRaw(state, j, p, wk);
    var npcCap = Math.floor(prm.npcCapFrac * pot);
    var sellers = [], i, k;
    var list = (offers || []).filter(function (o) { return o && o.q > 0 && o.price > 0; });
    list.sort(function (a, b) { return a.pid < b.pid ? -1 : a.pid > b.pid ? 1 : 0; });
    for (i = 0; i < list.length; i++) {
      var o = list[i];
      sellers.push({ pid: o.pid, x: Math.floor(o.q), price: o.price,
                     q: (typeof o.quality === 'number' ? o.quality : 700) / 1000,
                     R: (typeof o.rep === 'number' ? o.rep : 900) / 1000,
                     b: (typeof o.brand === 'number' ? o.brand : 0) / 1000 });
    }
    sellers.push({ pid: 'npc', x: npcCap, price: Math.round(prm.npcPriceMul * pp.P0), q: prm.npcQ, R: prm.npcR, b: prm.npcB, npc: true });
    var n = sellers.length;
    var sh = shares(pp, prm, sellers), s = sh.s;
    var Pbar = 0, qbar = 0;
    for (k = 0; k < n; k++) { Pbar += s[k] * sellers[k].price; qbar += s[k] * sellers[k].q; }
    var Q = pot > 0 ? pot * num.dexp(-pp.eps * num.dlog(Pbar / pp.P0)) * (1 + prm.theta * (qbar - prm.qRef)) : 0;
    if (Q < 0) Q = 0;
    // 03 §4.5 spill-over
    var A = [], capped = [];
    for (k = 0; k < n; k++) { A[k] = s[k] * Q; capped[k] = false; }
    for (var pass = 0; pass < prm.passes; pass++) {
      var excess = 0, any = false;
      for (k = 0; k < n; k++) {
        if (A[k] > sellers[k].x) { excess += A[k] - sellers[k].x; A[k] = sellers[k].x; capped[k] = true; any = true; }
      }
      if (!any) break;
      var sF = 0;
      for (k = 0; k < n; k++) if (!capped[k]) sF += s[k];
      if (sF <= 0 || excess < 1) break;                           // 1 dag = 0.01 kg
      for (k = 0; k < n; k++) if (!capped[k]) A[k] += prm.lambdaS * excess * s[k] / sF;
    }
    for (k = 0; k < n; k++) if (A[k] > sellers[k].x) A[k] = sellers[k].x;   // after the last pass
    // exact integer split in dag
    var totA = 0, keys = [];
    for (k = 0; k < n; k++) { totA += A[k]; keys.push(sellers[k].pid); }
    var parts = num.roundLargestRemainder(A, Math.round(totA), keys);
    var rows = [];
    for (k = 0; k < n; k++) {
      var sold = Math.max(0, Math.min(parts[k] || 0, sellers[k].x));
      var dem = s[k] * Q;
      rows.push({ pid: sellers[k].pid, sold: sold, revenue: Math.round(sold * sellers[k].price / 100),
                  share: s[k], demand: Math.round(dem), fill: dem > 1e-9 ? Math.min(1, sold / dem) : 1,
                  price: sellers[k].price, quality: Math.round(sellers[k].q * 1000), offered: sellers[k].x,
                  utility: sh.u[k], npc: !!sellers[k].npc });
    }
    return { node: j, p: p, week: wk, potential: Math.round(pot), Q: Q, Qdag: Math.round(Q), Pbar: Pbar, qbar: qbar,
             npcCap: npcCap, rows: rows, params: prm };
  }

  // Contract: clear(state, node, p, offers) → [{pid, sold(dag), revenue(cents), share}] (players only; extra
  // fields demand(dag), fill, price are informational).
  function clear(state, j, p, offers, week) {
    var d = detail(state, j, p, offers, week), out = [];
    for (var i = 0; i < d.rows.length; i++) {
      var r = d.rows[i];
      if (r.npc) continue;
      out.push({ pid: r.pid, sold: r.sold, revenue: r.revenue, share: r.share, demand: r.demand, fill: r.fill, price: r.price });
    }
    return out;
  }

  return { clear: clear, detail: detail, shares: shares, utility: utility, params: params };
})();
if (typeof module !== 'undefined') module.exports = RC.sim.market;
