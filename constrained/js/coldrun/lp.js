/* Cold Run generators: linear programming.
   lp-model      : the pallet word problem as an LP, built from tokens (Episode 1 pallets).
   lp-graph      : graphical LP: mark the corners of the feasible region, give the optimum.
   simplex-table : every primal simplex tableau of the pallet LP (G.simplexCore), θ column included.
   simplex-bigm  : Big-M start tableau of the factory model with a ≥ and an = row (Episode 2), first pivot, optimum.
   shadow-price  : simplex multipliers of the pallet LP and a buy / don't buy decision. */
(function () {
  var M = ColdRun.M;
  function ascii(s) { return String(s).replace(/[₀-₉]/g, function (d) { return '₀₁₂₃₄₅₆₇₈₉'.indexOf(d); }).trim().toLowerCase(); }
  function neg(n) { return n < 0 ? '−' + -n : String(n); }
  function r6(v) { return Math.round(v * 1e6) / 1e6; }
  function blank(s) { return /^[-–—]?$/.test(String(s || '').trim()); }
  function term(k, v, first) { return (k < 0 ? (first ? '−' : ' − ') : first ? '' : ' + ') + (Math.abs(k) === 1 ? '' : Math.abs(k)) + v; }
  function linStr(a, vars) { var s = ''; a.forEach(function (k, j) { if (k) s += term(k, vars[j], !s); }); return s || '0'; }

  // ======================= the pallet LP (Episodes 1 and 2) =======================
  // max c·x  s.t.  x1 + x2 ≤ b0 (pallet spaces), x1 + w·x2 ≤ b1 (tonnes), x ≥ 0
  var RES = [{ name: 'pallet spaces', u: 'space', us: 'spaces' }, { name: 'payload', u: 't', us: 't' }];
  function lpOf(I) { return { sense: 'max', c: I.c, A: I.A, ops: ['<=', '<='], b: I.b }; }
  // every intersection of two boundary lines (constraints and axes) in the first quadrant; letters by x, then y
  function points(I) {
    var L = I.A.map(function (a, i) { return [a[0], a[1], I.b[i]]; }).concat([[1, 0, 0], [0, 1, 0]]), P = [];
    for (var i = 0; i < L.length; i++) for (var j = i + 1; j < L.length; j++) {
      var p = L[i], q = L[j], det = p[0] * q[1] - p[1] * q[0];
      if (!det) continue;
      var x = r6((p[2] * q[1] - p[1] * q[2]) / det), y = r6((p[0] * q[2] - p[2] * q[0]) / det);
      if (x < 0 || y < 0 || P.some(function (o) { return o.x === x && o.y === y; })) continue;
      P.push({ x: x, y: y, feas: I.A.every(function (a, k) { return a[0] * x + a[1] * y <= I.b[k] + 1e-9; }), F: r6(I.c[0] * x + I.c[1] * y) });
    }
    P.sort(function (a, b) { return a.x - b.x || a.y - b.y; });
    P.forEach(function (o, k) { o.id = 'ABCDEFGH'[k]; });
    return P;
  }
  function tieFree(I) { // one optimal corner and no ties on the standard simplex path
    var best = points(I).filter(function (p) { return p.feas; }).map(function (p) { return p.F; }).sort(function (a, b) { return b - a; });
    if (best[0] === best[1]) return false;
    var S = G.simplexCore, T = S.init(I);
    for (var k = 0; k < 10 && !S.isOptimal(T); k++) {
      var e = S.entering(T), l = e.length === 1 ? S.leaving(T, e[0]) : [];
      if (l.length !== 1) return false;
      T = S.pivot(T, l[0], e[0]);
    }
    return true;
  }
  function pallets(rng, classic) {
    if (classic) { var D = G.lpData.pallets; return { c: D.c.slice(), A: D.cons.map(function (k) { return k.a.slice(); }), b: D.cons.map(function (k) { return k.b; }), deal: { r: 0, p: 16 } }; }
    for (;;) {
      var w = rng.int(2, 4), j = rng.int(1, 5), k = rng.int(1, 4), I = { c: [5 * rng.int(2, 8), 5 * rng.int(2, 12)], A: [[1, 1], [1, w]], b: [j + k, j + w * k] };
      if (I.c[0] === I.c[1] || !tieFree(I)) continue;
      var r = rng.int(0, 1), pi = ORSolver.solveLP(lpOf(I)).duals[r], p = pi > 0 ? Math.max(1, Math.round(pi) + rng.pick([-3, -2, -1, 1, 2, 3])) : rng.int(1, 5);
      if (Math.abs(p - pi) < 1e-9) continue;
      I.deal = { r: r, p: p };
      return I;
    }
  }
  function story(I) {
    var w = I.A[1][1];
    return '<p>A truck has <b>' + I.b[0] + ' free pallet spaces</b> and <b>' + I.b[1] + ' t</b> of free payload. Two freight offers, any quantity of either:</p>' +
      '<table class="tb tight"><tr><th>offer</th><th>pallet spaces per pallet</th><th>weight per pallet</th><th>pays per pallet</th></tr>' +
      '<tr><td>1 · light</td><td>1</td><td>' + I.A[1][0] + ' t</td><td>€' + I.c[0] + '</td></tr><tr><td>2 · heavy</td><td>1</td><td>' + w + ' t</td><td>€' + I.c[1] + '</td></tr></table>';
  }
  function model(I) {
    return '<pre class="mono" style="margin:6px 0">max F = ' + linStr(I.c, ['x1', 'x2']) + '   (€)\n  ' + linStr(I.A[0], ['x1', 'x2']) + ' ≤ ' + I.b[0] + '   (pallet spaces)\n  ' +
      linStr(I.A[1], ['x1', 'x2']) + ' ≤ ' + I.b[1] + '   (t)\n  x1, x2 ≥ 0   (pallets)</pre>';
  }
  var VARS = '<p>x1 = pallets of offer 1 loaded, x2 = pallets of offer 2 loaded; F = revenue in €.</p>';
  function optAnswers() { return [{ key: 'x1', label: 'x1*', unit: 'pallets' }, { key: 'x2', label: 'x2*', unit: 'pallets' }, { key: 'F', label: 'F*', unit: '€' }]; }
  function optItems(W, S, why) {
    return [M.item('x1*', M.numEq(W.answers.x1, S.x[0]), S.x[0] + ' pallets', W.answers.x1, why),
      M.item('x2*', M.numEq(W.answers.x2, S.x[1]), S.x[1] + ' pallets', W.answers.x2, why),
      M.item('F*', M.numEq(W.answers.F, S.obj), '€' + S.obj, W.answers.F, 'F = ' + S.c[0] + '·x1 + ' + S.c[1] + '·x2 at the optimum')];
  }
  function lpSolve(I) { var r = ORSolver.solveLP(lpOf(I)); return { c: I.c, x: r.x, obj: r.obj, duals: r.duals }; }

  // ======================= LP modelling with tokens =======================
  var DOM = ['x1 , x2 ≥ 0', 'x2 , x1 ≥ 0', 'x1 x2 ≥ 0', 'x1 ≥ 0 , x2 ≥ 0', 'x1 ≥ 0 x2 ≥ 0'];
  var LINES = ['Objective', 'Pallet spaces', 'Payload', 'Domain'];
  ColdRun.register({
    id: 'lp-model', topic: 'Linear programming', title: 'Pallet load as an LP', tools: ['tokens'],
    gen: pallets,
    statement: function (I) {
      return story(I) + VARS + '<p>Write the LP that maximises revenue, one token line each:</p><ol><li><b>Objective</b> (written out with the numbers).</li><li><b>Pallet spaces</b> constraint.</li><li><b>Payload</b> constraint (t).</li><li><b>Domain</b> of the variables.</li></ol>';
    },
    board: function (I) {
      var nums = [0, 1, 2, 3, 4, I.A[1][1], I.b[0], I.b[1], I.c[0], I.c[1], I.b[0] + I.b[1], I.c[0] + I.c[1]].filter(function (v, k, a) { return a.indexOf(v) === k; }).sort(function (a, b) { return a - b; }).map(String);
      return { lines: LINES, palette: ['max', 'min', 'F', '=', '≤', '≥', '+', '−', '·', ',', '≥ 0', 'x1', 'x2'].concat(nums) };
    },
    solve: function (I) { return { c: I.c, A: I.A, b: I.b }; },
    perfectWork: function (S) {
      var w = S.A[1][1];
      return { tables: [], graph: { edges: [], nodes: [] }, tree: [], answers: {}, tokens: [
        { label: 'Objective', items: ['max', 'F', '=', String(S.c[0]), '·', 'x1', '+', String(S.c[1]), '·', 'x2'] },
        { label: 'Pallet spaces', items: ['x1', '+', 'x2', '≤', String(S.b[0])] },
        { label: 'Payload', items: ['x1', '+', String(w), '·', 'x2', '≤', String(S.b[1])] },
        { label: 'Domain', items: ['x1', ',', 'x2', '≥ 0'] }] };
    },
    check: function (I, W, S) {
      var items = [], ob = M.line(W, 'Objective'), rest = ob[0] === 'max' ? ob.slice(ob[1] === 'F' && ob[2] === '=' ? 3 : 1) : null, ex = rest && M.lin(rest);
      var okObj = !!(ex && ex.op === null && Math.abs(ex.rhs) < 1e-9 && Object.keys(ex.c).length === 2 && ex.c.x1 === S.c[0] && ex.c.x2 === S.c[1]);
      items.push(M.item('Objective', okObj, 'max F = ' + linStr(S.c, ['x1', 'x2']), ob.join(' '), ob[0] === 'min' ? 'revenue is maximised' : 'revenue in €: price per pallet × pallets, summed over both offers'));
      ['Pallet spaces', 'Payload'].forEach(function (lbl, i) {
        var got = M.line(W, lbl), want = { c: { x1: S.A[i][0], x2: S.A[i][1] }, op: '<=', rhs: S.b[i] };
        items.push(M.item(lbl, M.rowEq(M.lin(got), want), linStr(S.A[i], ['x1', 'x2']) + ' ≤ ' + S.b[i], got.join(' '),
          i ? 'tonnes used (' + S.A[1][0] + ' t per light, ' + S.A[1][1] + ' t per heavy pallet) ≤ ' + S.b[1] + ' t' : 'every pallet takes one space, at most ' + S.b[0] + ' spaces'));
      });
      var dm = M.line(W, 'Domain');
      items.push(M.item('Domain', M.seqEq(dm, DOM), DOM[0], dm.join(' '), 'no negative pallets: x1, x2 ≥ 0'));
      return M.score(items);
    },
    explain: function (I, S) { return model(S); }
  });

  // ======================= graphical LP: corners and optimum =======================
  ColdRun.register({
    id: 'lp-graph', topic: 'Linear programming', title: 'Graphical LP: corners and optimum', tools: ['graph', 'answers'],
    gen: pallets,
    statement: function (I) {
      return story(I) + VARS + model(I) + '<p>The sketch shows the two constraint lines and every point where two boundary lines (constraints or axes) meet, x1 across, x2 up.</p>' +
        '<ol><li>Mark <b>every corner of the feasible region</b> in the sketch, and no other point.</li><li>Give the optimal load x1*, x2* (pallets) and the revenue F* (€).</li></ol>';
    },
    answers: optAnswers,
    sketch: function (I) {
      var P0 = points(I), X = Math.max.apply(null, P0.map(function (p) { return p.x; })) * 1.12, Y = Math.max.apply(null, P0.map(function (p) { return p.y; })) * 1.12, nodes = {};
      function at(x, y) { return [x / X, 1 - y / Y]; }
      P0.forEach(function (p) { nodes[p.id] = at(p.x, p.y); });
      return { nodes: nodes, edges: [], directed: false, extra: function (P) {
        var o = '', O = P(at(0, 0)), step = X > 12 ? 2 : 1;
        for (var t = step; t < X; t += step) { var q = P(at(t, 0)); o += '<line x1="' + q[0] + '" y1="' + O[1] + '" x2="' + q[0] + '" y2="' + (O[1] + 5) + '" stroke="#1b1b1e"/><text x="' + q[0] + '" y="' + (O[1] + 18) + '" font-size="11" text-anchor="middle">' + t + '</text>'; }
        for (t = step; t < Y; t += step) { q = P(at(0, t)); o += '<line x1="' + (O[0] - 5) + '" y1="' + q[1] + '" x2="' + O[0] + '" y2="' + q[1] + '" stroke="#1b1b1e"/><text x="' + (O[0] - 8) + '" y="' + (q[1] + 4) + '" font-size="11" text-anchor="end">' + t + '</text>'; }
        var xe = P(at(X, 0)), ye = P(at(0, Y));
        o += '<line x1="' + O[0] + '" y1="' + O[1] + '" x2="' + xe[0] + '" y2="' + xe[1] + '" stroke="#1b1b1e" stroke-width="2"/><line x1="' + O[0] + '" y1="' + O[1] + '" x2="' + ye[0] + '" y2="' + ye[1] + '" stroke="#1b1b1e" stroke-width="2"/>' +
          '<text x="' + (xe[0] - 4) + '" y="' + (xe[1] - 8) + '" font-size="13" text-anchor="end">x1</text><text x="' + (ye[0] + 8) + '" y="' + (ye[1] + 4) + '" font-size="13">x2</text>';
        I.A.forEach(function (a, i) {
          var p = P(at(I.b[i] / a[0], 0)), q = P(at(0, I.b[i] / a[1])), col = i ? '#b88317' : '#1d4e5a';
          o += '<line x1="' + p[0] + '" y1="' + p[1] + '" x2="' + q[0] + '" y2="' + q[1] + '" stroke="' + col + '" stroke-width="3" stroke-dasharray="8 4"/>' +
            '<text x="' + (xe[0] - 4) + '" y="' + (ye[1] + 18 * i) + '" font-size="13" text-anchor="end" fill="' + col + '" font-weight="700">- - (' + (i + 1) + ') ' + RES[i].name + '</text>';
        });
        return o;
      } };
    },
    solve: function (I) { var S = lpSolve(I); S.pts = points(I); return S; },
    perfectWork: function (S) {
      return { tables: [], tokens: [], tree: [], graph: { edges: [], nodes: S.pts.filter(function (p) { return p.feas; }).map(function (p) { return p.id; }) },
        answers: { x1: String(S.x[0]), x2: String(S.x[1]), F: String(S.obj) } };
    },
    check: function (I, W, S) {
      var marked = W.graph.nodes || [], items = S.pts.map(function (p) {
        var on = marked.indexOf(p.id) >= 0, bad = I.A.map(function (a, k) { var v = r6(a[0] * p.x + a[1] * p.y); return v > I.b[k] + 1e-9 ? '(' + (k + 1) + ') gives ' + v + ' > ' + I.b[k] + ' ' + RES[k].us : ''; }).filter(Boolean);
        return M.item('Point ' + p.id, on === p.feas, p.feas ? 'marked' : 'not marked', on ? 'marked' : 'not marked',
          '(' + p.x + ', ' + p.y + ') ' + (p.feas ? 'meets every constraint: a corner, F = €' + p.F : 'outside the region: ' + bad.join(', ')));
      });
      return M.score(items.concat(optItems(W, S, 'the corner with the largest F')));
    },
    explain: function (I, S) { return '<p>Corners: ' + S.pts.filter(function (p) { return p.feas; }).map(function (p) { return p.id + ' (' + p.x + ', ' + p.y + ') €' + p.F; }).join(' · ') + '.</p>'; }
  });

  // ======================= primal simplex tableaux =======================
  var TCOLS = ['x1', 'x2', 's1', 's2', 'b'];
  function tabRows(S) { // flat list of expected rows: {k, bv, cells:{col: string ('' = blank)}, why}
    var out = [];
    S.path.forEach(function (T, k) {
      var last = k === S.path.length - 1, l = last ? -1 : G.simplexCore.entering(T)[0], th = last ? [] : G.simplexCore.ratios(T, l);
      var how = k ? 'tableau ' + (k + 1) + ': pivot step of tableau ' + k : 'start: slack basis, F row z_j = −c_j';
      T.rows.forEach(function (r, i) {
        var c = {}; r.a.forEach(function (v, j) { c[TCOLS[j]] = v.toString(); }); c.b = r.b.toString(); c['θ'] = th[i] ? th[i].toString() : '';
        out.push({ k: k, bv: ascii(T.names[r.bv]), cells: c, why: how, thWhy: last ? 'optimal tableau: no ratio test' : th[i] ? 'θ = b / a in the pivot column ' + ascii(T.names[l]) : 'entry ≤ 0 in the pivot column: no ratio' });
      });
      var z = {}; T.z.forEach(function (v, j) { z[TCOLS[j]] = v.toString(); }); z.b = T.zval.toString(); z['θ'] = '';
      out.push({ k: k, bv: 'F', cells: z, why: how, thWhy: 'the F row has no ratio' });
    });
    return out;
  }
  ColdRun.register({
    id: 'simplex-table', topic: 'Linear programming', title: 'Simplex tableaux', tools: ['table', 'answers'],
    gen: pallets,
    statement: function (I) {
      return story(I) + VARS + model(I) + '<p>Solve with the primal simplex. Slack s1 belongs to the spaces row, s2 to the payload row. Pivot column: the most negative z<sub>j</sub>; pivot row: the smallest θ.</p>' +
        '<ol><li>One table with columns <span class="mono">BV, x1, x2, s1, s2, b, θ</span>. Write every tableau, one below the other: the s1 row, the s2 row (each row keeps its place after a pivot), then the objective row with BV <span class="mono">F</span>, holding z<sub>j</sub> (start: −c<sub>j</sub>) and F in column b. ' +
        'θ = b<sub>i</sub> / a<sub>i</sub> for the pivot column of that tableau; leave θ blank where it does not apply (entry ≤ 0, F row, final tableau).</li><li>Give x1*, x2* (pallets) and F* (€).</li></ol>';
    },
    answers: optAnswers,
    solve: function (I) {
      var r = G.simplexCore.solve(I), S = { c: I.c, path: r.path, x: r.x.map(function (v) { return v.val(); }), obj: r.F.val() };
      S.rows = tabRows(S); delete S.path; return S;
    },
    perfectWork: function (S) {
      return { tokens: [], graph: { edges: [], nodes: [] }, tree: [], answers: { x1: String(S.x[0]), x2: String(S.x[1]), F: String(S.obj) },
        tables: [{ head: ['BV'].concat(TCOLS, ['θ']), rows: S.rows.map(function (r) { return [r.bv].concat(TCOLS.concat(['θ']).map(function (c) { return r.cells[c]; })); }) }] };
    },
    check: function (I, W, S) {
      var T = M.findTable(W, ['BV'].concat(TCOLS)), items = [], th = T && (T.col('θ') >= 0 ? 'θ' : 'theta');
      S.rows.forEach(function (row, n) {
        var r = T && T.rows[n], miss = !T ? 'no table with columns BV, ' + TCOLS.join(', ') + ' found' : !r ? 'row missing' : '', tag = 'Tableau ' + (row.k + 1) + ' · ' + row.bv + ' · ';
        var g = r ? T.get(r, 'BV') : '';
        items.push(M.item(tag + 'BV', !miss && (ascii(g) === row.bv.toLowerCase() || (row.bv === 'F' && /^z$/i.test(g))), row.bv, g, miss || (row.bv === 'F' ? 'objective row last' : 'basic variable of this row')));
        TCOLS.concat(['θ']).forEach(function (c) {
          var e = row.cells[c], got = r ? T.get(r, c === 'θ' ? th : c) : '';
          items.push(M.item(tag + c, !miss && (e === '' ? blank(got) : M.numEq(got, M.num(e))), e === '' ? 'blank' : e, got, miss || (c === 'θ' ? row.thWhy : row.why)));
        });
      });
      return M.score(items.concat(optItems(W, S, 'read from the final tableau: b of the row where the variable is basic, 0 if non-basic')));
    },
    explain: function (I, S) { return '<p>Optimal after ' + (S.rows.length / 3 - 1) + ' pivot(s): x* = (' + S.x.join(', ') + '), F* = €' + S.obj + '.</p>'; }
  });

  // ======================= Big-M start tableau (factory model, Episode 2) =======================
  var BCOLS = ['x1', 'x2', 's1', 's2', 's3', 's4', 'k1', 's5', 's6'];
  function factory(rng, classic) {
    var D = G.nonstdData;
    if (classic) return { c: D.c.slice(), A: D.A.slice(0, 3).map(function (a) { return a.slice(); }), b: D.b.slice(0, 3), L: D.b[3], r: -D.A[4][0] };
    for (;;) {
      var I = { c: [rng.int(6, 15), rng.int(5, 12)], A: D.A.slice(0, 3).map(function (a) { return a.map(function (v) { return Math.max(1, v + rng.int(-1, 1)); }); }),
        b: D.b.slice(0, 3).map(function (v) { return v + 5 * rng.int(-2, 2); }), L: rng.int(6, 14), r: rng.int(2, 3) };
      if (I.c[0] === I.c[1] || ORSolver.solveLP(bigLP(I)).status !== 'optimal') continue;
      if (pivotOf(start(I)).rows.length === 1) return I;
    }
  }
  function bigLP(I) { return { sense: 'max', c: I.c, A: I.A.concat([[1, 1], [-I.r, 1]]), ops: ['<=', '<=', '<=', '>=', '='], b: I.b.concat([I.L, 0]) }; }
  // cells are [constant, M coefficient]; rows s1 s2 s3 k1 s5 s6, then the cleaned z row
  function start(I) {
    function row(bv, a, b) { return { bv: bv, a: a.map(function (v) { return [v, 0]; }), b: [b, 0] }; }
    var e = function (k) { return [0, 0, 0, 0, 0, 0, 0, 0, 0].map(function (_, j) { return j === k ? 1 : 0; }); }, rows = [];
    I.A.forEach(function (a, i) { var u = e(2 + i); u[0] = a[0]; u[1] = a[1]; rows.push(row('s' + (i + 1), u, I.b[i])); });
    rows.push(row('k1', [1, 1, 0, 0, 0, -1, 1, 0, 0], I.L), row('s5', [I.r, -1, 0, 0, 0, 0, 0, 1, 0], 0), row('s6', [-I.r, 1, 0, 0, 0, 0, 0, 0, 1], 0));
    var k = rows[3], z = BCOLS.map(function (_, j) { return [j < 2 ? -I.c[j] : 0, (j === 6 ? 1 : 0) - k.a[j][0]]; }); // raw −c (+M under k1), minus M × k1 row
    rows.push({ bv: 'z', a: z, b: [0, -I.L] });
    return rows;
  }
  function pivotOf(rows) {
    var z = rows[rows.length - 1].a, l = 0;
    z.forEach(function (v, j) { if (v[1] < z[l][1] || (v[1] === z[l][1] && v[0] < z[l][0])) l = j; });
    var th = rows.slice(0, -1).map(function (r) { return r.a[l][0] > 0 ? r.b[0] / r.a[l][0] : Infinity; }), m = Math.min.apply(null, th);
    return { col: l, th: th, rows: th.map(function (t, i) { return t === m ? i : -1; }).filter(function (i) { return i >= 0; }) };
  }
  function fmtM(v) {
    var a = v[0], b = v[1], m = b ? (b === 1 ? 'M' : b === -1 ? '−M' : neg(b) + 'M') : '';
    if (!b) return neg(a);
    return a ? neg(a) + (b > 0 ? ' + ' : ' − ') + (Math.abs(b) === 1 ? '' : Math.abs(b)) + 'M' : m;
  }
  function parseM(s) { // "−12 − M", "-M-12", "M", "-10M", "0" -> [const, M coef]; null if unreadable
    s = String(s || '').replace(/[−–]/g, '-').replace(/[\s·*]/g, '');
    if (!s || !/^[+-]?[^+-]+([+-][^+-]+)*$/.test(s)) return null;
    var out = [0, 0], ok = true;
    s.match(/[+-]?[^+-]+/g).forEach(function (t) {
      var isM = /m$/i.test(t), q = isM ? t.slice(0, -1) : t, n = q === '' || q === '+' ? 1 : q === '-' ? -1 : M.num(q);
      if (isNaN(n)) ok = false; else out[isM ? 1 : 0] += n;
    });
    return ok ? out : null;
  }
  ColdRun.register({
    id: 'simplex-bigm', topic: 'Linear programming', title: 'Big-M start tableau', tools: ['table', 'answers'],
    gen: factory,
    statement: function (I) {
      var H = ['parts manufacturing', 'pre-assembly', 'final assembly'];
      return '<p>A factory makes x1 items of product A (€' + I.c[0] + ' each) and x2 items of product B (€' + I.c[1] + ' each). Machine hours:</p>' +
        '<table class="tb tight"><tr><th>stage</th><th>h per A</th><th>h per B</th><th>h available</th></tr>' + I.A.map(function (a, i) { return '<tr><td>' + H[i] + '</td><td>' + a[0] + '</td><td>' + a[1] + '</td><td>' + I.b[i] + '</td></tr>'; }).join('') + '</table>' +
        '<p>Contract clauses: at least <b>' + I.L + ' items</b> in total (x1 + x2 ≥ ' + I.L + '), and exactly <b>' + I.r + ' B per A</b> (x2 = ' + I.r + 'x1). Maximise revenue z in €.</p>' +
        '<p>Formulation: slacks s1, s2, s3 for the machine rows; the ≥ row becomes x1 + x2 − s4 + k1 = ' + I.L + ' with surplus s4 and artificial k1; the = row is split into ' + I.r + 'x1 − x2 + s5 = 0 and −' + I.r + 'x1 + x2 + s6 = 0. Big-M objective: max z = ' + I.c[0] + 'x1 + ' + I.c[1] + 'x2 − M·k1.</p>' +
        '<ol><li>The Big-M start tableau: one table with columns <span class="mono">BV, ' + BCOLS.join(', ') + ', b</span>, rows s1, s2, s3, k1, s5, s6 in this order, then the row <span class="mono">z</span> with z<sub>j</sub> (start −c<sub>j</sub>) <b>already cleaned</b> so it is 0 under every basic variable, and z in column b. Write M terms like <span class="mono">−12 − M</span> or <span class="mono">−10M</span>.</li>' +
        '<li>The first pivot: entering and leaving variable (most negative z<sub>j</sub>, M part first; smallest θ).</li><li>The optimum x1*, x2* (items) and z* (€).</li></ol>';
    },
    answers: function () {
      return [{ key: 'enter', label: 'Entering variable', unit: '' }, { key: 'leave', label: 'Leaving variable', unit: '' },
        { key: 'x1', label: 'x1*', unit: 'items' }, { key: 'x2', label: 'x2*', unit: 'items' }, { key: 'z', label: 'z*', unit: '€' }];
    },
    solve: function (I) {
      var rows = start(I), pv = pivotOf(rows), r = ORSolver.solveLP(bigLP(I));
      return { rows: rows, enter: BCOLS[pv.col], leave: rows[pv.rows[0]].bv, th: pv.th[pv.rows[0]], x: r.x, obj: r.obj, L: I.L };
    },
    perfectWork: function (S) {
      return { tokens: [], graph: { edges: [], nodes: [] }, tree: [], answers: { enter: S.enter, leave: S.leave, x1: String(S.x[0]), x2: String(S.x[1]), z: String(S.obj) },
        tables: [{ head: ['BV'].concat(BCOLS, ['b']), rows: S.rows.map(function (r) { return [r.bv].concat(r.a.map(fmtM), [fmtM(r.b)]); }) }] };
    },
    check: function (I, W, S) {
      var T = M.findTable(W, ['BV'].concat(BCOLS, ['b'])), items = [];
      S.rows.forEach(function (row, n) {
        var r = T && T.rows[n], miss = !T ? 'no table with columns BV, ' + BCOLS.join(', ') + ', b found' : !r ? 'row missing' : '', g = r ? T.get(r, 'BV') : '', isZ = row.bv === 'z';
        items.push(M.item(row.bv + ' · BV', !miss && (ascii(g) === row.bv || (isZ && /^(f|zj|z_j)$/i.test(g))), row.bv, g, miss || (isZ ? 'objective row last' : 'basic variable of this row at the start')));
        BCOLS.concat(['b']).forEach(function (c, j) {
          var e = j < 9 ? row.a[j] : row.b, got = r ? T.get(r, c) : '', p = parseM(got);
          var why = isZ ? (j === 6 ? 'basic k1: cleaned to 0' : j === 9 ? '0 − M·' + S.L + ': every paper item is fined M' : 'raw ' + (j < 2 ? '−c_j' : '0') + ' minus M × the k1 row entry')
            : row.bv === 'k1' && j === 5 ? 'surplus: subtracted in the ≥ row' : j === 9 ? 'right-hand side' : 'coefficient of ' + c + ' in this row';
          items.push(M.item(row.bv + ' · ' + c, !miss && !!p && Math.abs(p[0] - e[0]) < 1e-9 && Math.abs(p[1] - e[1]) < 1e-9, fmtM(e), got, miss || why));
        });
      });
      items.push(M.item('Entering variable', ascii(W.answers.enter || '') === S.enter, S.enter, W.answers.enter, 'most negative z_j: equal M parts, so the € part decides'));
      items.push(M.item('Leaving variable', ascii(W.answers.leave || '') === S.leave, S.leave, W.answers.leave, 'smallest θ = ' + S.th + ' (θ = 0 is a legal, degenerate step)'));
      items.push(M.item('x1*', M.numEq(W.answers.x1, S.x[0]), S.x[0] + ' items', W.answers.x1, 'x2 = ' + I.r + 'x1: the tightest machine row stops x1'));
      items.push(M.item('x2*', M.numEq(W.answers.x2, S.x[1]), S.x[1] + ' items', W.answers.x2, ' x2 = ' + I.r + ' × x1*'));
      items.push(M.item('z*', M.numEq(W.answers.z, S.obj), '€' + S.obj, W.answers.z, 'z = ' + I.c[0] + '·x1 + ' + I.c[1] + '·x2; k1 = 0, so no M is left'));
      return M.score(items);
    },
    explain: function (I, S) { return '<p>' + S.enter + ' enters, ' + S.leave + ' leaves (θ = ' + S.th + '). Optimum (' + S.x.join(', ') + '), z* = €' + S.obj + '.</p>'; }
  });

  // ======================= shadow prices =======================
  ColdRun.register({
    id: 'shadow-price', topic: 'Linear programming', title: 'Shadow prices', tools: ['answers'],
    gen: pallets,
    statement: function (I) {
      var R = RES[I.deal.r];
      return story(I) + VARS + model(I) + '<ol><li>The optimal revenue F* (€).</li><li>The shadow price π1 of the pallet-space row (€ per space) and π2 of the payload row (€ per t).</li>' +
        '<li>A broker offers <b>one extra ' + (I.deal.r ? 'tonne of payload' : 'pallet space') + ' for €' + I.deal.p + '</b>. Buy it? Answer yes or no.</li></ol>';
    },
    answers: function () { return [{ key: 'F', label: 'F*', unit: '€' }, { key: 'pi1', label: 'π1', unit: '€/space' }, { key: 'pi2', label: 'π2', unit: '€/t' }, { key: 'deal', label: 'Buy? (yes / no)', unit: '' }]; },
    solve: function (I) { var S = lpSolve(I); S.deal = I.deal; S.buy = S.duals[I.deal.r] > I.deal.p; return S; },
    perfectWork: function (S) {
      return { tables: [], tokens: [], graph: { edges: [], nodes: [] }, tree: [], answers: { F: String(S.obj), pi1: String(S.duals[0]), pi2: String(S.duals[1]), deal: S.buy ? 'yes' : 'no' } };
    },
    check: function (I, W, S) {
      var A = W.answers, items = [M.item('F*', M.numEq(A.F, S.obj), '€' + S.obj, A.F, 'best corner: x* = (' + S.x.join(', ') + ')')];
      [0, 1].forEach(function (i) {
        var k = 'pi' + (i + 1), p = S.duals[i];
        items.push(M.item('π' + (i + 1), M.numEq(A[k], p), p + ' €/' + RES[i].u, A[k], p ? 'binding row: F* grows by €' + p + ' per extra ' + RES[i].u : 'row not binding at the optimum: spare capacity is worth €0'));
      });
      var d = String(A.deal || '').trim().toLowerCase(), ans = /^(y|yes|buy|accept)$/.test(d) ? true : /^(n|no|decline|reject)$/.test(d) ? false : null, pi = S.duals[S.deal.r];
      items.push(M.item('Buy the extra unit?', ans === S.buy, S.buy ? 'yes' : 'no', A.deal, 'it is worth π = €' + pi + ' and costs €' + S.deal.p + ': buy only if the price is below π'));
      return M.score(items);
    },
    explain: function (I, S) { return '<p>Strong duality: ' + I.b[0] + '·' + S.duals[0] + ' + ' + I.b[1] + '·' + S.duals[1] + ' = ' + S.obj + ' € = F*.</p>'; }
  });
})();
