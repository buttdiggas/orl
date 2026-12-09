/* ROCK CANDY — sim/logistics.js: execute a player's shipments (03 §2.3, §3.1, §8.1).
   Each ship line moves q dag of p along the shortest-km road path (county arcs, Dijkstra, ties by
   arc order). Lines from the hub N11 run after the other lines (pass-through in M0). Quantities are
   clipped to the stock available at `from` at that moment. Lines are grouped per lane (from,to);
   M0 freight is proportional (rules.freight): a lane costs  q_kg × c_ij  with  c_ij = round(rate × road km) cents/kg
   (rate = 10 ¢ per kg-km), the same c_ij the transport tableau shows. A lane still needs ceil(q / vanCap)
   out-and-back van runs, which drive the map animation and the heat:
     run heat   = Σ loaded arcs h_a · vm_v           (outbound leg only; vm_van = 1.0; county arc heat is in tenths)
   runCost() (2·km·$0.80 + 2·(min/60)·$25 per run) is kept for M1's fixed-charge lesson and is not charged in M0.
     intra-node = 5 km, 10 min, heat 0.5 (5 tenths)
   Pure: does not mutate state; resolve applies `moved`. Heat parts are in tenths (state units). */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.sim = RC.sim || {};
RC.sim.logistics = (function () {
  'use strict';

  var DEF = { centsPerKgKm: 10, vanCapDag: 30000, centsPerKm: 80, driverCentsPerH: 2500, vm: 1.0, hub: 'N11',
              local: { km: 5, min: 10, heat: 5 } };      // heat in tenths

  function params() {
    var r = RC.sim.demand.rules(), vs = r.vehicles || {}, v = vs.VAN || vs.van || {}, lc = r.local || {};
    function num(x, d) { return (typeof x === 'number' && isFinite(x)) ? x : d; }
    return {
      vanCapDag: num(v.capDag, DEF.vanCapDag),
      centsPerKm: num(v.perKm, DEF.centsPerKm),
      driverCentsPerH: num(r.driverPerH, DEF.driverCentsPerH),
      vm: num(v.heatMul, DEF.vm),
      hub: (typeof r.hub === 'string') ? r.hub : DEF.hub,
      local: { km: num(lc.km, DEF.local.km), min: (lc.km && lc.kmh) ? lc.km / lc.kmh * 60 : DEF.local.min, heat: num(lc.heat, DEF.local.heat) },
      centsPerKgKm: num(r.freight && r.freight.centsPerKgKm, DEF.centsPerKgKm)
    };
  }

  var pathCache = {};

  // Shortest-km path a→b over county.arcs: {km, min, heat(tenths), arcs:[index]}.
  function path(a, b) {
    if (a === b) { var L = params().local; return { km: L.km, min: L.min, heat: L.heat, arcs: [], local: true }; }
    var key = a + '|' + b;
    if (pathCache[key]) return pathCache[key];
    var county = RC.content.county, arcs = county.arcs || [], nodes = county.nodes || [];
    var dist = {}, prev = {}, done = {}, i;
    for (i = 0; i < nodes.length; i++) dist[nodes[i].id] = Infinity;
    dist[a] = 0;
    for (;;) {
      var u = null;
      for (i = 0; i < nodes.length; i++) {
        var id = nodes[i].id;
        if (!done[id] && dist[id] < Infinity && (u === null || dist[id] < dist[u])) u = id;
      }
      if (u === null || u === b) break;
      done[u] = true;
      for (i = 0; i < arcs.length; i++) {
        var ar = arcs[i], v = ar.a === u ? ar.b : (ar.b === u ? ar.a : null);
        if (v === null || done[v]) continue;
        if (dist[u] + ar.km < dist[v]) { dist[v] = dist[u] + ar.km; prev[v] = i; }
      }
    }
    if (!(dist[b] < Infinity)) return null;
    var res = { km: 0, min: 0, heat: 0, arcs: [] }, cur = b;
    while (cur !== a) {
      var ai = prev[cur], arc = arcs[ai];
      res.arcs.unshift(ai);
      res.km += arc.km; res.min += (arc.min || 0); res.heat += (arc.heat || 0);
      cur = arc.a === cur ? arc.b : arc.a;
    }
    // prefer the precomputed integer distance table if present
    if (county.dist && typeof county.dist[key] === 'number') res.km = county.dist[key];
    pathCache[key] = res;
    return res;
  }

  // Freight per kg on the relation a→b, integer cents/kg: c_ij = round(rate × road km). The ONLY transport price in M0:
  // the tableau, the Professor, the hindsight and the books all read it from here.
  function costPerKg(a, b, prm) {
    prm = prm || params();
    var pa = path(a, b);
    return pa ? Math.round(prm.centsPerKgKm * pa.km) : null;
  }
  // cents for q dag on a→b
  function laneCost(a, b, q, prm) { var c = costPerKg(a, b, prm); return c === null ? 0 : Math.round(q * c / 100); }

  function runCost(pa, prm) {
    return Math.round(2 * pa.km * prm.centsPerKm + 2 * pa.min * prm.driverCentsPerH / 60);
  }

  // Contract: run(state, pid, plan) → {moved, cost(cents), heatParts:{ship}}
  function run(state, pid, plan) {
    var prm = params(), pl = state.players[pid], warnings = [];
    var avail = {};                                    // node|p → dag, lazily seeded from inventory
    function get(node, p) {
      var k = node + '|' + p;
      if (!(k in avail)) avail[k] = (pl.inv && pl.inv[node] && pl.inv[node][p]) || 0;
      return avail[k];
    }
    var lines = (plan && plan.ship) || [], ordered = [], i;
    for (i = 0; i < lines.length; i++) if (lines[i] && lines[i].from !== prm.hub) ordered.push(lines[i]);
    for (i = 0; i < lines.length; i++) if (lines[i] && lines[i].from === prm.hub) ordered.push(lines[i]);
    var moved = [], lanes = [], laneIdx = {};
    for (i = 0; i < ordered.length; i++) {
      var L = ordered[i], q = Math.floor(+L.q || 0);
      if (q <= 0) continue;
      var pa = path(L.from, L.to);
      if (!pa) { warnings.push('no road ' + L.from + '→' + L.to); continue; }
      var have = get(L.from, L.p);
      if (q > have) { warnings.push('ship ' + L.p + ' ' + L.from + '→' + L.to + ' clipped to stock'); q = have; }
      if (q <= 0) continue;
      avail[L.from + '|' + L.p] = have - q;
      avail[L.to + '|' + L.p] = get(L.to, L.p) + q;
      moved.push({ from: L.from, to: L.to, p: L.p, q: q });
      var lk = L.from + '|' + L.to;
      if (!(lk in laneIdx)) { laneIdx[lk] = lanes.length; lanes.push({ from: L.from, to: L.to, q: 0 }); }
      lanes[laneIdx[lk]].q += q;
    }
    var cost = 0, heat = 0;
    for (i = 0; i < lanes.length; i++) {
      var ln = lanes[i], p2 = path(ln.from, ln.to);
      ln.runs = Math.ceil(ln.q / prm.vanCapDag);
      ln.km = p2.km; ln.min = p2.min;
      ln.cpk = Math.round(prm.centsPerKgKm * p2.km);       // cents per kg on this relation (= tableau c_ij)
      ln.cost = Math.round(ln.q * ln.cpk / 100);
      ln.heat = ln.runs * p2.heat * prm.vm;
      cost += ln.cost; heat += ln.heat;
    }
    return { moved: moved, cost: cost, heatParts: { ship: Math.round(heat) }, lanes: lanes, warnings: warnings };
  }

  return { run: run, path: path, runCost: runCost, costPerKg: costPerKg, laneCost: laneCost, params: params };
})();
if (typeof module !== 'undefined') module.exports = RC.sim.logistics;
