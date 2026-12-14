/* Cold Run generators: freight tariffs (Episode 8). Pure logic from G.modes.tariff.core.
   tariff-sos2       : S2 interpolation of a piecewise-linear tariff (segment, λ weights, freight).
   tariff-degressive : S1 + big-M substitute lines ZF_k(Q) and the line the minimiser picks.
   tariff-sos1       : integer truck count N = ⌈Q/K⌉ and the S1 vehicle-class choice.
   tariff-s2-model   : model rows with tokens: Σλ = 1, Q = Σλ·S, F = Σλ·F(S), adjacency with segment binaries. */
(function () {
  var M = ColdRun.M, T = G.modes.tariff.core;
  function r2(v) { return Math.round(v * 100) / 100; }
  function near(got, exp) { var g = M.num(got); return !isNaN(g) && Math.abs(g - exp) <= 0.005 + 1e-9; } // two decimals are fine
  function bpTable(xs, ys) {
    return '<div class="scroll"><table class="tb tight"><tr><th>k</th>' + xs.map(function (_, k) { return '<td>' + (k + 1) + '</td>'; }).join('') +
      '</tr><tr><th>S<sub>k</sub> (t)</th>' + xs.map(function (x) { return '<td>' + x + '</td>'; }).join('') +
      '</tr><tr><th>F(S<sub>k</sub>) (€)</th>' + ys.map(function (y) { return '<td>' + r2(y) + '</td>'; }).join('') + '</tr></table></div>';
  }
  function empty(A, tables, tokens) { return { tables: tables || [], tokens: tokens || [], graph: { edges: [], nodes: [] }, tree: [], answers: A || {} }; }
  // fresh breakpoints: n points, step 5 or 10 t, integer € values with any shape
  function freshCurve(rng) {
    var n = rng.int(4, 6), step = rng.pick([5, 10]), xs = [], ys = [], y = rng.int(5, 20);
    for (var k = 0; k < n; k++) { xs.push(k * step); ys.push(y); y += rng.int(2, 15); }
    return { xs: xs, ys: ys };
  }

  // ======================= S2 interpolation =======================
  ColdRun.register({
    id: 'tariff-sos2', topic: 'Tariffs', title: 'S2 interpolation of a tariff', tools: ['answers'],
    gen: function (rng, classic) {
      if (classic) return { xs: [0, 5, 10, 15, 20], ys: [10, 19, 28, 37, 46], Q: 13 };
      var c = freshCurve(rng), step = c.xs[1], Q;
      do Q = rng.int(1, c.xs[c.xs.length - 1] - 1); while (Q % step === 0);
      return { xs: c.xs, ys: c.ys, Q: Q };
    },
    statement: function (I) {
      return '<p>A freight tariff F(Q) in € is known at the breakpoints S<sub>k</sub> (load Q in tonnes) and is linear between neighbouring breakpoints:</p>' + bpTable(I.xs, I.ys) +
        '<p>A load of <b>Q = ' + I.Q + ' t</b> is shipped. Model it with an S2 set: weights λ<sub>k</sub> ≥ 0 on the breakpoints, Σ λ<sub>k</sub> = 1, Q = Σ λ<sub>k</sub>S<sub>k</sub>, at most two neighbouring λ<sub>k</sub> non-zero.</p>' +
        '<ol><li>The index k with S<sub>k</sub> ≤ Q ≤ S<sub>k+1</sub>.</li><li>The weights λ<sub>k</sub> and λ<sub>k+1</sub> (fractions or decimals).</li><li>The freight F = Σ λ<sub>k</sub>F(S<sub>k</sub>) in €.</li></ol>';
    },
    answers: function () {
      return [{ key: 'k', label: 'Segment index k', unit: '' }, { key: 'la', label: 'λ_k', unit: '' }, { key: 'lb', label: 'λ_k+1', unit: '' }, { key: 'F', label: 'Freight F', unit: '€' }];
    },
    solve: function (I) {
      var k = T.seg(I.xs, I.Q), L = T.lam(I.xs, I.Q);
      return { k: k + 1, la: L[0], lb: L[1], F: T.pwl(I.xs, I.ys, I.Q), S: [I.xs[k], I.xs[k + 1]], FS: [I.ys[k], I.ys[k + 1]], Q: I.Q };
    },
    perfectWork: function (S) { return empty({ k: String(S.k), la: String(r2(S.la)), lb: String(r2(S.lb)), F: String(r2(S.F)) }); },
    check: function (I, W, S) {
      var A = W.answers, k = S.k;
      return M.score([
        M.item('Segment index k', M.numEq(A.k, k), k + ' (' + S.S[0] + ' t ≤ ' + I.Q + ' t ≤ ' + S.S[1] + ' t)', A.k, 'Q lies between S' + k + ' = ' + S.S[0] + ' t and S' + (k + 1) + ' = ' + S.S[1] + ' t'),
        M.item('λ' + k, near(A.la, S.la), r2(S.la), A.la, 'λ' + k + ' = (S' + (k + 1) + ' − Q)/(S' + (k + 1) + ' − S' + k + ') = (' + S.S[1] + ' − ' + I.Q + ')/' + (S.S[1] - S.S[0])),
        M.item('λ' + (k + 1), near(A.lb, S.lb), r2(S.lb), A.lb, 'λ' + (k + 1) + ' = (Q − S' + k + ')/(S' + (k + 1) + ' − S' + k + ') = (' + I.Q + ' − ' + S.S[0] + ')/' + (S.S[1] - S.S[0]) + '; the two weights add up to 1'),
        M.item('Freight F', near(A.F, S.F), r2(S.F) + ' €', A.F, 'F = ' + r2(S.la) + '·' + S.FS[0] + ' + ' + r2(S.lb) + '·' + S.FS[1] + ' €: the same mix as for Q')
      ]);
    },
    explain: function (I, S) {
      return '<p>Q = ' + I.Q + ' t = ' + r2(S.la) + '·' + S.S[0] + ' + ' + r2(S.lb) + '·' + S.S[1] + ' t, so F = ' + r2(S.la) + '·' + S.FS[0] + ' + ' + r2(S.lb) + '·' + S.FS[1] + ' = ' + r2(S.F) + ' €.</p>';
    }
  });

  // ======================= degressive tariff: S1 + big-M =======================
  var ZH = ['k', 'ZF_k(Q)'];
  ColdRun.register({
    id: 'tariff-degressive', topic: 'Tariffs', title: 'Substitute lines with S1 + big-M', tools: ['table', 'answers'],
    gen: function (rng, classic) {
      if (classic) return { xs: [0, 10, 20, 40], ys: [0, 400, 600, 800], Q: 15, M: 2000 };
      for (;;) {
        var n = rng.int(3, 4), xs = [0], ys = [rng.pick([0, 50, 100])], s = rng.int(30, 50), trap = rng() < 0.3, k;
        for (k = 0; k < n; k++) {
          xs.push(xs[k] + rng.pick([5, 10, 15, 20]));
          ys.push(ys[k] + s * (xs[k + 1] - xs[k]));
          s = trap && k === n - 2 ? s + rng.int(10, 25) : Math.max(2, s - rng.int(5, 15)); // trap: the last piece bends upwards
        }
        var Q = rng.int(1, xs[n] - 1);
        if (xs.indexOf(Q) >= 0) continue;
        var vals = []; for (k = 0; k < n; k++) if (xs[k + 1] >= Q) vals.push(T.zf(xs, ys, k, Q));
        vals.sort(function (a, b) { return a - b; });
        if (vals[0] <= 0 || vals.length > 1 && vals[1] - vals[0] < 1e-9) continue; // positive freight, no tie between legal lines
        var top = 0; for (k = 0; k < n; k++) top = Math.max(top, T.zf(xs, ys, k, 0), T.zf(xs, ys, k, xs[n]));
        return { xs: xs, ys: ys, Q: Q, M: Math.ceil(top / 1000 + 1) * 1000 }; // M above every line on the whole range
      }
    },
    statement: function (I) {
      return '<p>A freight tariff F(Q) in € is piecewise linear in the load Q in tonnes, with breakpoints:</p>' + bpTable(I.xs, I.ys) +
        '<p>Interval k runs from S<sub>k</sub> to its right border R<sub>k</sub> = S<sub>k+1</sub>. ZF<sub>k</sub>(Q) is the straight piece of interval k, extended over the whole axis. ' +
        'The model uses binaries y<sub>k</sub> (an S1 set, Σ y<sub>k</sub> = 1), Q ≤ Σ R<sub>k</sub>y<sub>k</sub>, rows b ≥ ZF<sub>k</sub>(Q) − (1 − y<sub>k</sub>)·M with M = ' + I.M + ' €, and minimises b.</p>' +
        '<p>Load: <b>Q = ' + I.Q + ' t</b>.</p><ol><li>A table with columns <span class="mono">k</span> and <span class="mono">ZF_k(Q)</span>: the value of every substitute line at Q, in €.</li>' +
        '<li>The interval k with y<sub>k</sub> = 1 in the optimum, and the freight b in €.</li></ol>';
    },
    answers: function () { return [{ key: 'k', label: 'Chosen interval k (y_k = 1)', unit: '' }, { key: 'b', label: 'Freight b', unit: '€' }]; },
    solve: function (I) {
      var n = I.xs.length - 1, rows = [], p = T.s1Pick(I.xs, I.ys, I.Q);
      for (var k = 0; k < n; k++) { var l = T.line(I.xs, I.ys, k); rows.push({ k: k + 1, a: l.a, m: l.b, R: I.xs[k + 1], v: T.zf(I.xs, I.ys, k, I.Q) }); }
      return { rows: rows, pick: p.k + 1, b: p.v, F: T.pwl(I.xs, I.ys, I.Q), Q: I.Q };
    },
    perfectWork: function (S) { return empty({ k: String(S.pick), b: String(r2(S.b)) }, [{ head: ZH.slice(), rows: S.rows.map(function (r) { return [String(r.k), String(r2(r.v))]; }) }]); },
    check: function (I, W, S) {
      var Tb = M.findTable(W, ZH), items = [];
      S.rows.forEach(function (r) {
        var row = Tb && Tb.rows.filter(function (x) { return M.numEq(Tb.get(x, 'k'), r.k); })[0], g = row ? Tb.get(row, 'ZF_k(Q)') : '';
        items.push(M.item('ZF' + r.k + '(' + I.Q + ')', !!row && near(g, r.v), r2(r.v) + ' €', g,
          !Tb ? 'no table with columns k, ZF_k(Q) found' : !row ? 'row k = ' + r.k + ' missing' : 'ZF' + r.k + '(Q) = ' + r2(r.a) + ' + ' + r2(r.m) + '·' + I.Q + ' €' + (r.R < I.Q ? ' (interval ends at ' + r.R + ' t < Q: ruled out by Q ≤ Σ R_k y_k)' : '')));
      });
      var legal = S.rows.filter(function (r) { return r.R >= I.Q; }).map(function (r) { return 'ZF' + r.k + ' = ' + r2(r.v); }).join(', ');
      items.push(M.item('Chosen interval k', M.numEq(W.answers.k, S.pick), S.pick, W.answers.k, 'legal lines (R_k ≥ ' + I.Q + ' t): ' + legal + ' €; the minimiser takes the smallest' + (Math.abs(S.b - S.F) > 1e-6 ? ', which is not the true piece here' : '')));
      items.push(M.item('Freight b', near(W.answers.b, S.b), r2(S.b) + ' €', W.answers.b, 'b = ZF' + S.pick + '(' + I.Q + ')' + (Math.abs(S.b - S.F) > 1e-6 ? '; the true tariff is ' + r2(S.F) + ' €, so the model under-charges' : ', equal to the tariff')));
      return M.score(items);
    },
    explain: function (I, S) {
      return '<p>Every row with y<sub>k</sub> = 0 is switched off by M; intervals ending left of ' + I.Q + ' t are ruled out. The minimiser takes line ' + S.pick + ': b = ' + r2(S.b) + ' € (true tariff ' + r2(S.F) + ' €).</p>';
    }
  });

  // ======================= trucks and S1 vehicle classes =======================
  ColdRun.register({
    id: 'tariff-sos1', topic: 'Tariffs', title: 'Integer trucks and S1 vehicle classes', tools: ['answers'],
    gen: function (rng, classic) {
      if (classic) return { K: 10, P: 180, Qt: 23, classes: [{ n: 'I', R: 1.5, P: 60 }, { n: 'II', R: 3.5, P: 95 }, { n: 'III', R: 10, P: 160 }, { n: 'IV', R: 25, P: 290 }], Qc: 3.5 };
      var K = rng.pick([8, 10, 12, 20, 24]), R = rng.pick([1, 1.5, 2]), P = rng.int(40, 80), cl = [];
      ['I', 'II', 'III', 'IV'].forEach(function (n, k) { cl.push({ n: n, R: R, P: P }); R += [rng.int(1, 3), rng.int(3, 8), rng.int(8, 15)][k] || 0; P += [rng.int(20, 50), rng.int(40, 80), rng.int(80, 150)][k] || 0; });
      return { K: K, P: rng.int(10, 30) * 10, Qt: rng.int(K + 1, 5 * K), classes: cl, Qc: rng.int(1, cl[3].R * 2) / 2 };
    },
    statement: function (I) {
      return '<p><b>Per-truck tariff.</b> A truck carries up to K = ' + I.K + ' t and costs P = ' + I.P + ' € per trip, full or not. Load: Q = <b>' + I.Qt + ' t</b>. N = number of trucks, with N·K ≥ Q.</p>' +
        '<p><b>Vehicle classes.</b> Exactly one class is booked (binaries y<sub>k</sub>, Σ y<sub>k</sub> = 1, Q ≤ Σ R<sub>k</sub>y<sub>k</sub>); the fee is paid per booking:</p>' +
        '<div class="scroll"><table class="tb tight"><tr><th>class</th>' + I.classes.map(function (c) { return '<td>' + c.n + '</td>'; }).join('') +
        '</tr><tr><th>R<sub>k</sub> (t)</th>' + I.classes.map(function (c) { return '<td>' + c.R + '</td>'; }).join('') +
        '</tr><tr><th>fee (€)</th>' + I.classes.map(function (c) { return '<td>' + c.P + '</td>'; }).join('') + '</tr></table></div>' +
        '<p>Load: Q = <b>' + I.Qc + ' t</b>.</p><ol><li>The number of trucks N and the freight N·P in €.</li><li>The class with y<sub>k</sub> = 1 in the cost-minimal booking (I, II, …) and its fee in €.</li></ol>';
    },
    answers: function () {
      return [{ key: 'N', label: 'Trucks N', unit: '' }, { key: 'FT', label: 'Truck freight', unit: '€' }, { key: 'cls', label: 'Vehicle class', unit: '' }, { key: 'fee', label: 'Class fee', unit: '€' }];
    },
    solve: function (I) {
      var N = T.trucks(I.Qt, I.K), c = I.classes[T.vclass(I.classes, I.Qc)];
      return { N: N, FT: N * I.P, cls: c.n, fee: c.P, R: c.R };
    },
    perfectWork: function (S) { return empty({ N: String(S.N), FT: String(S.FT), cls: S.cls, fee: String(S.fee) }); },
    check: function (I, W, S) {
      var A = W.answers, cl = M.norm(A.cls).replace(/^class\s*/, '');
      return M.score([
        M.item('Trucks N', M.numEq(A.N, S.N), S.N, A.N, 'smallest integer N with N·' + I.K + ' ≥ ' + I.Qt + ': N = ⌈' + I.Qt + '/' + I.K + '⌉; trucks come whole'),
        M.item('Truck freight', M.numEq(A.FT, S.FT), S.FT + ' €', A.FT, 'N·P = ' + S.N + '·' + I.P + ' €, paid per truck, not per tonne'),
        M.item('Vehicle class', cl === S.cls.toLowerCase(), S.cls, A.cls, 'cheapest class with R_k ≥ ' + I.Qc + ' t (R = ' + S.R + ' t); smaller classes would be overloaded'),
        M.item('Class fee', M.numEq(A.fee, S.fee), S.fee + ' €', A.fee, 'the fee of class ' + S.cls)
      ]);
    },
    explain: function (I, S) { return '<p>N = ⌈' + I.Qt + '/' + I.K + '⌉ = ' + S.N + ', ' + S.FT + ' €. Class ' + S.cls + ' (R = ' + S.R + ' t ≥ ' + I.Qc + ' t) for ' + S.fee + ' €.</p>'; }
  });

  // ======================= S2 model rows (tokens) =======================
  function terms(vs, cs) { // [c1,'·',v1,'+',...] skipping zero coefficients
    var t = []; vs.forEach(function (v, k) { if (!cs[k]) return; if (t.length) t.push('+'); if (cs[k] !== 1) t.push(String(cs[k]), '·'); t.push(v); }); return t;
  }
  function lam(n) { return Array.from({ length: n }, function (_, k) { return 'λ' + (k + 1); }); }
  function zs(n) { return Array.from({ length: n - 1 }, function (_, k) { return 'z' + (k + 1); }); }
  ColdRun.register({
    id: 'tariff-s2-model', topic: 'Tariffs', title: 'S2 model rows', tools: ['tokens'],
    gen: function (rng, classic) {
      if (classic) return { xs: [0, 5, 10, 15, 20], ys: [10, 19, 28, 37, 46], r: 3 };
      var c = freshCurve(rng); c.r = rng.int(2, c.xs.length - 1); return c;
    },
    statement: function (I) {
      var n = I.xs.length;
      return '<p>A freight tariff F(Q) in € (load Q in tonnes) is interpolated linearly between the breakpoints S<sub>k</sub>:</p>' + bpTable(I.xs, I.ys) +
        '<p>Variables: λ<sub>k</sub> ≥ 0 weight on breakpoint k (token <span class="mono">λ1</span> … <span class="mono">λ' + n + '</span>); z<sub>k</sub> ∈ {0,1} = 1 if Q lies in segment [S<sub>k</sub>, S<sub>k+1</sub>] (token <span class="mono">z1</span> … <span class="mono">z' + (n - 1) + '</span>); Q load in t; F freight in €.</p>' +
        '<p>Write each row out with its numbers:</p><ol><li><b>Convexity:</b> the weights.</li><li><b>Load:</b> Q from the weights.</li><li><b>Freight:</b> F from the weights.</li>' +
        '<li><b>Adjacency:</b> the row that lets λ' + I.r + ' be non-zero only in a segment next to breakpoint ' + I.r + '.</li><li><b>Segments:</b> the row on the z<sub>k</sub>.</li></ol>';
    },
    board: function (I) {
      var n = I.xs.length, nums = {};
      I.xs.concat(I.ys).forEach(function (v) { nums[v] = 1; });
      return { lines: ['Convexity', 'Load', 'Freight', 'Adjacency', 'Segments'],
        palette: ['=', '≤', '≥', '+', '−', '·', 'Q', 'F', '0', '1'].concat(lam(n), zs(n), Object.keys(nums).sort(function (a, b) { return a - b; }).filter(function (v) { return v !== '0' && v !== '1'; })) };
    },
    solve: function (I) {
      var n = I.xs.length, L = lam(n), Z = zs(n), ones = L.map(function () { return 1; }), r = I.r, adj = [L[r - 1], '≤'];
      adj = adj.concat(r === 1 ? [Z[0]] : r === n ? [Z[n - 2]] : [Z[r - 2], '+', Z[r - 1]]);
      var rows = [
        ['Convexity', terms(L, ones).concat(['=', '1']), 'the weights of an S2 set add up to 1'],
        ['Load', ['Q', '='].concat(terms(L, I.xs)), 'Q is the same mix of the breakpoints: Q = Σ S_k·λ_k'],
        ['Freight', ['F', '='].concat(terms(L, I.ys)), 'F is the same mix of the breakpoint freights: F = Σ F(S_k)·λ_k'],
        ['Adjacency', adj, 'breakpoint ' + r + ' touches only the segments ' + (r > 1 ? 'z' + (r - 1) : '') + (r > 1 && r < n ? ' and ' : '') + (r < n ? 'z' + r : '') + ': λ' + r + ' must be 0 unless one of them is 1'],
        ['Segments', terms(Z, Z.map(function () { return 1; })).concat(['=', '1']), 'Q lies in exactly one segment']
      ];
      return { rows: rows.map(function (x) { return { label: x[0], toks: x[1], lin: M.lin(x[1]), why: x[2] }; }) };
    },
    perfectWork: function (S) { return empty({}, [], S.rows.map(function (r) { return { label: r.label, items: r.toks.slice() }; })); },
    check: function (I, W, S) {
      return M.score(S.rows.map(function (r) {
        var g = M.line(W, r.label);
        return M.item(r.label, M.rowEq(M.lin(g), r.lin), r.toks.join(' '), g.join(' '), r.why);
      }));
    },
    explain: function () { return '<p>Σλ = 1 and Q, F as the same mix keep the model linear; the z rows force the two non-zero λ to be neighbours.</p>'; }
  });
})();
