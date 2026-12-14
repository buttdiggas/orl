/* Cold Run generators: transport problem (crates, € per crate, € per morning).
   transport-balance : Σa vs Σd, dummy row/column, its size and cost (classic: Episode 4 bakeries, 180 vs 130 crates).
   transport-nwc     : north-west corner start table incl. the degenerate 0 (right or down both accepted), its cost (classic 460 €).
   transport-greedy  : cheapest cell first, dummy last; every tie order accepted (classic 440 €).
   transport-modi    : one MODI step from a given start: u, v (v1 = 0), f table, entering cell, Δ, next tableau, costs, optimum
                       (classic: Episode 5 winter line 1110 → 1070, optimum 1020 €). ORSolver gives the optimum as the reference. */
(function () {
  var M = ColdRun.M;
  function sum(a) { return a.reduce(function (s, x) { return s + x; }, 0); }
  function grid(m, n, v) { var g = []; for (var i = 0; i < m; i++) { g.push([]); for (var j = 0; j < n; j++) g[i].push(v); } return g; }
  function cp(X) { return X.map(function (r) { return r.slice(); }); }
  function blank(s) { return /^\s*[-–—]?\s*$/.test(s == null ? '' : String(s)); }
  function cellOk(got, v) { return v === null ? blank(got) : !blank(got) && M.numEq(got, v); }
  function planCost(I, X) { var s = 0; X.forEach(function (r, i) { r.forEach(function (x, j) { if (x) s += x * I.c[i][j]; }); }); return s; }
  function colName(I, j) { return I.cols[j] + (j === I.dummy ? ' (dummy)' : ''); }
  function rowName(I, i) { return I.rows[i] + (i === I.dummyRow ? ' (dummy)' : ''); }

  // ORSolver reference optimum of a balanced instance
  function lpOpt(I) {
    var m = I.sup.length, n = I.dem.length, A = [], b = [], ops = [], c = [];
    I.c.forEach(function (r) { r.forEach(function (x) { c.push(x); }); });
    for (var i = 0; i < m; i++) { var r = new Array(m * n).fill(0); for (var j = 0; j < n; j++) r[i * n + j] = 1; A.push(r); b.push(I.sup[i]); ops.push('='); }
    for (var j2 = 0; j2 < n; j2++) { var r2 = new Array(m * n).fill(0); for (var i2 = 0; i2 < m; i2++) r2[i2 * n + j2] = 1; A.push(r2); b.push(I.dem[j2]); ops.push('='); }
    return ORSolver.solveLP({ sense: 'min', c: c, A: A, ops: ops, b: b }).obj;
  }

  // ---------- instances ----------
  var EP4 = { rows: ['A1', 'A2', 'A3'], cols: ['N1', 'N2', 'N3'], sup: [40, 90, 50], dem: [10, 50, 70], c: [[2, 3, 5], [4, 7, 3], [5, 6, 4]] };
  function ep4Balanced() { return { rows: EP4.rows, cols: EP4.cols.concat(['N4']), sup: EP4.sup, dem: EP4.dem.concat([50]), c: EP4.c.map(function (r) { return r.concat([0]); }), dummy: 3 }; }
  var EP5 = { rows: ['B1', 'B2', 'B3'], cols: ['C1', 'C2', 'C3', 'C4'], sup: [35, 50, 40], dem: [45, 20, 30, 30], c: [[8, 6, 10, 9], [9, 12, 13, 7], [14, 9, 16, 5]], dummy: -1,
    start: [[35, null, null, null], [10, null, 30, 10], [null, 20, null, 20]] };
  function split(rng, T, k) { // T crates (multiple of 10) into k parts, each ≥ 10, multiples of 10
    for (;;) { var w = [], p = []; for (var i = 0; i < k; i++) w.push(rng.int(1, 4)); var W = sum(w), s = 0;
      for (i = 0; i < k - 1; i++) { p.push(Math.round(T * w[i] / W / 10) * 10); s += p[i]; } p.push(T - s);
      if (p.every(function (x) { return x >= 10; })) return p; }
  }
  function fresh(rng, dummyOk) { // balanced; optionally the last column is a 0-cost dummy
    var n = rng.pick([3, 4]), dem = [], dummy = dummyOk && n === 4 && rng() < 0.5 ? 3 : -1;
    for (var j = 0; j < n; j++) dem.push(rng.int(1, 8) * 10);
    var sup = split(rng, sum(dem), 3), c = sup.map(function () { return dem.map(function (_, j) { return j === dummy ? 0 : rng.int(2, 16); }); });
    return { rows: ['B1', 'B2', 'B3'], cols: dem.map(function (_, j) { return 'C' + (j + 1); }), sup: sup, dem: dem, c: c, dummy: dummy };
  }
  function costTable(I, X) { // costs (and a plan, if given) with supplies a and demands d
    var h = '<div class="scroll"><table class="tb tight"><tr><th>' + (X ? 'crates (€ per crate)' : '€ per crate') + '</th>' + I.cols.map(function (_, j) { return '<th>' + colName(I, j) + '</th>'; }).join('') + '<th>a (crates)</th></tr>';
    I.c.forEach(function (r, i) {
      h += '<tr><th>' + rowName(I, i) + '</th>' + r.map(function (x, j) { return '<td>' + (X ? (X[i][j] === null ? '' : '<b>' + X[i][j] + '</b> ') + '<small>(' + x + ')</small>' : x) + '</td>'; }).join('') + '<td>' + I.sup[i] + '</td></tr>';
    });
    return h + '<tr><th>d (crates)</th>' + I.dem.map(function (d) { return '<td>' + d + '</td>'; }).join('') + '<td></td></tr></table></div>';
  }
  var TABLE_HOW = function (I, key, what) {
    return 'a table with header <span class="mono">' + key + '</span> followed by one column per column of the tableau (' + I.cols.join(', ') + '), and one row per row of the tableau (' + I.rows.join(', ') + ', in this order, name in the first column). ' + what;
  };

  // ---------- table marking ----------
  function grab(I, W, key) {
    var T = M.findTable(W, [key].concat(I.cols));
    return {
      cell: function (i, j) { var r = T && T.rows[i]; return r ? T.get(r, I.cols[j]) : ''; },
      lbl: function (i) { var r = T && T.rows[i]; return r ? T.get(r, key) : ''; },
      miss: function (i) { return !T ? 'no table with columns ' + key + ', ' + I.cols.join(', ') + ' found' : !T.rows[i] ? 'row missing' : ''; }
    };
  }
  // one item per row label and per cell; exp(i, j) -> {want, ok(got), why}
  function tabItems(I, g, name, exp, items) {
    I.rows.forEach(function (rid, i) {
      var miss = g.miss(i), l = g.lbl(i);
      items.push(M.item(name + ' · row ' + (i + 1) + ' name', !miss && l.toUpperCase().indexOf(rid) === 0, rid, l, miss || 'rows in the order of the tableau, named in the first column'));
      I.cols.forEach(function (cid, j) {
        var e = exp(i, j), got = g.cell(i, j);
        items.push(M.item(name + ' · ' + rid + '→' + cid, !miss && e.ok(got), e.want, got, miss || e.why));
      });
    });
  }
  function planItems(I, W, plans, whyFn, items) { // the valid plan closest to the player's table marks every cell
    var g = grab(I, W, 'x'), best = plans[0], bs = -1;
    plans.forEach(function (X) { var s = 0; X.forEach(function (r, i) { r.forEach(function (v, j) { if (cellOk(g.cell(i, j), v)) s++; }); }); if (s > bs) { bs = s; best = X; } });
    tabItems(I, g, 'Start plan', function (i, j) {
      var v = best[i][j];
      return { want: v === null ? '(empty)' : String(v), ok: function (got) { return cellOk(got, v); }, why: whyFn(i, j, v, plans.length > 1) };
    }, items);
    return best;
  }
  function planWork(ids, X, extra) {
    return { tables: [{ head: ['x'].concat(ids[1]), rows: X.map(function (r, i) { return [ids[0][i]].concat(r.map(function (v) { return v === null ? '' : String(v); })); }) }],
      tokens: [], graph: { edges: [], nodes: [] }, tree: [], answers: extra };
  }

  // ======================= balance =======================
  ColdRun.register({
    id: 'transport-balance', topic: 'Transport', title: 'Balancing with a dummy', tools: ['answers'],
    gen: function (rng, classic) {
      if (classic) return { rows: EP4.rows, cols: EP4.cols, sup: EP4.sup, dem: EP4.dem, c: EP4.c, dummy: -1 };
      for (;;) {
        var n = rng.pick([3, 4]), sup = [rng.int(3, 10) * 10, rng.int(3, 10) * 10, rng.int(3, 10) * 10], dem = [];
        for (var j = 0; j < n; j++) dem.push(rng.int(2, 9) * 10);
        if (sum(sup) !== sum(dem)) return { rows: ['B1', 'B2', 'B3'], cols: dem.map(function (_, k) { return 'C' + (k + 1); }), sup: sup, dem: dem, c: sup.map(function () { return dem.map(function () { return rng.int(2, 16); }); }), dummy: -1 };
      }
    },
    statement: function (I) {
      return '<p>Bakeries ' + I.rows.join(', ') + ' bake at most a<sub>i</sub> crates per morning; cafés ' + I.cols.join(', ') + ' ordered d<sub>j</sub> crates. Shipping costs in € per crate:</p>' + costTable(I) +
        '<p>Make the tableau balanced so that the transport method can be used.</p><ol><li>Σa and Σd in crates.</li><li>Is the dummy a new row or a new column?</li><li>How many crates does the dummy supply or order?</li><li>The cost of every dummy cell in € per crate.</li></ol>';
    },
    answers: function () {
      return [{ key: 'sa', label: 'Σa', unit: 'crates' }, { key: 'sd', label: 'Σd', unit: 'crates' }, { key: 'side', label: 'Dummy is a new (row / column)', unit: '' },
        { key: 'amt', label: 'Dummy supply or demand', unit: 'crates' }, { key: 'dc', label: 'Cost of a dummy cell', unit: '€ per crate' }];
    },
    solve: function (I) {
      var sa = sum(I.sup), sd = sum(I.dem), col = sa > sd, B = col ? { sup: I.sup, dem: I.dem.concat([sa - sd]), c: I.c.map(function (r) { return r.concat([0]); }) } : { sup: I.sup.concat([sd - sa]), dem: I.dem, c: I.c.concat([I.dem.map(function () { return 0; })]) };
      return { sa: sa, sd: sd, side: col ? 'column' : 'row', amt: Math.abs(sa - sd), opt: lpOpt(B) };
    },
    perfectWork: function (S) { return { tables: [], tokens: [], graph: { edges: [], nodes: [] }, tree: [], answers: { sa: String(S.sa), sd: String(S.sd), side: S.side, amt: String(S.amt), dc: '0' } }; },
    check: function (I, W, S) {
      var A = W.answers, sd = String(A.side || '').toLowerCase(), side = /col|caf|demand|customer/.test(sd) ? 'column' : /row|bak|supp/.test(sd) ? 'row' : '';
      return M.score([
        M.item('Σa', M.numEq(A.sa, S.sa), S.sa + ' crates', A.sa, 'add the supplies of all bakeries'),
        M.item('Σd', M.numEq(A.sd, S.sd), S.sd + ' crates', A.sd, 'add the orders of all cafés'),
        M.item('Dummy row or column', side === S.side, S.side, A.side, S.side === 'column' ? 'more supply than demand: a dummy café (column) takes the crates nobody ordered' : 'more demand than supply: a dummy bakery (row) covers the crates nobody can bake'),
        M.item('Dummy size', M.numEq(A.amt, S.amt), S.amt + ' crates', A.amt, '|Σa − Σd| = |' + S.sa + ' − ' + S.sd + '|'),
        M.item('Dummy cell cost', M.numEq(A.dc, 0), '0 €', A.dc, 'dummy crates are never shipped, so they cost nothing')
      ]);
    },
    explain: function (I, S) { return '<p>Σa = ' + S.sa + ', Σd = ' + S.sd + ' crates: a dummy ' + S.side + ' of ' + S.amt + ' crates at 0 € per crate. The balanced tableau has optimum ' + S.opt + ' € per morning (LP).</p>'; }
  });

  // ======================= north-west corner =======================
  function nwcPlans(I) { // every degenerate step branches: the basic 0 goes right or down
    var m = I.sup.length, n = I.dem.length, out = [];
    (function go(i, j, S, D, X) {
      var q = Math.min(S[i], D[j]); X[i][j] = q; S[i] -= q; D[j] -= q;
      if (i === m - 1 && j === n - 1) return out.push(X);
      if (S[i] === 0 && D[j] === 0) [[i, j + 1], [i + 1, j]].forEach(function (z) { var Y = cp(X); Y[z[0]][z[1]] = 0; go(i + 1, j + 1, S.slice(), D.slice(), Y); });
      else if (S[i] === 0) go(i + 1, j, S, D, X); else go(i, j + 1, S, D, X);
    })(0, 0, I.sup.slice(), I.dem.slice(), grid(m, n, null));
    return out;
  }
  function startStatement(I, rule) {
    return '<p>Bakeries ' + I.rows.join(', ') + ' (supply a in crates per morning), cafés ' + I.cols.join(', ') + ' (demand d in crates). The tableau is balanced' + (I.dummy >= 0 ? '; ' + I.cols[I.dummy] + ' is the dummy café' : '') + '. Costs in € per crate:</p>' + costTable(I) +
      '<ol><li>Build the start plan with the ' + rule + '. Write ' + TABLE_HOW(I, 'x', 'Each basic cell holds its crates (write 0 for a basic cell with 0 crates); leave non-basic cells empty.') + '</li><li>The cost of the start plan in € per morning.</li></ol>';
  }
  ColdRun.register({
    id: 'transport-nwc', topic: 'Transport', title: 'North-west corner start', tools: ['table', 'answers'],
    gen: function (rng, classic) { return classic ? ep4Balanced() : fresh(rng, true); },
    statement: function (I) { return startStatement(I, 'north-west corner rule'); },
    answers: function () { return [{ key: 'cost', label: 'Cost of the start plan', unit: '€ per morning' }]; },
    solve: function (I) { var P = nwcPlans(I); return { ids: [I.rows, I.cols], plans: P, cost: planCost(I, P[0]), opt: lpOpt(I) }; },
    perfectWork: function (S) { return planWork(S.ids, S.plans[0], { cost: String(S.cost) }); },
    check: function (I, W, S) {
      var items = [];
      planItems(I, W, S.plans, function (i, j, v, many) {
        return v === null ? 'the corner never reaches this cell: leave it empty' : v === 0 ? 'degenerate step: row and column ran out together, so a basic 0 keeps m + n − 1 basic cells' + (many ? ' (right or down both count)' : '') :
          'top-left open cell gets min(crates left in its row, crates still needed in its column)';
      }, items);
      items.push(M.item('Start plan cost', M.numEq(W.answers.cost, S.cost), S.cost + ' €', W.answers.cost, 'Σ crates × € per crate over the basic cells'));
      return M.score(items);
    },
    explain: function (I, S) { return '<p>NWC costs ' + S.cost + ' € per morning; the optimum (LP) is ' + S.opt + ' €.</p>'; }
  });

  // ======================= greedy =======================
  function greedyPlans(I) { // branch on every tie among the cheapest open cells; the dummy column goes last
    var m = I.sup.length, n = I.dem.length, out = [], seen = {}, degen = false;
    (function go(X, S, D) {
      var k = JSON.stringify(X); if (seen[k]) return; seen[k] = 1;
      var cand = [], best = Infinity;
      for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) if (S[i] > 0 && D[j] > 0) { var key = j === I.dummy ? 1e9 : I.c[i][j]; if (key < best) { best = key; cand = []; } if (key === best) cand.push([i, j]); }
      if (!cand.length) return out.push(X);
      cand.forEach(function (z) {
        var Y = cp(X), S2 = S.slice(), D2 = D.slice(), q = Math.min(S2[z[0]], D2[z[1]]);
        Y[z[0]][z[1]] = q; S2[z[0]] -= q; D2[z[1]] -= q;
        if (!S2[z[0]] && !D2[z[1]] && sum(S2)) degen = true;
        go(Y, S2, D2);
      });
    })(grid(m, n, null), I.sup.slice(), I.dem.slice());
    return { plans: out, degen: degen };
  }
  ColdRun.register({
    id: 'transport-greedy', topic: 'Transport', title: 'Greedy start (cheapest cell first)', tools: ['table', 'answers'],
    gen: function (rng, classic) {
      if (classic) return ep4Balanced();
      for (;;) { var I = fresh(rng, true); if (!greedyPlans(I).degen) return I; } // degenerate greedy draws are drawn again
    },
    statement: function (I) { return startStatement(I, 'greedy rule (always fill the cheapest open cell as far as possible' + (I.dummy >= 0 ? ', dummy cells last' : '') + ')'); },
    answers: function () { return [{ key: 'cost', label: 'Cost of the start plan', unit: '€ per morning' }]; },
    solve: function (I) {
      var P = greedyPlans(I).plans, costs = P.map(function (X) { return planCost(I, X); });
      return { ids: [I.rows, I.cols], plans: P, costs: costs.filter(function (c, k) { return costs.indexOf(c) === k; }), opt: lpOpt(I) };
    },
    perfectWork: function (S) { return planWork(S.ids, S.plans[0], { cost: String(S.costs[0]) }); },
    check: function (I, W, S) {
      var items = [];
      planItems(I, W, S.plans, function (i, j, v, many) {
        return v === null ? 'never the cheapest open cell while its row and column were both open: leave it empty' :
          (j === I.dummy ? 'dummy cells come last: they take what is left in the row' : 'cheapest open cell (' + I.c[i][j] + ' €) gets min(crates left in its row, crates still needed in its column)') + (many ? '; ties may go in any order' : '');
      }, items);
      items.push(M.item('Start plan cost', S.costs.some(function (c) { return M.numEq(W.answers.cost, c); }), S.costs.join(' or ') + ' €', W.answers.cost, 'Σ crates × € per crate over the basic cells'));
      return M.score(items);
    },
    explain: function (I, S) { return '<p>Greedy costs ' + S.costs.join(' or ') + ' € per morning; the optimum (LP) is ' + S.opt + ' €.</p>'; }
  });

  // ======================= MODI step =======================
  function potentials(I, X) { // u_i + v_j = c_ij on basic cells, v1 = 0
    var m = I.sup.length, n = I.dem.length, U = new Array(m).fill(null), V = new Array(n).fill(null); V[0] = 0;
    for (var k = 0; k < m + n; k++) for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) if (X[i][j] !== null) {
      if (U[i] === null && V[j] !== null) U[i] = I.c[i][j] - V[j];
      if (V[j] === null && U[i] !== null) V[j] = I.c[i][j] - U[i];
    }
    return { u: U, v: V };
  }
  function loop(X, ei, ej) { // basic cells on the cycle from row ei to column ej; even positions lose Δ
    var m = X.length, n = X[0].length, prev = {}, q = ['r' + ei]; prev['r' + ei] = null;
    while (q.length) {
      var x = q.shift(); if (x === 'c' + ej) break;
      var isR = x[0] === 'r', k = +x.slice(1);
      for (var t = 0; t < (isR ? n : m); t++) { var i = isR ? k : t, j = isR ? t : k, y = isR ? 'c' + j : 'r' + i; if (X[i][j] !== null && !(y in prev)) { prev[y] = [x, i, j]; q.push(y); } }
    }
    var cells = [], cur = 'c' + ej; while (prev[cur]) { cells.push([prev[cur][1], prev[cur][2]]); cur = prev[cur][0]; }
    return cells.reverse();
  }
  function pivot(I, X, e) {
    var L = loop(X, e[0], e[1]), minus = L.filter(function (_, k) { return k % 2 === 0; }), d = Math.min.apply(null, minus.map(function (p) { return X[p[0]][p[1]]; }));
    var leaves = minus.filter(function (p) { return X[p[0]][p[1]] === d; }), Y = cp(X);
    Y[e[0]][e[1]] = d; L.forEach(function (p, k) { Y[p[0]][p[1]] += k % 2 === 0 ? -d : d; });
    Y[leaves[0][0]][leaves[0][1]] = null;
    return { enter: e, delta: d, ties: leaves.length, leave: leaves[0], X: Y, cost: planCost(I, Y) };
  }
  function modi(I) {
    var P = potentials(I, I.start), F = I.start.map(function (r, i) { return r.map(function (x, j) { return x === null ? P.u[i] + P.v[j] - I.c[i][j] : null; }); });
    var mx = Math.max.apply(null, [].concat.apply([], F).filter(function (f) { return f !== null; })), steps = [];
    F.forEach(function (r, i) { r.forEach(function (f, j) { if (f === mx) steps.push(pivot(I, I.start, [i, j])); }); });
    return { u: P.u, v: P.v, F: F, fmax: mx, steps: steps, cost0: planCost(I, I.start) };
  }
  function cellRef(I, s) { // 'B1-C2', 'B1→C2', 'b1 c2' -> [i, j] or null
    s = String(s || '').toUpperCase().replace(/\s+/g, '');
    var i = I.rows.filter(function (r) { return s.indexOf(r) >= 0; }), j = I.cols.filter(function (c) { return s.indexOf(c) >= 0; });
    return i.length === 1 && j.length === 1 ? [I.rows.indexOf(i[0]), I.cols.indexOf(j[0])] : null;
  }
  ColdRun.register({
    id: 'transport-modi', topic: 'Transport', title: 'MODI step: u, v, f and the next tableau', tools: ['table', 'answers'],
    gen: function (rng, classic) {
      if (classic) return EP5;
      for (;;) { // start = NWC (basic 0 to the right); reject optimal starts, Δ = 0 and tied leaving cells
        var I = fresh(rng, false); I.start = nwcPlans(I)[0];
        var r = modi(I);
        if (r.fmax > 0 && r.steps.every(function (s) { return s.delta > 0 && s.ties === 1; })) return I;
      }
    },
    statement: function (I) {
      return '<p>Bakeries ' + I.rows.join(', ') + ' (supply a in crates per morning), cafés ' + I.cols.join(', ') + ' (demand d in crates). The start plan below is basic: every cell with a bold number is basic (a bold 0 is a basic cell with 0 crates). Crates in bold, cost in € per crate in brackets:</p>' + costTable(I, I.start) +
        '<p>Do one MODI step. Potentials u<sub>i</sub>, v<sub>j</sub> satisfy u<sub>i</sub> + v<sub>j</sub> = c<sub>ij</sub> on the basic cells, with v<sub>1</sub> = 0; f<sub>ij</sub> = u<sub>i</sub> + v<sub>j</sub> − c<sub>ij</sub>; the entering cell has the largest f.</p><ol>' +
        '<li>The cost of the start plan in € per morning.</li><li>All u<sub>i</sub> and v<sub>j</sub> in € per crate.</li>' +
        '<li>The f table: ' + TABLE_HOW(I, 'f', 'f in € per crate in every non-basic cell; leave basic cells empty.') + '</li>' +
        '<li>The entering cell (e.g. ' + I.rows[0] + '-' + I.cols[1] + ') and Δ in crates.</li>' +
        '<li>The next tableau: ' + TABLE_HOW(I, 'x', 'Basic cells hold their crates (0 for a basic cell with 0 crates); leave non-basic cells empty.') + '</li>' +
        '<li>The cost of the next tableau, and the optimal cost once MODI stops, both in € per morning.</li></ol>';
    },
    answers: function (I) {
      return [{ key: 'cost0', label: 'Cost of the start plan', unit: '€ per morning' }]
        .concat(I.rows.map(function (r, i) { return { key: 'u' + (i + 1), label: 'u' + (i + 1), unit: '€ per crate' }; }))
        .concat(I.cols.map(function (c, j) { return { key: 'v' + (j + 1), label: 'v' + (j + 1), unit: '€ per crate' }; }))
        .concat([{ key: 'enter', label: 'Entering cell', unit: '' }, { key: 'delta', label: 'Δ', unit: 'crates' }, { key: 'cost1', label: 'Cost of the next tableau', unit: '€ per morning' }, { key: 'opt', label: 'Optimal cost', unit: '€ per morning' }]);
    },
    solve: function (I) { var r = modi(I); r.opt = lpOpt(I); r.ids = [I.rows, I.cols]; return r; },
    perfectWork: function (S) {
      var s = S.steps[0], A = { cost0: String(S.cost0), delta: String(s.delta), cost1: String(s.cost), opt: String(S.opt) };
      S.u.forEach(function (x, i) { A['u' + (i + 1)] = String(x); }); S.v.forEach(function (x, j) { A['v' + (j + 1)] = String(x); });
      A.enter = S.ids[0][s.enter[0]] + '-' + S.ids[1][s.enter[1]];
      function tab(key, Z) { return { head: [key].concat(S.ids[1]), rows: Z.map(function (r, i) { return [S.ids[0][i]].concat(r.map(function (v) { return v === null ? '' : String(v); })); }) }; }
      return { tables: [tab('f', S.F), tab('x', s.X)], tokens: [], graph: { edges: [], nodes: [] }, tree: [], answers: A };
    },
    check: function (I, W, S) {
      var A = W.answers, items = [], ent = cellRef(I, A.enter), gx = grab(I, W, 'x');
      items.push(M.item('Start plan cost', M.numEq(A.cost0, S.cost0), S.cost0 + ' €', A.cost0, 'Σ crates × € per crate over the basic cells'));
      S.u.forEach(function (x, i) { items.push(M.item('u' + (i + 1), M.numEq(A['u' + (i + 1)], x), x, A['u' + (i + 1)], 'from u + v = c on a basic cell of row ' + I.rows[i] + ', starting at v1 = 0')); });
      S.v.forEach(function (x, j) { items.push(M.item('v' + (j + 1), M.numEq(A['v' + (j + 1)], x), x, A['v' + (j + 1)], j ? 'from u + v = c on a basic cell of column ' + I.cols[j] : 'fixed: v1 = 0')); });
      tabItems(I, grab(I, W, 'f'), 'f table', function (i, j) {
        var f = S.F[i][j];
        return f === null ? { want: '(empty)', ok: blank, why: 'basic cell: f = 0 by construction, leave it empty' } :
          { want: String(f), ok: function (g) { return !blank(g) && M.numEq(g, f); }, why: 'u' + (i + 1) + ' + v' + (j + 1) + ' − c = ' + S.u[i] + ' + ' + S.v[j] + ' − ' + I.c[i][j] };
      }, items);
      // follow the player's entering cell when it is a valid tie; otherwise the tied step whose tableau matches best
      var st = S.steps.filter(function (s) { return ent && s.enter[0] === ent[0] && s.enter[1] === ent[1]; })[0], bs = -1;
      if (!st) S.steps.forEach(function (s) { var k = 0; s.X.forEach(function (r, i) { r.forEach(function (v, j) { if (cellOk(gx.cell(i, j), v)) k++; }); }); if (k > bs) { bs = k; st = s; } });
      var names = S.steps.map(function (s) { return I.rows[s.enter[0]] + '-' + I.cols[s.enter[1]]; });
      items.push(M.item('Entering cell', !!ent && S.steps.some(function (s) { return s.enter[0] === ent[0] && s.enter[1] === ent[1]; }), names.join(' or '), A.enter, 'the non-basic cell with the largest f (+' + S.fmax + ' € per crate)'));
      items.push(M.item('Δ', M.numEq(A.delta, st.delta), st.delta + ' crates', A.delta, 'smallest load on the −Δ cells of the loop; ' + I.rows[st.leave[0]] + '→' + I.cols[st.leave[1]] + ' leaves'));
      tabItems(I, gx, 'Next tableau', function (i, j) {
        var v = st.X[i][j], e = i === st.enter[0] && j === st.enter[1];
        return { want: v === null ? '(empty)' : String(v), ok: function (g) { return cellOk(g, v); },
          why: e ? 'entering cell gets Δ = ' + st.delta : v === null ? (i === st.leave[0] && j === st.leave[1] ? 'leaving cell: dropped to 0 and leaves the basis' : 'non-basic: stays empty') : 'old load ± Δ if on the loop, else unchanged' };
      }, items);
      items.push(M.item('Cost of the next tableau', M.numEq(A.cost1, st.cost), st.cost + ' €', A.cost1, 'old cost − f × Δ = ' + S.cost0 + ' − ' + S.fmax + ' × ' + st.delta));
      items.push(M.item('Optimal cost', M.numEq(A.opt, S.opt), S.opt + ' €', A.opt, 'repeat MODI steps until every f ≤ 0'));
      return M.score(items);
    },
    explain: function (I, S) { var s = S.steps[0]; return '<p>f is largest (+' + S.fmax + ') on ' + I.rows[s.enter[0]] + '-' + I.cols[s.enter[1]] + '; Δ = ' + s.delta + ' crates: ' + S.cost0 + ' → ' + s.cost + ' €. MODI ends at ' + S.opt + ' € per morning.</p>'; }
  });
})();
