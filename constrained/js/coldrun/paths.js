/* Cold Run generators: shortest paths.
   dijkstra-table : full Dijkstra label table on the C–G road network (Content.CG), weights perturbed by seed.
   sp-lp          : shortest path as a binary LP with flow balance, built from tokens (harbour digraph of Episode 9). */
(function () {
  var M = ColdRun.M;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ======================= Dijkstra label table =======================
  // One row per iteration: fix the smallest temporary label, scan its open neighbours. Row 1 carries no marks.
  // choose(cands, k) picks among tied minima (the checker follows the player's valid choice); default: first by id.
  function dijRows(net, s, choose) {
    var ids = Object.keys(net.nodes).sort(), L = {}, P = {}, perm = {}, adj = {}, rows = [];
    ids.forEach(function (v) { L[v] = Infinity; P[v] = ''; adj[v] = []; });
    net.edges.forEach(function (e) { adj[e[0]].push([e[1], e[2]]); adj[e[1]].push([e[0], e[2]]); });
    L[s] = 0;
    for (;;) {
      var m = Infinity; ids.forEach(function (v) { if (!perm[v] && L[v] < m) m = L[v]; });
      if (m === Infinity) break;
      var cands = ids.filter(function (v) { return !perm[v] && L[v] === m; }), u = choose ? choose(cands, rows.length) : cands[0];
      var before = {}; ids.forEach(function (v) { before[v] = !!perm[v]; });
      perm[u] = true;
      var mark = {}, why = {};
      adj[u].forEach(function (n) {
        var v = n[0], c = n[1], cand = L[u] + c, old = L[v] === Infinity ? '∞' : L[v] + ' km';
        if (perm[v]) return;
        if (cand < L[v]) { why[v] = 'L(' + u + ') + c(' + u + ',' + v + ') = ' + L[u] + ' + ' + c + ' = ' + cand + ' km < ' + old + ': update, mark !'; L[v] = cand; P[v] = u; mark[v] = '!'; }
        else { why[v] = 'L(' + u + ') + c(' + u + ',' + v + ') = ' + L[u] + ' + ' + c + ' = ' + cand + ' km, not < ' + old + ': keep, mark |'; mark[v] = '|'; }
      });
      var first = !rows.length;
      rows.push({ fixed: u, cands: cands, min: m, cells: ids.map(function (v) {
        return { v: L[v], pred: P[v], perm: !!perm[v], earlier: before[v], mark: first ? '' : mark[v] || '', raw: mark[v] || '',
          why: before[v] ? 'fixed in an earlier row: unchanged (or leave blank)' : v === u ? 'smallest temporary label: made permanent (*)' : why[v] ? why[v] + (first ? ' (row 1: no marks)' : '') : 'not a neighbour of ' + u + ': label carries over' };
      }) });
    }
    return { ids: ids, rows: rows };
  }
  function cellStr(c) { return c.v === Infinity ? '∞' : c.v + '(' + (c.pred || '-') + ')' + (c.perm ? '*' : '') + c.mark; }
  function cellOk(got, c, first) {
    got = String(got).trim();
    if (c.earlier && got === '') return true;
    var g = M.label(got), want = (c.perm ? '*' : '') + c.mark;
    if (!g || !M.numEq(g.v, c.v) || g.pred !== (c.v === Infinity ? '' : c.pred.toUpperCase())) return false;
    return g.marks === want || (first && c.raw === '!' && g.marks === want + '!');
  }
  function pathCost(edges, p, directed) {
    var s = 0;
    for (var i = 0; i + 1 < p.length; i++) {
      var e = edges.filter(function (e) { return (e[0] === p[i] && e[1] === p[i + 1]) || (!directed && e[1] === p[i] && e[0] === p[i + 1]); })[0];
      if (!e) return NaN; s += e[2];
    }
    return s;
  }
  function pathItem(lbl, got, ids, edges, s, t, best, directed, unit) {
    var p = M.path(got, ids), c = pathCost(edges, p, directed), ok = p[0] === s && p[p.length - 1] === t && c === best;
    return M.item(lbl, ok, s + ' … ' + t + ' with length ' + best + ' ' + unit, got,
      !p.length ? 'no route given' : p[0] !== s || p[p.length - 1] !== t ? 'must run from ' + s + ' to ' + t : isNaN(c) ? 'uses a link that does not exist' : c !== best ? 'this route has length ' + c + ' ' + unit + ', not the minimum' : 'a shortest route');
  }

  ColdRun.register({
    id: 'dijkstra-table', topic: 'Shortest paths', title: 'Dijkstra label table', tools: ['table', 'answers'],
    gen: function (rng, classic) {
      var CG = Content.CG, edges = CG.edges.map(function (e) { return [e[0], e[1], classic ? e[2] : Math.min(9, Math.max(1, e[2] + rng.int(-2, 2)))]; });
      return { nodes: CG.nodes, edges: edges, s: 'C', t: classic ? 'F' : rng.pick(['A', 'B', 'F']) };
    },
    statement: function (I) {
      var ids = Object.keys(I.nodes).sort();
      return '<p>Undirected road network, lengths in km:</p><div class="scroll"><table class="tb tight"><tr><th>road</th>' + I.edges.map(function (e) { return '<td>' + e[0] + '–' + e[1] + '</td>'; }).join('') + '</tr><tr><th>km</th>' + I.edges.map(function (e) { return '<td>' + e[2] + '</td>'; }).join('') + '</tr></table></div>' +
        '<p>Run Dijkstra from <b>' + I.s + '</b>.</p><ol><li>Write the complete label table: one row per iteration, a column <span class="mono">fixed</span> (the node made permanent in that row) and one column per node ' + ids.join(', ') + '. ' +
        'Labels as <span class="mono">value(predecessor)</span>, e.g. <span class="mono">4(G)</span>; <span class="mono">*</span> permanent, <span class="mono">!</span> improved in this row, <span class="mono">|</span> checked but kept, <span class="mono">∞</span> no route yet. Row 1 needs no ! or | marks.</li>' +
        '<li>Give the shortest distance ' + I.s + ' → ' + I.t + ' in km and the route.</li></ol>';
    },
    answers: function (I) { return [{ key: 'dist', label: 'Shortest distance ' + I.s + ' → ' + I.t, unit: 'km' }, { key: 'path', label: 'Route (e.g. ' + I.s + '-…-' + I.t + ')', unit: '' }]; },
    sketch: function (I) { return { nodes: I.nodes, edges: I.edges, directed: false }; },
    solve: function (I) {
      var r = dijRows(I, I.s), last = r.rows[r.rows.length - 1].cells, k = r.ids.indexOf(I.t), p = [I.t];
      while (p[0] !== I.s) p.unshift(last[r.ids.indexOf(p[0])].pred);
      return { ids: r.ids, rows: r.rows, s: I.s, t: I.t, dist: last[k].v, path: p };
    },
    perfectWork: function (S) {
      return { tables: [{ head: ['fixed'].concat(S.ids), rows: S.rows.map(function (r) { return [r.fixed].concat(r.cells.map(cellStr)); }) }],
        tokens: [], graph: { edges: [], nodes: [] }, tree: [], answers: { dist: String(S.dist), path: S.path.join('-') } };
    },
    check: function (I, W, S) {
      var ids = S.ids, T = M.findTable(W, ids), items = [], got = T ? T.rows : [];
      var fc = T ? ['fixed', 'perm', 'permanent', 'node', 'chosen', 'selected', 'u'].map(T.col).filter(function (k) { return k >= 0; })[0] : undefined;
      function fixedOf(r, k) {
        if (fc !== undefined) return String(r[fc] || '').trim();
        var prev = got[k - 1]; // no fixed column: the node whose * is new in this row
        return ids.filter(function (v) { return /\*/.test(T.get(r, v)) && !(prev && /\*/.test(T.get(prev, v))); })[0] || '';
      }
      var fx = [];
      var run = dijRows(I, I.s, function (cands, k) {
        var f = got[k] ? fixedOf(got[k], k) : '', hit = cands.filter(function (c) { return c.toUpperCase() === f.toUpperCase(); })[0];
        fx[k] = f; return hit || cands[0];
      });
      run.rows.forEach(function (row, k) {
        var r = got[k], miss = !T ? 'no table with columns ' + ids.join(', ') + ' found' : !r ? 'row missing' : '';
        items.push(M.item('Row ' + (k + 1) + ' · fixed', !miss && row.cands.indexOf(row.fixed) >= 0 && fx[k].toUpperCase() === row.fixed.toUpperCase(), row.cands.join(' or '), fx[k],
          miss || 'smallest temporary label (' + row.min + ' km)' + (row.cands.length > 1 ? '; tie, either is fine' : '')));
        row.cells.forEach(function (c, j) {
          var g = r ? T.get(r, ids[j]) : '';
          items.push(M.item('Row ' + (k + 1) + ' · ' + ids[j], !miss && cellOk(g, c, k === 0), cellStr(c) + (c.earlier ? ' or blank' : ''), g, miss || c.why));
        });
      });
      items.push(M.item('Number of iterations', got.length === run.rows.length, run.rows.length + ' rows', got.length + ' rows', 'one row per node made permanent'));
      items.push(M.item('Shortest distance ' + I.s + ' → ' + I.t, M.numEq(W.answers.dist, S.dist), S.dist + ' km', W.answers.dist, 'final permanent label of ' + I.t));
      var pg = W.answers.path || (W.graph.edges.length ? M.graphPath(W, I.s).join('-') : '');
      items.push(pathItem('Route', pg, ids, I.edges, I.s, I.t, S.dist, false, 'km'));
      return M.score(items);
    },
    explain: function (I, S) { return '<p>Follow the predecessors back from ' + S.t + ': ' + S.path.join(' → ') + ' = ' + S.dist + ' km.</p>'; }
  });

  // ======================= shortest path as a binary LP (tokens) =======================
  var OBJ = ['min Σ(i,j)∈A c_ij x_ij', 'min F = Σ(i,j)∈A c_ij x_ij', 'min Σ(i,j)∈A x_ij c_ij', 'min F = Σ(i,j)∈A x_ij c_ij'];
  var DOM = ['x_ij ∈ {0,1}', 'x_ij binary', 'x_ij ∈ {0,1} ∀(i,j)∈A', 'x_ij binary ∀(i,j)∈A', '∀(i,j)∈A x_ij ∈ {0,1}'];
  function harbour() { return Content.episodes[9].steps.filter(function (s) { return s.mode === 'spplp'; })[0].cfg; }
  function xv(a) { return 'x' + a[0] + a[1]; }
  function rowLbl(I) { return 'Flow balance at node ' + I.r; }

  ColdRun.register({
    id: 'sp-lp', topic: 'Shortest paths', title: 'Shortest path as a binary LP', tools: ['tokens', 'answers'],
    gen: function (rng, classic) {
      var H = harbour(), arcs = H.arcs.map(function (a) { return [a[0], a[1], classic ? a[2] : a[2] < 0 ? rng.int(-3, -1) : Math.max(1, a[2] + rng.int(-2, 2))]; });
      return { nodes: H.nodes, arcs: arcs, s: H.start, t: H.end, r: classic ? H.rowNode : rng.pick(['2', '3', '4', '5']) };
    },
    statement: function (I) {
      return '<p>One-way street network. Cost c<sub>ij</sub> of driving street i → j in € (negative: you get paid):</p><div class="scroll"><table class="tb tight"><tr><th>street</th>' + I.arcs.map(function (a) { return '<td>' + a[0] + '→' + a[1] + '</td>'; }).join('') + '</tr><tr><th>€</th>' + I.arcs.map(function (a) { return '<td>' + (a[2] < 0 ? '−' + -a[2] : a[2]) + '</td>'; }).join('') + '</tr></table></div>' +
        '<p>Find the cheapest route from <b>' + I.s + '</b> to <b>' + I.t + '</b> as a binary LP. x<sub>ij</sub> = 1 if street i → j is used (token <span class="mono">x25</span> = x<sub>25</sub>); flow balance in the form Σ<sub>j</sub> x<sub>ij</sub> − Σ<sub>j</sub> x<sub>ji</sub> = B(i).</p>' +
        '<ol><li>The objective function (general form, or written out).</li><li>The flow-balance row of node <b>' + I.r + '</b>, written out with its street variables.</li><li>The domain of the variables.</li>' +
        '<li>B(i) for every node.</li><li>The optimal cost F* in € and the route.</li></ol>';
    },
    board: function (I) {
      return { lines: ['Objective', rowLbl(I), 'Domain'],
        palette: ['min', 'max', 'F', '=', '≤', '≥', '+', '−', '·', 'Σ(i,j)∈A', 'Σj', 'c_ij', 'x_ij', 'x_ji', '∈', '{0,1}', '≥ 0', 'binary', 'integer', 'continuous', '∀(i,j)∈A', '∀i∈N', '0', '1', '−1']
          .concat(I.arcs.map(xv).sort()) };
    },
    answers: function (I) {
      return Object.keys(I.nodes).map(function (i) { return { key: 'B' + i, label: 'B(' + i + ')', unit: '' }; })
        .concat([{ key: 'obj', label: 'Optimal cost F*', unit: '€' }, { key: 'path', label: 'Route (e.g. ' + I.s + '-…-' + I.t + ')', unit: '' }]);
    },
    sketch: function (I) { return { nodes: I.nodes, edges: I.arcs, directed: true }; },
    solve: function (I) {
      var nodes = Object.keys(I.nodes), B = {};
      nodes.forEach(function (i) { B[i] = i === I.s ? 1 : i === I.t ? -1 : 0; });
      var res = ORSolver.solveLP(G.modes.spplp.core.buildLP(nodes, I.arcs, B)), p = [I.s];
      while (p[p.length - 1] !== I.t && p.length <= nodes.length) p.push(I.arcs.filter(function (a, k) { return a[0] === p[p.length - 1] && res.x[k] > 0.5; })[0][1]);
      var row = { c: {}, op: '=', rhs: B[I.r] };
      I.arcs.forEach(function (a) { if (a[0] === I.r) row.c[xv(a)] = 1; if (a[1] === I.r) row.c[xv(a)] = -1; });
      return { nodes: nodes, B: B, obj: res.obj, path: p, row: row, rowLbl: rowLbl(I) };
    },
    perfectWork: function (S) {
      var toks = [];
      Object.keys(S.row.c).forEach(function (v) { if (toks.length || S.row.c[v] < 0) toks.push(S.row.c[v] < 0 ? '−' : '+'); toks.push(v); });
      var A = { obj: String(S.obj), path: S.path.join('-') };
      S.nodes.forEach(function (i) { A['B' + i] = String(S.B[i]); });
      return { tables: [], graph: { edges: [], nodes: [] }, tree: [], answers: A,
        tokens: [{ label: 'Objective', items: ['min', 'Σ(i,j)∈A', 'c_ij', '·', 'x_ij'] }, { label: S.rowLbl, items: toks.concat(['=', String(S.row.rhs)]) }, { label: 'Domain', items: ['x_ij', '∈', '{0,1}'] }] };
    },
    check: function (I, W, S) {
      var items = [], ob = M.line(W, 'Objective'), cost = {};
      I.arcs.forEach(function (a) { if (a[2]) cost[xv(a)] = a[2]; });
      var rest = ob[0] === 'min' ? ob.slice(ob[1] === 'F' && ob[2] === '=' ? 3 : 1) : null, ex = rest && M.lin(rest);
      var explicit = !!(ex && ex.op === null && Math.abs(ex.rhs) < 1e-9 && Object.keys(cost).length === Object.keys(ex.c).length && Object.keys(cost).every(function (v) { return ex.c[v] === cost[v]; }));
      items.push(M.item('Objective', M.seqEq(ob, OBJ) || explicit, OBJ[1], ob.join(' '), ob[0] === 'max' ? 'costs are minimised' : 'total cost of the used streets: min Σ c_ij·x_ij'));
      var rw = M.line(W, S.rowLbl), want = Object.keys(S.row.c).map(function (v) { return (S.row.c[v] > 0 ? '+ ' : '− ') + v; }).join(' ') + ' = ' + S.row.rhs;
      items.push(M.item('Flow balance at node ' + I.r, M.rowEq(M.lin(rw), S.row), want.replace(/^\+ /, ''), rw.join(' '), 'streets leaving ' + I.r + ' count +1, streets entering −1, right side B(' + I.r + ')'));
      var dm = M.line(W, 'Domain');
      items.push(M.item('Domain', M.seqEq(dm, DOM), DOM[0], dm.join(' '), 'each street is used or not: binary'));
      S.nodes.forEach(function (i) {
        items.push(M.item('B(' + i + ')', M.numEq(W.answers['B' + i], S.B[i]), S.B[i], W.answers['B' + i], i === I.s ? 'start: one street out, none in → +1' : i === I.t ? 'end: one street in, none out → −1' : 'pass-through node: in = out → 0'));
      });
      items.push(M.item('Optimal cost F*', M.numEq(W.answers.obj, S.obj), S.obj + ' €', W.answers.obj, 'sum of c_ij over the used streets, negative costs with their sign'));
      var pg = W.answers.path || (W.graph.edges.length ? M.graphPath(W, I.s, true).join('-') : '');
      items.push(pathItem('Route', pg, S.nodes, I.arcs, I.s, I.t, S.obj, true, '€'));
      return M.score(items);
    },
    explain: function (I, S) {
      return '<p>Out − in = B(i): +1 at ' + I.s + ', −1 at ' + I.t + ', 0 elsewhere. Optimum: ' + esc(S.path.join(' → ')) + ' = ' + S.obj + ' €.</p>';
    }
  });

})();
