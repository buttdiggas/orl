/* Cold Run generators: branch & bound trees.
   knap-bnb : 0/1 knapsack (project budget), greedy LP bound F = N + S, depth-first, x=1 child first (Episode 3 data, V = 37 k€ → 30 k€).
   uflp-bnb : uncapacitated location, combinatorial lower bound K, best-first (Episode 6 data, G.uwlpLogic).
   Nodes are matched by their full fixing set (own fixing + ancestors'), so node ids and child order do not matter. */
(function () {
  var M = ColdRun.M;
  function r3(v) { return Math.round(v * 1000) / 1000; }

  // ---------- shared tree marking ----------
  // fixings typed in a node ("x3 = 1", "x3 ≤ 0", "y2=0, y5=1") -> {index: 0|1}
  function parseFix(s, letter) {
    var out = {}, re = new RegExp(letter + '_?\\s*(\\d+)\\s*(=|≤|<=|≥|>=)?\\s*([01])', 'gi'), m;
    while ((m = re.exec(String(s || '')))) out[+m[1] - 1] = +m[3];
    return out;
  }
  // player tree -> [{node, key}] with key = one char per variable ('1', '0', '-')
  function playerKeys(tree, n, letter) {
    var by = {}; (tree || []).forEach(function (t) { by[t.id] = t; });
    return (tree || []).map(function (t) {
      var k = new Array(n).fill('-'), cur = t, seen = {};
      while (cur && !seen[cur.id]) {
        seen[cur.id] = true;
        var f = parseFix(cur.fix, letter);
        Object.keys(f).forEach(function (i) { if (i < n && k[i] === '-') k[i] = String(f[i]); });
        cur = cur.parent == null ? null : by[cur.parent];
      }
      return { node: t, key: k.join('') };
    });
  }
  function fixText(key, letter) { var p = []; key.split('').forEach(function (c, i) { if (c !== '-') p.push(letter + (i + 1) + '=' + c); }); return p.join(', ') || 'root'; }
  var NOF = /^(|[-–—]|[−-]?∞|inf(easible)?|none|n\/a)$/i;
  // exp: [{key, F (number|null), status, why}] -> 2 items per node (F, status) + 1 item "no extra nodes"
  function treeItems(tree, exp, n, letter, unit) {
    var got = playerKeys(tree, n, letter), used = {}, items = [];
    exp.forEach(function (e) {
      var k = -1; got.forEach(function (g, j) { if (k < 0 && !used[j] && g.key === e.key) k = j; });
      if (k >= 0) used[k] = true;
      var nd = k >= 0 ? got[k].node : null, lbl = 'Node ' + fixText(e.key, letter), miss = 'no node with fixings ' + fixText(e.key, letter);
      var F = nd ? String(nd.F == null ? '' : nd.F).trim() : '';
      var okF = nd && (e.F == null ? NOF.test(F) : Math.abs(M.num(F) - e.F) <= 0.01);
      items.push(M.item(lbl + ': bound', okF, e.F == null ? '— (no bound)' : r3(e.F) + ' ' + unit, nd ? F : 'node missing', nd ? e.whyF : miss));
      items.push(M.item(lbl + ': status', nd && nd.status === e.status, e.status, nd ? nd.status : 'node missing', nd ? e.why : miss));
    });
    var extra = got.filter(function (g, j) { return !used[j]; }).map(function (g) { return fixText(g.key, letter); });
    items.push(M.item('No extra nodes', !extra.length, 'none', extra.join(' · '), extra.length ? 'the method never creates these nodes (check the branching variable and the pruning)' : 'every node belongs to the tree'));
    return items;
  }
  function treeWork(nodes) { return nodes.map(function (d) { return { id: d.id, parent: d.parent, fix: d.fix, F: d.F == null ? '—' : String(r3(d.F)), status: d.status }; }); }
  function setOf(s) { return (String(s || '').match(/\d+/g) || []).map(Number).sort(function (a, b) { return a - b; }); }
  function stTree(nodes, letter, unit) {
    return '<p class="mono" style="font-size:13px">' + nodes.map(function (d) { return 'N' + d.id + (d.parent == null ? ' root' : ' ← N' + d.parent + ' · ' + d.fix) + ' · ' + (d.F == null ? 'infeasible' : r3(d.F) + ' ' + unit) + ' · ' + d.status; }).join('<br>') + '</p>';
  }

  // ======================= 0/1 knapsack B&B =======================
  var CLASSIC = { V: 37, items: [[17, 11], [16, 14], [21, 16], [8, 8], [12, 7]] }; // [w, u] in k€, the Episode 3 projects
  function qOrder(I) { return I.items.map(function (_, i) { return i; }).sort(function (a, b) { return I.items[b][1] / I.items[b][0] - I.items[a][1] / I.items[a][0] || a - b; }); }
  // greedy LP relaxation under a fixing key: F = N + S (same rule as G.modes.bnb)
  function relax(I, key) {
    var cap = I.V, N = 0, S = 0, x = I.items.map(function () { return 0; }), frac = -1;
    I.items.forEach(function (p, i) { if (key[i] === '1') { cap -= p[0]; N += p[1]; x[i] = 1; } });
    if (cap < 0) return { inf: true, N: N, x: x };
    qOrder(I).forEach(function (i) {
      if (key[i] !== '-' || cap <= 1e-9) return;
      var t = Math.min(1, cap / I.items[i][0]); x[i] = t; cap -= t * I.items[i][0]; S += t * I.items[i][1];
      if (t < 1 - 1e-9) frac = i;
    });
    return { N: N, S: S, F: N + S, x: x, frac: frac };
  }
  // depth-first, x=1 child first. follow(key) = the player's status: a "prune-bound" on a node that should branch
  // is accepted when every u is whole and ⌊F⌋ ≤ incumbent (the rounding cut the episode allows).
  function knapTree(I, follow) {
    var n = I.items.length, nodes = [], root = relax(I, '-'.repeat(n));
    var inc = { z: root.x.reduce(function (s, v, i) { return s + (v === 1 ? I.items[i][1] : 0); }, 0), set: root.x.map(function (v, i) { return v === 1 ? i + 1 : 0; }).filter(Boolean) };
    var z0 = inc.z, intU = I.items.every(function (p) { return p[1] === Math.round(p[1]); });
    (function visit(key, parent, fix) {
      var r = relax(I, key), d = { id: nodes.length, parent: parent, key: key, fix: fix, F: r.inf ? null : r3(r.F) };
      nodes.push(d);
      var cost = I.items.reduce(function (s, p, i) { return s + (key[i] === '1' ? p[0] : 0); }, 0);
      d.whyF = r.inf ? 'fixed projects cost ' + cost + ' > ' + I.V + ' k€: no bound' : 'F = N + S = ' + r3(r.N) + ' + ' + r3(r.S) + ' k€';
      if (r.inf) { d.status = 'prune-infeasible'; d.why = 'projects fixed to 1 cost ' + cost + ' k€ > budget ' + I.V + ' k€'; return; }
      if (r.F <= inc.z + 1e-9) { d.status = 'prune-bound'; d.why = 'F = ' + r3(r.F) + ' ≤ incumbent ' + inc.z + ' k€'; return; }
      if (r.frac < 0) {
        d.status = 'incumbent'; d.why = 'relaxation is whole and beats ' + inc.z + ' k€: new incumbent ' + r3(r.F) + ' k€';
        inc = { z: r3(r.F), set: r.x.map(function (v, i) { return v === 1 ? i + 1 : 0; }).filter(Boolean) }; return;
      }
      if (follow && intU && follow(key) === 'prune-bound' && Math.floor(r.F + 1e-9) <= inc.z) { d.status = 'prune-bound'; d.why = 'whole earnings: ⌊F⌋ = ' + Math.floor(r.F + 1e-9) + ' ≤ incumbent ' + inc.z + ' k€ (rounding cut)'; return; }
      d.status = 'branch'; d.why = 'F = ' + r3(r.F) + ' > incumbent ' + inc.z + ' k€ and x' + (r.frac + 1) + ' is fractional';
      [1, 0].forEach(function (v) { visit(key.slice(0, r.frac) + v + key.slice(r.frac + 1), d.id, 'x' + (r.frac + 1) + ' = ' + v); });
    })('-'.repeat(n), null, '');
    return { nodes: nodes, z: inc.z, set: inc.set, z0: z0, F0: r3(root.F) };
  }
  function milp(I) {
    var n = I.items.length;
    return ORSolver.solveMILP({ sense: 'max', c: I.items.map(function (p) { return p[1]; }), A: [I.items.map(function (p) { return p[0]; })], ops: ['<='], b: [I.V], ub: new Array(n).fill(1), int: new Array(n).fill(true) });
  }
  function knapOk(I) {
    var q = I.items.map(function (p) { return p[1] / p[0]; });
    if (q.some(function (v, i) { return q.indexOf(v) !== i; })) return false; // ratio ties make the fill order ambiguous
    var T = knapTree(I), m = T.nodes.length;
    return m >= 5 && m <= 13 && T.nodes.some(function (d) { return d.status === 'incumbent'; });
  }

  ColdRun.register({
    id: 'knap-bnb', topic: 'Branch & bound', title: 'Knapsack branch & bound tree', tools: ['tree', 'answers'],
    gen: function (rng, classic) {
      if (classic) return JSON.parse(JSON.stringify(CLASSIC));
      for (;;) {
        var items = [], sw = 0;
        for (var i = 0; i < 5; i++) { var w = rng.int(6, 24); items.push([w, Math.max(3, Math.min(22, Math.round(w * (0.5 + rng() * 0.6))))]); sw += w; }
        var I = { V: Math.round(sw * (0.4 + rng() * 0.15)), items: items };
        if (knapOk(I)) return I;
      }
    },
    statement: function (I) {
      return '<p>A budget of <b>V = ' + I.V + ' k€</b> can fund some of these projects. Each project is funded fully or not at all (x<sub>i</sub> ∈ {0,1}).</p>' +
        '<div class="scroll"><table class="tb tight"><tr><th>project i</th>' + I.items.map(function (_, i) { return '<th>' + (i + 1) + '</th>'; }).join('') + '</tr>' +
        '<tr><th>cost w<sub>i</sub> (k€)</th>' + I.items.map(function (p) { return '<td>' + p[0] + '</td>'; }).join('') + '</tr>' +
        '<tr><th>earning u<sub>i</sub> (k€)</th>' + I.items.map(function (p) { return '<td>' + p[1] + '</td>'; }).join('') + '</tr></table></div>' +
        '<p class="mono">max Σ u<sub>i</sub>x<sub>i</sub> s.t. Σ w<sub>i</sub>x<sub>i</sub> ≤ ' + I.V + ', x<sub>i</sub> ∈ {0,1}</p>' +
        '<p>Solve it by branch &amp; bound with these rules:</p><ul>' +
        '<li>Bound of a node: <b>F = N + S</b> (k€). N = earnings of the projects fixed to 1. S = the LP relaxation of the free projects: fill the remaining budget in decreasing order of u<sub>i</sub>/w<sub>i</sub> (equal ratios: lower i first); the last project that does not fit enters as a fraction.</li>' +
        '<li>Starting incumbent: the root relaxation with its fractional project dropped.</li>' +
        '<li>Branch on the fractional project; search depth-first, the x<sub>i</sub> = 1 child before the x<sub>i</sub> = 0 child.</li>' +
        '<li>Status of a node: <span class="mono">prune-infeasible</span> (projects fixed to 1 exceed V), <span class="mono">prune-bound</span> (F ≤ incumbent), <span class="mono">incumbent</span> (whole relaxation that beats the incumbent), otherwise <span class="mono">branch</span>.</li></ul>' +
        '<p>Draw the complete tree: per node its fixing (e.g. <span class="mono">x3 = 1</span>), F in k€ and its status. Then give the optimum and the root bound.</p>';
    },
    answers: function () {
      return [{ key: 'F0', label: 'LP bound at the root F', unit: 'k€' }, { key: 'z', label: 'Optimal earnings', unit: 'k€' }, { key: 'set', label: 'Projects funded (e.g. 1, 4)', unit: '' }];
    },
    solve: function (I) {
      var T = knapTree(I), S = milp(I);
      if (S.status !== 'optimal' || Math.abs(S.obj - T.z) > 1e-6) throw new Error('knap-bnb: tree optimum ' + T.z + ' ≠ MILP ' + S.obj);
      return { V: I.V, nodes: T.nodes, z: T.z, set: T.set, z0: T.z0, F0: T.F0 };
    },
    perfectWork: function (S) {
      return { tables: [], tokens: [], graph: { edges: [], nodes: [] }, tree: treeWork(S.nodes), answers: { F0: String(S.F0), z: String(S.z), set: S.set.join(', ') } };
    },
    check: function (I, W, S) {
      var stat = {}; playerKeys(W.tree, I.items.length, 'x').forEach(function (g) { if (!(g.key in stat)) stat[g.key] = g.node.status; });
      var T = knapTree(I, function (k) { return stat[k]; }); // follows a valid rounding cut by the player
      var items = treeItems(W.tree, T.nodes, I.items.length, 'x', 'k€'), A = W.answers || {}, set = setOf(A.set);
      var w = set.reduce(function (s, i) { return s + (I.items[i - 1] ? I.items[i - 1][0] : Infinity); }, 0), u = set.reduce(function (s, i) { return s + (I.items[i - 1] ? I.items[i - 1][1] : 0); }, 0);
      items.push(M.item('Root bound F', Math.abs(M.num(A.F0) - S.F0) <= 0.01, S.F0 + ' k€', A.F0, 'greedy LP fill of the whole budget: an upper bound, not a plan'));
      items.push(M.item('Optimal earnings', M.numEq(A.z, S.z), S.z + ' k€', A.z, 'earnings of the final incumbent; every other branch was pruned'));
      items.push(M.item('Projects funded', set.length && w <= I.V && Math.abs(u - S.z) < 1e-9, S.set.join(', '), A.set, !set.length ? 'no projects given' : w > I.V ? 'costs ' + w + ' k€ > budget ' + I.V + ' k€' : u !== S.z ? 'earns ' + u + ' k€, not the optimum ' + S.z + ' k€' : 'an optimal plan'));
      return M.score(items);
    },
    explain: function (I, S) {
      var c = S.set.reduce(function (s, i) { return s + I.items[i - 1][0]; }, 0);
      return '<p>Root F = ' + S.F0 + ' k€, starting incumbent ' + S.z0 + ' k€. The tree closes with projects ' + S.set.join(' + ') + ' (' + c + ' of ' + I.V + ' k€) earning <b>' + S.z + ' k€</b>; every pruned node had F ≤ that.</p>' + stTree(S.nodes, 'x', 'k€');
    }
  });

  // ======================= uncapacitated location B&B (combinatorial bound) =======================
  var U = G.uwlpLogic;
  function D(I) { return { f: I.f, c: I.c, cols: I.c[0] }; }
  // best-first on K (ties: the node created first); prune when K ≥ upper bound; a complete node's K is its true cost
  function uflpTree(I) {
    var d0 = D(I), root = I.f.map(function () { return null; }), nodes = [], open = [], UB = Infinity, best = null;
    function mk(fix, parent, via) {
      var nd = { id: nodes.length, parent: parent, key: U.label(fix), fixArr: fix, fix: via, F: U.K(d0, fix), status: '' };
      var B = U.breakdown(d0, fix);
      nd.whyF = 'K = ' + (B.fees.length ? 'fees ' + B.fees.map(function (i) { return I.f[i]; }).join(' + ') + ' + ' : '') + 'column minima ' + B.cols.map(function (c) { return I.c[c[1]][c[0]]; }).join(' + ');
      nodes.push(nd); return nd;
    }
    open.push(mk(root, null, ''));
    while (open.length) {
      open.sort(function (a, b) { return a.F - b.F || a.id - b.id; });
      var nd = open.shift();
      if (nd.F >= UB) { nd.status = 'prune-bound'; nd.why = 'K = ' + nd.F + ' ≥ upper bound ' + UB; continue; }
      nd.status = 'branch'; nd.why = 'smallest open K = ' + nd.F + ' < upper bound ' + (UB === Infinity ? '∞' : UB);
      U.kids(nd.fixArr).forEach(function (ch) {
        var via = 'y' + (ch.v + 1) + ' = ' + ch.val + (ch.forced ? ', y' + (ch.fix.lastIndexOf(1) + 1) + ' = 1' : ''), c = mk(ch.fix, nd.id, via);
        if (ch.fix.indexOf(null) >= 0) { open.push(c); return; }
        if (c.F < UB) { c.status = 'incumbent'; c.why = 'complete plan, cost ' + c.F + ' < ' + (UB === Infinity ? '∞' : UB) + ': new upper bound'; UB = c.F; best = ch.fix; }
        else { c.status = 'prune-bound'; c.why = 'complete plan, cost ' + c.F + ' ≥ upper bound ' + UB; }
      });
    }
    return { nodes: nodes, UB: UB, open: best.map(function (v, i) { return v ? i + 1 : 0; }).filter(Boolean) };
  }
  function uflpOk(I) {
    var T = uflpTree(I), Ks = T.nodes.map(function (d) { return d.F; });
    return T.nodes.length <= 17 && Ks.every(function (k, i) { return Ks.indexOf(k) === i; }) && T.UB === U.brute(D(I)).K;
  }

  ColdRun.register({
    id: 'uflp-bnb', topic: 'Branch & bound', title: 'Location branch & bound (combinatorial bound)', tools: ['tree', 'answers'],
    gen: function (rng, classic) {
      var S = G.uwlpData.solpetro, base = { f: S.f.slice(), c: S.c.map(function (r) { return r.slice(); }) };
      if (classic) return base;
      for (;;) {
        var I = { f: base.f.map(function (v) { return Math.round(v * (0.8 + rng() * 0.4) / 25) * 25; }), c: base.c.map(function (r) { return r.map(function (v) { return Math.round(v * (0.85 + rng() * 0.3)); }); }) };
        if (uflpOk(I)) return I;
      }
    },
    statement: function (I) {
      var mk = 'ABCDE'.split('').slice(0, I.c[0].length);
      return '<p>Five regions i can host a plant (y<sub>i</sub> = 1 open, 0 closed); every market j is supplied by exactly one open plant. Costs in 1000 $ per year: f<sub>i</sub> = plant fee, c<sub>ij</sub> = cost of supplying all of market j from region i.</p>' +
        '<div class="scroll"><table class="tb tight"><tr><th>region i</th>' + mk.map(function (m) { return '<th>c<sub>i' + m + '</sub></th>'; }).join('') + '<th>f<sub>i</sub></th></tr>' +
        I.c.map(function (r, i) { return '<tr><th>' + (i + 1) + '</th>' + r.map(function (v) { return '<td>' + v + '</td>'; }).join('') + '<td>' + I.f[i] + '</td></tr>'; }).join('') + '</table></div>' +
        '<p>Minimise fees + supply cost by branch &amp; bound with these rules:</p><ul>' +
        '<li>Decide y<sub>1</sub>, y<sub>2</sub>, … in this order; each branching makes a y = 1 child and a y = 0 child. If the y = 0 child leaves exactly one region undecided and none open, that region is fixed to 1 in the same node.</li>' +
        '<li>Lower bound of a node: <b>K</b> = fees of the regions fixed to 1 + for every market the smallest c<sub>ij</sub> over the regions not fixed to 0. For a node with every y fixed, K is its true cost.</li>' +
        '<li>Best-first: always expand the open node with the smallest K. A complete node that is cheaper than the upper bound becomes the incumbent (new upper bound).</li>' +
        '<li>Status: <span class="mono">prune-bound</span> when K ≥ the upper bound at the moment the node is taken (or created, for a complete node), <span class="mono">incumbent</span>, otherwise <span class="mono">branch</span>.</li></ul>' +
        '<p>Draw the complete tree: per node its fixing (e.g. <span class="mono">y2 = 0</span>), K in 1000 $/year and its status. Then give the optimum and the root bound.</p>';
    },
    answers: function () {
      return [{ key: 'K0', label: 'Lower bound K at the root', unit: '1000 $/yr' }, { key: 'z', label: 'Optimal total cost', unit: '1000 $/yr' }, { key: 'open', label: 'Regions open (e.g. 2, 5)', unit: '' }];
    },
    solve: function (I) {
      var T = uflpTree(I);
      return { nodes: T.nodes.map(function (d) { return { id: d.id, parent: d.parent, key: d.key, fix: d.fix, F: d.F, status: d.status, why: d.why, whyF: d.whyF }; }), z: T.UB, open: T.open, K0: T.nodes[0].F };
    },
    perfectWork: function (S) {
      return { tables: [], tokens: [], graph: { edges: [], nodes: [] }, tree: treeWork(S.nodes), answers: { K0: String(S.K0), z: String(S.z), open: S.open.join(', ') } };
    },
    check: function (I, W, S) {
      var items = treeItems(W.tree, S.nodes, I.f.length, 'y', '1000 $/yr'), A = W.answers || {}, set = setOf(A.open);
      var fix = I.f.map(function (_, i) { return set.indexOf(i + 1) >= 0 ? 1 : 0; }), valid = set.length && set.every(function (i) { return i >= 1 && i <= I.f.length; });
      var cost = valid ? U.K(D(I), fix) : NaN;
      items.push(M.item('Root bound K', M.numEq(A.K0, S.K0), S.K0 + ' 1000 $/yr', A.K0, 'no fees yet: the sum of the column minima'));
      items.push(M.item('Optimal total cost', M.numEq(A.z, S.z), S.z + ' 1000 $/yr', A.z, 'the last incumbent; every other node ended with K ≥ it'));
      items.push(M.item('Regions open', valid && cost === S.z, S.open.join(', '), A.open, !valid ? 'no valid regions given' : cost !== S.z ? 'this open set costs ' + cost + ', not ' + S.z : 'an optimal open set'));
      return M.score(items);
    },
    explain: function (I, S) {
      return '<p>Root K = ' + S.K0 + '. Best-first ends with regions ' + S.open.join(' + ') + ' open at <b>' + S.z + ' (1000 $/yr)</b>; all remaining nodes had K ≥ that.</p>' + stTree(S.nodes, 'y', '');
    }
  });
})();
