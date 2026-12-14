/* Cold Run generators: routing (Episodes 9–11). Pure logic from G.modes.spprc.core, TSPKit (G.modes.subtour) and CVRPKit.
   spprc-labels : SPPRC labelling with dominance on the C–F road map: selected label, U and P per iteration, final Pareto set under R^max.
   tsp-cuts     : read an assignment solution (R1 + R2 only), count its loops, write one short-cycle cut and one MTZ row.
   cvrp-cut     : loads and km per truck of a given plan, the overloaded truck, the capacity cut x(S) ≤ |S| − ⌈a(S)/C⌉. */
(function () {
  var M = ColdRun.M;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function empty(A, tables, tokens) { return { tables: tables || [], tokens: tokens || [], graph: { edges: [], nodes: [] }, tree: [], answers: A || {} }; }
  function setEq(a, b) { return a.length === b.length && a.slice().sort().join('|') === b.slice().sort().join('|'); }

  // ======================= SPPRC labelling =======================
  var SP = function () { return G.modes.spprc.core; };
  // label lists "(C;G) (C;E;B)=(6,10)" -> ['(C;G)','(C;E;B)']; numeric pairs such as (6,10) are skipped
  function keys(s) {
    s = String(s == null ? '' : s).trim();
    var out = [], re = /\(\s*([A-Za-z](?:\s*[;,\-–]\s*[A-Za-z])*)\s*\)/g, m;
    while ((m = re.exec(s))) out.push('(' + m[1].toUpperCase().split(/\s*[;,\-–]\s*/).join(';') + ')');
    if (!out.length && /^[A-Za-z](\s*[;,\-–]\s*[A-Za-z])*$/.test(s)) out.push('(' + s.toUpperCase().split(/\s*[;,\-–]\s*/).join(';') + ')');
    return out;
  }
  function isEmptySet(s) { return /^\s*(∅|\{\s*\}|-|–|—|none|empty)?\s*$/i.test(String(s == null ? '' : s)); }
  function listOk(got, exp) { var k = keys(got); return exp.length ? setEq(k, exp) && k.length === exp.length : !k.length && isEmptySet(got); }
  function listStr(l) { return l.length ? l.join(' ') : '∅'; }
  // One row per iteration. choose(cands, k) picks among tied cheapest U labels (the checker follows the player's valid pick).
  function labelRows(I, choose) {
    var C = SP(), L = new C.Labeller(I, I.s, I.rmax), rows = [];
    while (L.U.length) {
      var def = L.next(), cands = L.U.filter(function (l) { return l.c === def.c; }).map(function (l) { return C.key(l.path); }).sort();
      var pick = choose ? choose(cands, rows.length) : null, q = L.U.filter(function (l) { return C.key(l.path) === pick; })[0] || def, notes = [];
      L.take(q).forEach(function (x) {
        var r = L.reasons(x), k = C.key(x.path) + '=(' + x.c + ',' + x.t + ')';
        if (r.cycle) notes.push(k + ' cycle');
        else if (r.infeasible) notes.push(k + ' over R^max');
        else if (r.dominated) notes.push(k + ' dominated by ' + C.key(r.dominated[0].path));
        else { var g = L.keep(x); notes.push(k + ' kept' + (g.gone.length ? ', drops ' + g.gone.map(function (o) { return C.key(o.path); }).join(' ') : '')); }
      });
      rows.push({ sel: C.key(q.path), c: q.c, cands: cands, U: L.U.map(function (l) { return C.key(l.path); }), P: L.P.map(function (l) { return C.key(l.path); }), notes: notes });
    }
    var tl = C.pareto(L.alive(I.t)).sort(function (a, b) { return a.c - b.c || a.t - b.t; });
    return { rows: rows, pareto: tl.map(function (l) { return { key: C.key(l.path), c: l.c, t: l.t }; }), best: tl[0] ? { path: tl[0].path, c: tl[0].c, t: tl[0].t } : null };
  }
  function walk(edges, p) { // [km, min] along p on the undirected map, null if a road is missing or a node repeats
    var c = 0, t = 0;
    for (var i = 0; i + 1 < p.length; i++) {
      var e = edges.filter(function (e) { return (e[0] === p[i] && e[1] === p[i + 1]) || (e[1] === p[i] && e[0] === p[i + 1]); })[0];
      if (!e || p.indexOf(p[i + 1]) <= i) return null; c += e[2]; t += e[3];
    }
    return [c, t];
  }
  var SPH = ['selected', 'U', 'P'];

  ColdRun.register({
    id: 'spprc-labels', topic: 'Routing', title: 'SPPRC labels with dominance', tools: ['table', 'answers'],
    gen: function (rng, classic) {
      var CG = Content.CG, C = SP();
      if (classic) return { nodes: CG.nodes, edges: CG.edges, s: 'C', t: 'F', rmax: rng.pick([14, 13, 12]) };
      for (;;) {
        var edges = CG.edges.map(function (e) { return [e[0], e[1], Math.max(1, e[2] + rng.int(-1, 1)), Math.max(1, e[3] + rng.int(-2, 2))]; });
        var net = { nodes: CG.nodes, edges: edges }, par = C.pareto(C.enumPaths(net, 'C', 'F')).sort(function (a, b) { return a.c - b.c || a.t - b.t; });
        var tMin = Math.min.apply(null, par.map(function (p) { return p.t; }));
        if (par.length >= 3 && par[0].t > tMin) return { nodes: CG.nodes, edges: edges, s: 'C', t: 'F', rmax: rng.int(tMin, par[0].t - 1) }; // the time limit must bind
      }
    },
    statement: function (I) {
      return '<p>Undirected road network. Each road has a length c in km and a driving time t in min:</p><div class="scroll"><table class="tb tight"><tr><th>road</th>' + I.edges.map(function (e) { return '<td>' + e[0] + '–' + e[1] + '</td>'; }).join('') +
        '</tr><tr><th>c (km)</th>' + I.edges.map(function (e) { return '<td>' + e[2] + '</td>'; }).join('') + '</tr><tr><th>t (min)</th>' + I.edges.map(function (e) { return '<td>' + e[3] + '</td>'; }).join('') + '</tr></table></div>' +
        '<p>Find the shortest route (in km) from <b>' + I.s + '</b> to <b>' + I.t + '</b> whose total time is at most <b>R<sup>max</sup> = ' + I.rmax + ' min</b>, with SPPRC labelling. A label is a path from ' + I.s + ', written <span class="mono">(C;G;B)</span>, with resources (c, t), e.g. <span class="mono">(C;G;B)=(4,13)</span>. ' +
        'Start: U = {(' + I.s + ')} with (0,0), P = ∅. Conventions: each iteration selects the label in U with the smallest c (tie: alphabetical path), moves it to P and extends it along every road; only elementary paths; label T dominates S at the same node if c<sub>T</sub> ≤ c<sub>S</sub> and t<sub>T</sub> ≤ t<sub>S</sub>; a new label that dominates labels in U at its node removes them.</p>' +
        '<ol><li>A table with columns <span class="mono">selected</span>, <span class="mono">U</span>, <span class="mono">P</span>: one row per iteration, U and P as they stand at the end of that iteration (∅ if empty).</li>' +
        '<li>The final Pareto set of labels at ' + I.t + '.</li><li>The optimal length in km and the route.</li></ol>';
    },
    answers: function (I) { return [{ key: 'pareto', label: 'Pareto set at ' + I.t, unit: '' }, { key: 'cost', label: 'Shortest feasible length', unit: 'km' }, { key: 'path', label: 'Route (e.g. ' + I.s + '-…-' + I.t + ')', unit: '' }]; },
    sketch: function (I) { return { nodes: I.nodes, edges: I.edges.map(function (e) { return [e[0], e[1], e[2] + '/' + e[3]]; }), directed: false }; },
    solve: function (I) { var r = labelRows(I); r.ids = Object.keys(I.nodes).sort(); r.s = I.s; r.t = I.t; r.rmax = I.rmax; return r; },
    perfectWork: function (S) {
      return empty({ pareto: S.pareto.map(function (l) { return l.key; }).join(' '), cost: String(S.best.c), path: S.best.path.join('-') },
        [{ head: SPH.slice(), rows: S.rows.map(function (r) { return [r.sel, listStr(r.U), listStr(r.P)]; }) }]);
    },
    check: function (I, W, S) {
      var T = M.findTable(W, SPH), got = T ? T.rows : [], items = [], A = W.answers;
      var run = labelRows(I, function (c, k) { var g = got[k] ? keys(T.get(got[k], 'selected')) : []; return g.length === 1 ? g[0] : null; });
      run.rows.forEach(function (row, k) {
        var r = got[k], miss = !T ? 'no table with columns selected, U, P found' : !r ? 'row missing' : '', g = r ? keys(T.get(r, 'selected')) : [];
        items.push(M.item('Iteration ' + (k + 1) + ' · selected', !miss && g.length === 1 && g[0] === row.sel, row.cands.join(' or '), r ? T.get(r, 'selected') : '',
          miss || 'the label in U with the smallest c = ' + row.c + ' km' + (row.cands.length > 1 ? '; tie, either is fine' : '')));
        items.push(M.item('Iteration ' + (k + 1) + ' · U', !miss && listOk(T.get(r, 'U'), row.U), listStr(row.U), r ? T.get(r, 'U') : '', miss || 'extensions of ' + row.sel + ': ' + row.notes.join('; ')));
        items.push(M.item('Iteration ' + (k + 1) + ' · P', !miss && listOk(T.get(r, 'P'), row.P), listStr(row.P), r ? T.get(r, 'P') : '', miss || 'P gains the selected label ' + row.sel));
      });
      items.push(M.item('Number of iterations', got.length === run.rows.length, run.rows.length + ' rows', got.length + ' rows', 'one row per selected label, until U is empty'));
      var pk = run.pareto.map(function (l) { return l.key; });
      items.push(M.item('Pareto set at ' + I.t, setEq(keys(A.pareto), pk), run.pareto.map(function (l) { return l.key + '=(' + l.c + ',' + l.t + ')'; }).join(' '), A.pareto,
        'the labels at ' + I.t + ' that survive: none is beaten in both km and min'));
      items.push(M.item('Shortest feasible length', M.numEq(A.cost, S.best.c), S.best.c + ' km', A.cost, 'cheapest label at ' + I.t + ' with t ≤ ' + I.rmax + ' min'));
      var p = M.path(A.path, S.ids), w = walk(I.edges, p), ok = p[0] === I.s && p[p.length - 1] === I.t && w && w[0] === S.best.c && w[1] <= I.rmax;
      items.push(M.item('Route', ok, S.best.path.join('-') + ' (' + S.best.c + ' km, ' + S.best.t + ' min)', A.path,
        !p.length ? 'no route given' : !w ? 'uses a road that does not exist or visits a node twice' : w[1] > I.rmax ? 'takes ' + w[1] + ' min > R^max = ' + I.rmax + ' min' : w[0] !== S.best.c ? 'this route has ' + w[0] + ' km, not the minimum' : ok ? 'a shortest feasible route' : 'must run from ' + I.s + ' to ' + I.t));
      return M.score(items);
    },
    explain: function (I, S) {
      return '<p>Every label at ' + I.t + ' already respects R<sup>max</sup> = ' + I.rmax + ' min; the cheapest is ' + esc(S.best.path.join(' → ')) + ' = ' + S.best.c + ' km in ' + S.best.t + ' min.</p>';
    }
  });

  // ======================= TSP: short-cycle cut and MTZ row =======================
  var TK = function () { return TSPKit; };
  function cityName(v) { return v + ' ' + TK().names[v]; }
  function xn(i, j) { return 'x' + i + '_' + j; }
  // canonical variable names: x_4_5, X4_5 -> x4_5; w_4 -> w4
  function canon(t) { var m = String(t).trim().match(/^([A-Za-z])_?(\d+)(?:_(\d+))?$/); return m ? m[1].toLowerCase() + m[2] + (m[3] ? '_' + m[3] : '') : t; }
  function rowOf(toks) { return M.lin((toks || []).map(canon)); }
  function typed(s) { return String(s == null ? '' : s).match(/[A-Za-z]\w*|<=|>=|[≤≥=+\-−·*]|\d+(?:[.,]\d+)?/g) || []; }
  function fullCut(S) { var c = {}; S.forEach(function (i) { S.forEach(function (j) { if (i !== j) c[xn(i, j)] = 1; }); }); return { c: c, op: '<=', rhs: S.length - 1 }; }
  function loopCut(S) { var c = {}; S.forEach(function (i, k) { c[xn(i, S[(k + 1) % S.length])] = 1; }); return { c: c, op: '<=', rhs: S.length - 1 }; }
  function mtzRow(a, n) { var c = {}; c['w' + a[0]] = 1; c['w' + a[1]] = -1; c[xn(a[0], a[1])] = n - 1; return { c: c, op: '<=', rhs: n - 2 }; }
  function rowToks(r) {
    var t = [];
    Object.keys(r.c).forEach(function (v) { var k = r.c[v]; if (t.length || k < 0) t.push(k < 0 ? '−' : '+'); if (Math.abs(k) !== 1) t.push(String(Math.abs(k)), '·'); t.push(v); });
    return t.concat([r.op === '<=' ? '≤' : r.op === '>=' ? '≥' : '=', String(r.rhs)]);
  }
  function rowText(r) { return rowToks(r).join(' ').replace(/ · /g, '·'); }
  function lineOr(W, lbl, key) { var l = M.line(W, lbl); return l.length ? l : typed(W.answers[key]); }

  ColdRun.register({
    id: 'tsp-cuts', topic: 'Routing', title: 'TSP: short-cycle cut and MTZ', tools: ['tokens', 'answers'],
    gen: function (rng, classic) {
      var K = TK();
      if (classic) { var r0 = K.solve([]); return { succ: r0.succ, arc: [5, 4] }; } // 262 km: six 2-city loops
      for (;;) { // follow a random cut path and stop at a plan that still has short cycles
        var cuts = [], r = K.solve(cuts), plans = [r], steps = rng.int(1, 3);
        while (plans.length <= steps && r.loops.length > 1) {
          cuts.push(rng.pick(r.loops.filter(function (L) { return L.indexOf(0) < 0; })));
          r = K.solve(cuts); if (r.loops.length > 1) plans.push(r); else break;
        }
        if (plans.length < 2) continue;
        var i = rng.int(1, 11), j; do j = rng.int(1, 11); while (j === i);
        return { succ: plans[plans.length - 1].succ, arc: [i, j] };
      }
    },
    statement: function (I) {
      var K = TK();
      return '<p>A round trip must start and end at depot <b>' + cityName(0) + '</b> and visit the cities ' + K.names.slice(1).map(function (n, k) { return (k + 1) + ' ' + n; }).join(', ') + ' once each (|Λ| = ' + K.n + ' cities with the depot). ' +
        'With only "arrive once" and "leave once" (x<sub>ij</sub> = 1 if the truck drives i → j) the solver returned x<sub>ij</sub> = 1 for these arcs:</p><div class="scroll"><table class="tb tight"><tr><th>arc</th>' +
        I.succ.map(function (j, i) { return '<td>' + i + '→' + j + '</td>'; }).join('') + '</tr><tr><th>km</th>' + I.succ.map(function (j, i) { return '<td>' + K.D[i][j] + '</td>'; }).join('') + '</tr></table></div>' +
        '<p>Tokens: <span class="mono">x4_5</span> = x<sub>45</sub>, <span class="mono">w4</span> = position w<sub>4</sub> ∈ [1; ' + (K.n - 1) + '] of customer 4 in the trip (Miller–Tucker–Zemlin).</p>' +
        '<ol><li>The objective value Z of this solution in km and the number of separate loops in it.</li>' +
        '<li>A short-cycle cut, written out with x variables, that this solution violates (token line or typed).</li>' +
        '<li>The MTZ row for the arc ' + I.arc[0] + ' → ' + I.arc[1] + ', written out with numbers (token line or typed).</li></ol>';
    },
    board: function (I) {
      var S = TK().loops(I.succ), xs = [];
      S.forEach(function (L) { L.forEach(function (i) { L.forEach(function (j) { if (i !== j) xs.push(xn(i, j)); }); }); });
      if (xs.indexOf(xn(I.arc[0], I.arc[1])) < 0) xs.push(xn(I.arc[0], I.arc[1]));
      var ws = []; for (var v = 1; v < TK().n; v++) ws.push('w' + v);
      return { lines: ['Cut', 'MTZ row'], palette: ['+', '−', '·', '≤', '≥', '='].concat(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], ws, xs) };
    },
    answers: function () {
      return [{ key: 'Z', label: 'Objective value Z', unit: 'km' }, { key: 'loops', label: 'Number of loops', unit: '' },
        { key: 'cut', label: 'Cut, typed (if not on the token board)', unit: '' }, { key: 'mtz', label: 'MTZ row, typed (if not on the token board)', unit: '' }];
    },
    sketch: function (I) {
      var K = TK(), p = K.geo.map(K.km), xs = p.map(function (q) { return q[0]; }), ys = p.map(function (q) { return q[1]; }), nodes = {};
      var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      p.forEach(function (q, v) { nodes[v] = [0.06 + 0.88 * (q[0] - x0) / (x1 - x0), 0.06 + 0.88 * (q[1] - y0) / (y1 - y0)]; });
      return { nodes: nodes, edges: I.succ.map(function (j, i) { return [String(i), String(j), K.D[i][j]]; }), directed: true };
    },
    solve: function (I) {
      var K = TK(), loops = K.loops(I.succ), free = loops.filter(function (L) { return L.indexOf(0) < 0; });
      return { Z: I.succ.reduce(function (s, j, i) { return s + K.D[i][j]; }, 0), loops: loops, cut: fullCut(free[0]), mtz: mtzRow(I.arc, K.n), arc: I.arc };
    },
    perfectWork: function (S) {
      return empty({ Z: String(S.Z), loops: String(S.loops.length) }, [], [{ label: 'Cut', items: rowToks(S.cut) }, { label: 'MTZ row', items: rowToks(S.mtz) }]);
    },
    check: function (I, W, S) {
      var A = W.answers, K = TK(), free = S.loops.filter(function (L) { return L.indexOf(0) < 0; }), depot = S.loops.filter(function (L) { return L.indexOf(0) >= 0; })[0];
      var ct = lineOr(W, 'Cut', 'cut'), cr = rowOf(ct), hit = free.filter(function (L) { return M.rowEq(cr, fullCut(L)) || M.rowEq(cr, loopCut(L)); })[0];
      var onDepot = depot && (M.rowEq(cr, fullCut(depot)) || M.rowEq(cr, loopCut(depot)));
      var mt = lineOr(W, 'MTZ row', 'mtz'), mr = rowOf(mt), alt = mtzRow(I.arc, K.n + 1); // w_i − w_j + |Λ|·x_ij ≤ |Λ| − 1 is valid too
      return M.score([
        M.item('Objective value Z', M.numEq(A.Z, S.Z), S.Z + ' km', A.Z, 'sum of d_ij over the ' + K.n + ' arcs with x_ij = 1'),
        M.item('Number of loops', M.numEq(A.loops, S.loops.length), S.loops.length + ' (' + S.loops.map(function (L) { return L.join('→') + '→' + L[0]; }).join(', ') + ')', A.loops, 'follow i → succ(i) until you are back at the start'),
        M.item('Cut', !!hit, rowText(S.cut) + ' (or the same for another depot-free loop)', ct.join(' '),
          hit ? 'S = {' + hit.join(', ') + '}: Σ_{i,j∈S} x_ij ≤ |S| − 1 = ' + (hit.length - 1) + ', the loop uses ' + hit.length : onDepot ? 'cut a loop without the depot; the depot loop is part of every tour' : 'Σ over i, j in S of x_ij ≤ |S| − 1 for the cities S of one depot-free loop'),
        M.item('MTZ row ' + I.arc[0] + ' → ' + I.arc[1], M.rowEq(mr, S.mtz) || M.rowEq(mr, alt), rowText(S.mtz), mt.join(' '),
          'w_i − w_j + (|Λ|−1)·x_ij ≤ |Λ|−2 with |Λ| = ' + K.n + ': if x_ij = 1 then w_j ≥ w_i + 1')
      ]);
    },
    explain: function (I, S) {
      return '<p>' + S.loops.length + ' loops: ' + S.loops.map(function (L) { return L.join('→') + '→' + L[0]; }).join(', ') + '. Z = ' + S.Z + ' km is only a lower bound; adding cuts until one loop is left gives the optimal tour of ' + TK().OPT + ' km.</p>';
    }
  });

  // ======================= CVRP: route loads and the capacity cut =======================
  var CV = function () { return CVRPKit; };
  var CVH = ['load', 'km'];
  function ceilStr(a, c) { return '⌈' + a + '/' + c + '⌉'; }

  ColdRun.register({
    id: 'cvrp-cut', topic: 'Routing', title: 'CVRP: route loads and capacity cut', tools: ['table', 'answers'],
    gen: function (rng, classic) {
      var K = CV();
      if (classic) return { dep: K.DEPOT, groups: K.AURA }; // 319 km, one 19-t truck
      for (;;) {
        var asg = {}; K.CUST.forEach(function (v) { asg[v] = rng.int(0, K.K - 1); });
        var g = K.groupsOf(asg), over = g.filter(function (S) { return K.load(S) > K.C; }).length;
        if (over === 1 && g.every(function (S) { return S.length; })) return { dep: rng.pick([K.DEPOT, K.BACKUP]), groups: g };
      }
    },
    statement: function (I) {
      var K = CV(), ids = [I.dep].concat(K.CUST);
      function nm(v) { return v + ' ' + K.names[v]; }
      return '<p>Depot <b>' + nm(I.dep) + '</b>, ' + K.K + ' identical trucks of capacity C = ' + K.C + ' t. Customer demands a<sub>i</sub> in t:</p><div class="scroll"><table class="tb tight"><tr><th>customer</th>' + K.CUST.map(function (v) { return '<td>' + esc(nm(v)) + '</td>'; }).join('') +
        '</tr><tr><th>a (t)</th>' + K.CUST.map(function (v) { return '<td>' + K.A[v] + '</td>'; }).join('') + '</tr></table></div><p>Road distances in km:</p><div class="scroll"><table class="tb tight"><tr><th>km</th>' + ids.map(function (v) { return '<th>' + v + '</th>'; }).join('') + '</tr>' +
        ids.map(function (i) { return '<tr><th>' + i + '</th>' + ids.map(function (j) { return '<td>' + K.D[i][j] + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div><p>A planner proposes these routes:</p><ol>' +
        I.groups.map(function (S) { return '<li>' + K.route(I.dep, S).order.join(' → ') + '</li>'; }).join('') + '</ol>' +
        '<ol><li>A table with columns <span class="mono">load</span> (t) and <span class="mono">km</span>: one row per truck, in the order 1, 2, 3.</li><li>The total length of the plan in km and the number of the truck that breaks the capacity.</li>' +
        '<li>For S = the customers of that truck: a(S) in t, ⌈a(S)/C⌉, the right-hand side of the capacity cut x(S) ≤ |S| − ⌈a(S)/C⌉, and x(S) in this plan (x(S) = number of legs with both ends in S).</li></ol>';
    },
    answers: function () {
      return [{ key: 'total', label: 'Total length', unit: 'km' }, { key: 'over', label: 'Overloaded truck (1, 2 or 3)', unit: '' }, { key: 'aS', label: 'a(S)', unit: 't' },
        { key: 'need', label: '⌈a(S)/C⌉', unit: 'trucks' }, { key: 'rhs', label: 'Right-hand side |S| − ⌈a(S)/C⌉', unit: 'legs' }, { key: 'xS', label: 'x(S) in this plan', unit: 'legs' }];
    },
    sketch: function (I) {
      var K = CV(), ids = [I.dep].concat(K.CUST), p = ids.map(function (v) { return K.km(K.geo[v]); }), nodes = {};
      var xs = p.map(function (q) { return q[0]; }), ys = p.map(function (q) { return q[1]; }), x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      ids.forEach(function (v, k) { nodes[v] = [0.06 + 0.88 * (p[k][0] - x0) / (x1 - x0), 0.06 + 0.88 * (p[k][1] - y0) / (y1 - y0)]; });
      var edges = [];
      I.groups.forEach(function (S) { var o = K.route(I.dep, S).order; for (var q = 0; q + 1 < o.length; q++) edges.push([String(o[q]), String(o[q + 1]), K.D[o[q]][o[q + 1]]]); });
      return { nodes: nodes, edges: edges, directed: true };
    },
    solve: function (I) {
      var K = CV(), p = K.plan(I.dep, I.groups), k = p.loads.map(function (l) { return l > K.C; }).indexOf(true), S = I.groups[k];
      return { loads: p.loads, km: p.routes.map(function (r) { return r.km; }), orders: p.routes.map(function (r) { return r.order; }), total: p.total, over: k + 1, S: S,
        aS: K.load(S), need: K.trucksNeeded(S), rhs: K.rhs(S), xS: K.inside(p.routes, S) };
    },
    perfectWork: function (S) {
      return empty({ total: String(S.total), over: String(S.over), aS: String(S.aS), need: String(S.need), rhs: String(S.rhs), xS: String(S.xS) },
        [{ head: CVH.slice(), rows: S.loads.map(function (l, k) { return [String(l), String(S.km[k])]; }) }]);
    },
    check: function (I, W, S) {
      var K = CV(), T = M.findTable(W, CVH), got = T ? T.rows : [], items = [], A = W.answers, tc = T ? T.col('truck') : -1;
      S.loads.forEach(function (l, k) {
        var r = tc >= 0 ? got.filter(function (r) { return M.numEq(r[tc], k + 1); })[0] : got[k], miss = !T ? 'no table with columns load, km found' : !r ? 'row missing' : '', o = S.orders[k];
        items.push(M.item('Truck ' + (k + 1) + ' · load', !miss && M.numEq(T.get(r, 'load'), l), l + ' t', r ? T.get(r, 'load') : '', miss || 'sum of a_i over ' + o.slice(1, -1).join(', ') + (l > K.C ? ': more than C = ' + K.C + ' t' : '')));
        items.push(M.item('Truck ' + (k + 1) + ' · km', !miss && M.numEq(T.get(r, 'km'), S.km[k]), S.km[k] + ' km', r ? T.get(r, 'km') : '',
          miss || o.map(function (v, q) { return q ? K.D[o[q - 1]][v] : null; }).slice(1).join(' + ') + ' along ' + o.join('→')));
      });
      var sl = '{' + S.S.join(', ') + '}';
      items.push(M.item('Total length', M.numEq(A.total, S.total), S.total + ' km', A.total, 'sum of the three route lengths'));
      items.push(M.item('Overloaded truck', M.numEq(A.over, S.over), S.over, A.over, 'its load ' + S.aS + ' t exceeds C = ' + K.C + ' t'));
      items.push(M.item('a(S)', M.numEq(A.aS, S.aS), S.aS + ' t', A.aS, 'S = ' + sl + ': add their demands'));
      items.push(M.item('⌈a(S)/C⌉', M.numEq(A.need, S.need), S.need, A.need, ceilStr(S.aS, K.C) + ': at least this many truck visits are needed to serve S'));
      items.push(M.item('Right-hand side', M.numEq(A.rhs, S.rhs), S.rhs, A.rhs, '|S| − ⌈a(S)/C⌉ = ' + S.S.length + ' − ' + S.need));
      items.push(M.item('x(S) in this plan', M.numEq(A.xS, S.xS), S.xS, A.xS, 'legs between two customers of S; ' + S.xS + (S.xS > S.rhs ? ' > ' : ' ≤ ') + S.rhs + (S.xS > S.rhs ? ', so the cut removes this plan' : '')));
      return M.score(items);
    },
    explain: function (I, S) {
      var K = CV();
      return '<p>x(S) = ' + S.xS + ' > ' + S.rhs + ': the cut forbids this plan. The best feasible plan from ' + esc(K.names[I.dep]) + ' is ' + K.optimum(I.dep).total + ' km.</p>';
    }
  });
})();
