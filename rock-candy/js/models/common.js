/* ROCK CANDY — models/common.js
   Shared shape for every OR model (06_tech §2 models/):
     M.build(view, plan, opts)  -> {problem, map, meta}     solver-format instance + decode map
     M.solve(view, plan, opts)  -> {status, fragment, obj, duals, ...}
     M.decode(x, map)           -> Fragment
     M.prelude(view, plan)      -> one-line GAMS data (06_tech §1.5)
     M.explain(result)          -> {shadowPrices:[{name,value,meaning}], binding:[], slack:[]}
   This file holds: the solver lookup, a tiny named LP builder, the context normaliser
   (PlayerView | State -> the numbers a model needs, with 03_simulation defaults when the
   content/rules files are missing), a generic Hitchcock solver and money formatting.
   Units inside LPs: kg, hours, batches, cents. Fragments leave in dag (10 g) and cents. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.models = RC.models || {};
RC.models.common = (function () {
  var P_IDS = ['HC', 'BR'];
  var ING = ['SUG', 'CS', 'FC'];
  var SRC_ORDER = ['legal', 'grocery', 'smugA', 'smugB'];

  // 03_simulation numbers, M0 subset. Used only where content/rules/view do not say otherwise.
  var DEFAULTS = {
    products: {
      HC: { id: 'HC', name: 'Hard candy', recipe: { SUG: 1000, CS: 400, FC: 6 }, stoveH: 1.5, labourH: 2, tankDays: 0, yield: 1250, P0: 3200, eps: 1.6, syr: 0 },
      BR: { id: 'BR', name: 'Blue rock candy', recipe: { SUG: 2000, CS: 0, FC: 2 }, stoveH: 2, labourH: 1, tankDays: 7, yield: 1200, P0: 9500, eps: 1.3, syr: 600 }
    },
    // cents per kg, caps in dag (Infinity = unlimited)
    sources: {
      SUG: [{ src: 'legal', price: 300, cap: 4000 }, { src: 'smugA', price: 550, cap: 80000 }],
      CS: [{ src: 'grocery', price: 220, cap: 6000 }],   // 03 black-market CS ($4) has no Plan src id in M0
      FC: [{ src: 'grocery', price: 4500, cap: Infinity }]
    },
    kitchen: { id: 'K1', kind: 'FREEZER', node: 'N5', stoveH: 30, labourH: 40, tanks: 2 },
    hub: 'N11',
    territories: ['N1', 'N3', 'N4', 'N12'],
    base: { N1: { HC: 80, BR: 30 }, N3: { HC: 40, BR: 24 }, N4: { HC: 70, BR: 16 }, N12: { HC: 60, BR: 10 } }, // kg/wk
    centsPerKgKm: 10,      // M0 proportional freight (rules.freight.centsPerKgKm), fallback only
    carryShare: 0.6,       // [TUNE] value of a kg of BR put in a tank (sold next week), as a share of P0 (hindsight yardstick)
    shareGuess: 0.5,       // own share of a cell's potential when no forecast/ladder is published
    arcs: [['N1','N2',30],['N1','N11',22],['N1','N12',25],['N1','N6',27],['N1','N10',38],['N2','N3',36],['N2','N10',31],
      ['N2','N12',34],['N3','N12',22],['N3','N4',36],['N4','N12',25],['N4','N11',31],['N4','N5',27],['N5','N11',25],
      ['N5','N8',42],['N8','N11',34],['N8','N6',32],['N6','N11',36],['N6','N7',30],['N7','N10',25],['N7','N9',36],
      ['N9','N10',22],['N9','N2',44],['N6','N10',36]]
  };

  // ---------- solver lookup (fork at js/or/solver.js; node fallback to the CONSTRAINED original) ----------
  var _solver = null;
  function solver() {
    if (RC.or && RC.or.solver && RC.or.solver.solveLP) return RC.or.solver;
    if (_solver) return _solver;
    if (typeof require !== 'undefined') {
      try { _solver = require('../or/solver.js'); if (_solver && _solver.solveLP) return _solver; } catch (e) { _solver = null; }
      try { _solver = require('../../../game/js/solver.js'); if (_solver && _solver.solveLP) return _solver; } catch (e2) { _solver = null; }
    }
    if (typeof ORSolver !== 'undefined') return ORSolver; // eslint-disable-line no-undef
    throw new Error('models: no LP solver available (RC.or.solver)');
  }

  // ---------- named LP builder ----------
  function lp(sense) {
    var B = { sense: sense || 'max', names: [], idx: {}, c: [], lb: [], ub: [], int: [], rows: [] };
    B.v = function (name, cost, lb, ub, isInt) {
      if (B.idx[name] !== undefined) return B.idx[name];
      B.idx[name] = B.names.length; B.names.push(name);
      B.c.push(cost || 0); B.lb.push(lb === undefined ? 0 : lb); B.ub.push(ub === undefined ? Infinity : ub); B.int.push(!!isInt);
      return B.idx[name];
    };
    B.has = function (name) { return B.idx[name] !== undefined; };
    // coefs: [[varName, coef], ...] (array keeps the order deterministic)
    B.row = function (name, coefs, op, rhs) { B.rows.push({ name: name, coefs: coefs, op: op, rhs: rhs }); return B.rows.length - 1; };
    B.fix = function (name, val) { var j = B.idx[name]; if (j !== undefined) { B.lb[j] = val; B.ub[j] = val; } };
    B.problem = function (withInt) {
      var n = B.names.length, A = [], ops = [], b = [];
      B.rows.forEach(function (r) {
        var a = new Array(n).fill(0);
        r.coefs.forEach(function (t) { var j = B.idx[t[0]]; if (j !== undefined) a[j] += t[1]; });
        A.push(a); ops.push(r.op); b.push(r.rhs);
      });
      var p = { sense: B.sense, c: B.c.slice(), A: A, ops: ops, b: b, lb: B.lb.slice(), ub: B.ub.slice() };
      if (withInt) p.int = B.int.slice();
      return p;
    };
    B.map = function () { return { vars: B.names.slice(), rows: B.rows.map(function (r) { return r.name; }) }; };
    return B;
  }
  // value of every named variable, and slack of every row, from a solution vector
  function byName(map, x) { var o = {}; map.vars.forEach(function (n, j) { o[n] = x ? x[j] : 0; }); return o; }
  function rowSlack(problem, x) {
    return problem.A.map(function (a, i) {
      var s = 0; for (var j = 0; j < a.length; j++) s += a[j] * x[j];
      return problem.ops[i] === '>=' ? s - problem.b[i] : problem.b[i] - s;
    });
  }

  // ---------- context: view|state -> model data ----------
  function M2(v) { return Math.round(v * 100) / 100; }
  function num(v, d) { return (typeof v === 'number' && isFinite(v)) ? v : d; }
  function rules() { try { return (RC.sim && RC.sim.rules && RC.sim.rules.get) ? (RC.sim.rules.get(1) || {}) : {}; } catch (e) { return {}; } }
  function findById(arr, id) { if (!arr) return null; for (var i = 0; i < arr.length; i++) if (arr[i] && arr[i].id === id) return arr[i]; return null; }

  function floydDist(arcs) {
    var nodes = []; for (var i = 1; i <= 12; i++) nodes.push('N' + i);
    var d = {}; nodes.forEach(function (a) { nodes.forEach(function (b) { d[a + '|' + b] = a === b ? 0 : Infinity; }); });
    arcs.forEach(function (r) { var a = r[0] || r.a, b = r[1] || r.b, km = num(r[2], r.km);
      if (km < d[a + '|' + b]) { d[a + '|' + b] = km; d[b + '|' + a] = km; } });
    nodes.forEach(function (k) { nodes.forEach(function (a) { nodes.forEach(function (b) {
      var v = d[a + '|' + k] + d[k + '|' + b]; if (v < d[a + '|' + b]) d[a + '|' + b] = v; }); }); });
    return d;
  }

  function findPlayer(view, pid) {
    if (!view) return { pid: pid || 'p0', me: {} };
    if (view.players && pid && view.players[pid]) return { pid: pid, me: view.players[pid] };
    if (view.players && view.pid && view.players[view.pid]) return { pid: view.pid, me: view.players[view.pid] };
    var me = view.me || view.player || view.self || view.own;
    if (me) return { pid: pid || view.pid || me.pid || me.id || 'p0', me: me };
    if (view.players && view.players.p0) return { pid: 'p0', me: view.players.p0 };
    return { pid: pid || view.pid || 'p0', me: view };
  }

  /* ctx(view, opts): normalised model data.
     opts.pid picks the player when a full State is passed; opts.ctx = partial overrides (tests, what-ifs). */
  function ctx(view, opts) {
    opts = opts || {};
    var R = rules(), cat = (RC.content && RC.content.catalogue) || {}, county = (RC.content && RC.content.county) || {};
    var fp = findPlayer(view, opts.pid), me = fp.me || {};
    var c = { pid: fp.pid, week: num(view && view.week, 1), P: P_IDS.slice(), ING: ING.slice(), approx: [] , view: view, me: me };
    // products (catalogue rows; 03 defaults)
    c.prod = {};
    var eS = num(R.energyPerStoveH, 600), eL = num(R.wagePerLabourH, 2500);
    P_IDS.forEach(function (p) {
      var d = DEFAULTS.products[p], k = findById(cat.products, p) || {}, rec = k.recipe || {};
      var pr = c.prod[p] = { id: p, name: k.name || d.name,
        recipe: { SUG: num(rec.SUG, d.recipe.SUG), CS: num(rec.CS, d.recipe.CS), FC: num(rec.FC, d.recipe.FC) },
        stoveH: num(k.stoveH, d.stoveH), labourH: num(k.labourH, d.labourH), yield: num(k.yield, d.yield),
        P0: num(k.P0, d.P0), eps: num(k.eps, d.eps), tank: num(k.tankDays, d.tankDays) > 0,
        syr: k.byproduct ? num(k.byproduct.qty, 0) : (k.id ? 0 : d.syr) };   // dag SYR by-product per batch (§10.3)
      // operating cost per batch, cents: energy + packaging + wages (same rounding as sim/state.batchCost)
      var pack = num(R.packPerKg && R.packPerKg[p], num(k.pack, 50));
      pr.opc = Math.round(eS * pr.stoveH) + Math.round(pack * pr.yield / 100) + Math.round(eL * pr.labourH);
    });
    // ingredient sources: rules.buy[item][src] = {price cents/kg, capDag|null}; 03 defaults otherwise
    c.src = {};
    ING.forEach(function (r) {
      var rb = R.buy && R.buy[r], list;
      if (rb) {
        list = Object.keys(rb).sort(function (x, y) { return SRC_ORDER.indexOf(x) - SRC_ORDER.indexOf(y) || (x < y ? -1 : 1); }).map(function (sid) {
          var s = rb[sid] || {}; return { src: sid, price: num(s.price, Infinity), cap: typeof s.capDag === 'number' ? s.capDag : Infinity };
        });
      } else list = DEFAULTS.sources[r].map(function (s) { return { src: s.src, price: s.price, cap: s.cap }; });
      c.src[r] = list.filter(function (l) { return isFinite(l.price); });
    });
    // kitchen
    var kk = (me.kitchens && me.kitchens[0]) || {}, kd = DEFAULTS.kitchen, kstats = (R.kitchens && R.kitchens[kk.kind || kd.kind]) || {};
    c.kitchen = { id: kk.id || kd.id, node: kk.node || kd.node, stoveH: num(kk.stoveH, num(kstats.stoveH, kd.stoveH)),
      labourH: num(kk.labourH, num(kstats.labourH, kd.labourH)), tanks: num(kk.tanks, num(kstats.tanks, kd.tanks)) };
    var busy = 0; (me.tanks || []).forEach(function (t) { if (t && num(t.ready, 0) > c.week) busy++; });
    c.tanksFree = Math.max(0, c.kitchen.tanks - busy);
    c.tankPending = {}; P_IDS.forEach(function (p) { c.tankPending[p] = 0; });
    (me.tanks || []).forEach(function (t) { if (t && c.tankPending[t.p] !== undefined && num(t.ready, 0) > c.week) c.tankPending[t.p] += num(t.qty, 0); });
    // inventory (dag)
    c.inv = {};
    var inv = me.inv || {};
    c.invAt = function (node, item) { return num(inv[node] && inv[node][item], 0); };
    // map
    c.hub = DEFAULTS.hub;
    c.terr = DEFAULTS.territories.slice();
    if (county.nodes && county.nodes.length) {
      var t = county.nodes.filter(function (n) { return n.territory && DEFAULTS.territories.indexOf(n.id) >= 0; }).map(function (n) { return n.id; });
      if (t.length) c.terr = t;
    }
    var dist = county.dist || null, fd = null;
    c.dist = function (a, b) {
      if (a === b) return 0;
      if (dist && typeof dist[a + '|' + b] === 'number') return dist[a + '|' + b];
      if (dist && typeof dist[b + '|' + a] === 'number') return dist[b + '|' + a];
      if (!fd) fd = floydDist(county.arcs && county.arcs.length ? county.arcs : DEFAULTS.arcs);
      return fd[a + '|' + b];
    };
    // freight per kg (cents/kg) on i→j: the sim's own price (sim/logistics.costPerKg = round(rate × road km)), so the
    // tableau, the Professor, the hindsight and the books use one number. rate = rules.freight.centsPerKgKm (10 ¢/kg-km).
    c.rate = num(R.freight && R.freight.centsPerKgKm, num(R.centsPerKgKm, DEFAULTS.centsPerKgKm));
    c.cpk = function (i, j) {
      var L = RC.sim && RC.sim.logistics;
      if (L && L.costPerKg && !c._distOverride) { try { var v = L.costPerKg(i, j); if (typeof v === 'number') return v; } catch (e) { /* fall through */ } }
      return Math.round(c.rate * c.dist(i, j));
    };
    // carry value (cents/kg) of finished stock left at week end (hindsight yardstick):
    // tank products (BR, sold next week) at carryShare·P0; others at their full variable cost (neutral: overcooking gains nothing)
    c.carry = {};
    P_IDS.forEach(function (p) {
      var pr = c.prod[p];
      if (pr.tank) { c.carry[p] = Math.round(DEFAULTS.carryShare * pr.P0); return; }
      var cost = 0;
      ING.forEach(function (r) { var lo = Infinity; c.src[r].forEach(function (s) { if (s.price < lo) lo = s.price; }); if (isFinite(lo)) cost += pr.recipe[r] * lo; });
      c.carry[p] = Math.round((cost + pr.opc * 100) / Math.max(1, pr.yield));   // cents/kg: (ingredients + operating) per kg
    });
    c.refPrice = function (node, p) {
      var m = view && view.market && view.market[node];
      return num(m && m.refPrice && m.refPrice[p], c.prod[p].P0);
    };
    c.priceOf = function (plan, node, p) {
      var v = plan && plan.price && plan.price[node] && plan.price[node][p];
      return num(v, c.refPrice(node, p));
    };
    c.forecast = function (node, p, price) { return forecast(c, node, p, price, false); };
    c.forecastNext = function (node, p, price) { return forecast(c, node, p, price, true); };
    // overrides (tests, what-ifs)
    var o = opts.ctx;
    if (o) {
      if (o.rate !== undefined) { c.rate = o.rate; c._distOverride = true; }
      ['week', 'tanksFree', 'terr', 'hub', 'carry', 'tankPending'].forEach(function (k) { if (o[k] !== undefined) c[k] = o[k]; });
      if (o.kitchen) Object.keys(o.kitchen).sort().forEach(function (k) { c.kitchen[k] = o.kitchen[k]; });
      if (o.prod) P_IDS.forEach(function (p) { if (o.prod[p]) Object.keys(o.prod[p]).sort().forEach(function (k) { c.prod[p][k] = o.prod[p][k]; }); });
      if (o.src) ING.forEach(function (r) { if (o.src[r]) c.src[r] = o.src[r]; });
      if (o.inv) { var oi = o.inv; c.invAt = function (node, item) { return num(oi[node] && oi[node][item], 0); }; }
      if (o.dist) { var od = o.dist; c._distOverride = true; c.dist = function (a, b) { return a === b ? 0 : num(od[a + '|' + b], num(od[b + '|' + a], 0)); }; }
      if (o.demand) { var dm = o.demand; c.forecast = function (node, p) { return num(dm[node] && dm[node][p], 0); }; c.forecastNext = c.forecast; }
      if (o.demandNext) { var dn = o.demandNext; c.forecastNext = function (node, p) { return num(dn[node] && dn[node][p], 0); }; }
    }
    if (c.tanksFree > c.kitchen.tanks) c.tanksFree = c.kitchen.tanks;
    return c;
  }

  // forecast in dag that the player sells in (node,p) at `price` (cents/kg). Sources, best first:
  // view.forecast / view.ladder [node][p] = number | [{price,q}] ; sim.demand.potential × elasticity × share; content base.
  // next = true: next week's sales (BR cooked now is sold next week): view.ladderNext, else the sim ladder for week + 1.
  function forecast(c, node, p, price, next) {
    var v = c.view || {}, lk = next ? 'ladderNext' : 'ladder';
    var src = (!next && v.forecast && v.forecast[node]) || (v[lk] && v[lk][node]) || null, f = src && src[p];
    if (typeof f === 'number') return Math.max(0, f);
    if (f && f.length) return ladderAt(f, price);
    // a full State: the sim's own sales ladder (sim/state.ladders = market.detail at a price grid, rivals at last prices)
    if (v.players && RC.sim && RC.sim.state && RC.sim.state.ladders) {
      var ck = next ? '_ladN' : '_lad';
      if (c[ck] === undefined) { try { c[ck] = RC.sim.state.ladders(v, c.pid, !!next); } catch (e) { c[ck] = null; } }
      var g = c[ck] && c[ck][node] && c[ck][node][p];
      if (g && g.length) return ladderAt(g, price);
    }
    var pr = c.prod[p], base = null;
    // sim/state cookData: own MNL share × potential at the player's LAST price; moved to `price` by the elasticity
    if (c._cd === undefined) {
      c._cd = (v.cookData && v.cookData.int) || null;
      if (!c._cd && v.players && RC.sim && RC.sim.state && RC.sim.state.cookData) {
        try { var cd = RC.sim.state.cookData(v, c.pid); c._cd = cd && cd.int ? cd.int : null; } catch (e) { c._cd = null; }
      }
    }
    var by = c._cd && c._cd.demBy && c._cd.demBy[p];
    if (by && typeof by[node] === 'number') {
      var lp = v.market && v.market[node] && v.market[node].lastPrices && v.market[node].lastPrices[c.pid];
      var last = num(lp && lp[p], pr.P0);
      return Math.max(0, Math.round(by[node] * elastic(price / last, pr.eps)));
    }
    try {
      if (RC.sim && RC.sim.demand && RC.sim.demand.potential && v.players) base = RC.sim.demand.potential(v, node, p, c.week);
    } catch (e) { base = null; }
    if (typeof base !== 'number') {
      var cn = RC.content && RC.content.county && findById(RC.content.county.nodes, node);
      base = 100 * num(cn && cn.base && cn.base[p], (DEFAULTS.base[node] || {})[p] || 0);
    }
    if (c.approx.indexOf('forecast') < 0) c.approx.push('forecast');
    return Math.max(0, Math.round(base * DEFAULTS.shareGuess * elastic(price / pr.P0, pr.eps)));
  }
  function ladderAt(pts, price) {
    var a = pts.slice().sort(function (x, y) { return num(x.price, x.pi) - num(y.price, y.pi); });
    var P = function (t) { return num(t.price, t.pi); }, Q = function (t) { return num(t.q, num(t.d, 0)); };
    if (price <= P(a[0])) return Math.max(0, Math.round(Q(a[0])));
    for (var i = 1; i < a.length; i++) if (price <= P(a[i])) {
      var w = (price - P(a[i - 1])) / Math.max(1e-9, P(a[i]) - P(a[i - 1]));
      return Math.max(0, Math.round(Q(a[i - 1]) + w * (Q(a[i]) - Q(a[i - 1]))));
    }
    return Math.max(0, Math.round(Q(a[a.length - 1])));
  }
  // (ratio)^(-eps) through the deterministic num module; linear fallback if core/num is not loaded
  function elastic(ratio, eps) {
    if (RC.core && RC.core.num && RC.core.num.dpow) return RC.core.num.dpow(ratio, -eps);
    return Math.max(0, 1 - eps * (ratio - 1));
  }

  // ---------- Hitchcock (balanced with a dummy) ----------
  // supply[m], demand[n], cost[m][n] -> {status, x, obj, u, v, tableau}
  // names.shortCost[j] (optional): cost per kg of unserved demand in column j for the dummy row (default 0).
  function hitchcock(supply, demand, cost, names) {
    names = names || {};
    var S = supply.reduce(function (a, b) { return a + b; }, 0), D = demand.reduce(function (a, b) { return a + b; }, 0);
    var sup = supply.slice(), dem = demand.slice(), C = cost.map(function (r) { return r.slice(); });
    var rows = (names.rows || sup.map(function (_, i) { return 'S' + (i + 1); })).slice();
    var cols = (names.cols || dem.map(function (_, j) { return 'D' + (j + 1); })).slice();
    var dummy = null;
    if (S > D) { dem.push(S - D); C.forEach(function (r) { r.push(0); }); cols.push('carry'); dummy = 'col'; }
    else if (D > S) { sup.push(D - S); C.push(dem.map(function (_, j) { return (names.shortCost && names.shortCost[j]) || 0; })); rows.push('short'); dummy = 'row'; }
    var m = sup.length, n = dem.length, B = lp('min');
    for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) B.v('x' + i + '_' + j, C[i][j]);
    for (i = 0; i < m; i++) { var cs = []; for (j = 0; j < n; j++) cs.push(['x' + i + '_' + j, 1]); B.row('s' + i, cs, '=', sup[i]); }
    for (j = 0; j < n; j++) { var cd = []; for (i = 0; i < m; i++) cd.push(['x' + i + '_' + j, 1]); B.row('d' + j, cd, '=', dem[j]); }
    var tableau = { supply: sup, demand: dem, cost: C, rows: rows, cols: cols, dummy: dummy };
    if (S + D === 0) return { status: 'optimal', x: C.map(function (r) { return r.map(function () { return 0; }); }), obj: 0, u: sup.map(function () { return 0; }), v: dem.map(function () { return 0; }), tableau: tableau };
    var res = solver().solveLP(B.problem(false));
    if (res.status !== 'optimal') return { status: res.status, tableau: tableau };
    var X = [];
    for (i = 0; i < m; i++) { X.push([]); for (j = 0; j < n; j++) X[i].push(res.x[B.idx['x' + i + '_' + j]]); }
    // MODI potentials from the duals, normalised so v_1 = 0 (the textbook convention, as on the workbench);
    // at the optimum f_ij = u_i + v_j − c_ij ≤ 0 on every cell and = 0 on basic cells
    var u = res.duals.slice(0, m), v = res.duals.slice(m, m + n), v0 = v[0];
    u = u.map(function (a) { return a + v0; }); v = v.map(function (a) { return a - v0; });
    return { status: 'optimal', x: X, obj: res.obj, u: u, v: v, tableau: tableau };
  }

  // ---------- formatting ----------
  function money(cents) {
    var neg = cents < 0, c = Math.round(Math.abs(cents)), d = Math.floor(c / 100), r = c % 100;
    var s = String(d).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-$' : '$') + s + '.' + (r < 10 ? '0' : '') + r;
  }
  function kg(dag) { return (Math.round(dag) / 100).toFixed(1) + ' kg'; }
  function r2(v) { return Math.round(v * 100) / 100; }

  return { P: P_IDS, ING: ING, DEFAULTS: DEFAULTS, solver: solver, lp: lp, byName: byName, rowSlack: rowSlack,
    ctx: ctx, forecast: forecast, ladderAt: ladderAt, elastic: elastic, hitchcock: hitchcock, money: money, kg: kg, r2: r2, num: num };
})();
if (typeof module !== 'undefined') module.exports = RC.models.common;
