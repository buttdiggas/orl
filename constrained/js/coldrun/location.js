/* Cold Run generators: facility location.
   uflp-model   : UFLP model rows from tokens on the reseller case of Episode 6 (optimum 172 k€/yr), plus the optimum.
   cwlp-model   : CWLP rows (demand, written-out capacity row a_i·y_i, big-M link) on the depot case of Episode 7 (540 / 555 €/day).
   cwlp-sets    : cost every open set in a table (capacity, covers demand, cost), then the best set (classic: the fire, 570 €/day).
   cwlp-shadow  : total cost and the shadow price of every capacity row (classic: the demand jump, 720 €/day, Zephyr 2 €/day per t).
   Solving reuses G.locLogic (location.js) and G.modes.cwlp.core (cwlp.js, ORSolver). The CWLP core keeps fees f and
   transport costs c fixed, so CWLP variants perturb only the walls a and the demands d. */
(function () {
  var M = ColdRun.M;
  function r6(x) { return Math.round(x * 1e6) / 1e6; }
  function fmt(x) { return String(r6(x)); }
  // every body with its ∀ part before or after it
  function withQ(bodies, qs) { var out = []; bodies.forEach(function (b) { qs.forEach(function (q) { out.push(b + ' ' + q, q + ' ' + b); }); }); return out; }
  var QIJ = ['∀i∈I,j∈J', '∀i∈I ∀j∈J', '∀j∈J ∀i∈I'];
  var FIX = 'Σi∈I f_i y_i', TRS = ['Σi∈I Σj∈J c_ij x_ij', 'Σj∈J Σi∈I c_ij x_ij'], OBJ = [];
  ['min', 'min F ='].forEach(function (p) { TRS.forEach(function (t) { OBJ.push(p + ' ' + FIX + ' + ' + t, p + ' ' + t + ' + ' + FIX); }); });
  var BASE_TOK = ['min', 'max', 'F', '=', '≤', '≥', '+', '−', '·', 'Σi∈I', 'Σj∈J', 'f_i', 'c_ij', 'x_ij', 'y_i', '∀i∈I', '∀j∈J', '∀i∈I,j∈J', '∈', '{0,1}', 'binary', '0', '1'];
  // "{C, Z}", "C,Z", "CZ" -> sorted ids, or null if any part is not an id
  function parseSet(s, ids) {
    var p = M.path(String(s == null ? '' : s).replace(/[{}]/g, ''), ids);
    if (!p.length || p.some(function (x) { return ids.indexOf(x) < 0; })) return null;
    return ids.filter(function (i) { return p.indexOf(i) >= 0; });
  }
  function name(ids) { return '{' + ids.join(', ') + '}'; }
  function tbl(head, rows) { return '<div class="scroll"><table class="tb tight"><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr>' + rows.map(function (r) { return '<tr>' + r.map(function (c, k) { return k ? '<td>' + c + '</td>' : '<th>' + c + '</th>'; }).join('') + '</tr>'; }).join('') + '</table></div>'; }
  function bestSetItem(W, ids, setCost, best, unit) {
    var g = parseSet(W.answers.set, ids), ok = !!g && setCost[name(g)] !== undefined && Math.abs(setCost[name(g)] - best) < 1e-6;
    var exp = Object.keys(setCost).filter(function (k) { return Math.abs(setCost[k] - best) < 1e-6; });
    return M.item('Best open set', ok, exp.join(' or '), W.answers.set, (exp.length > 1 ? 'tie: any of these is optimal; ' : '') + 'the set with the lowest fees + transport (' + best + ' ' + unit + ')');
  }

  // ======================= UFLP model (reseller case, Episode 6) =======================
  var UF = {
    obj: { lbl: 'Objective', alts: OBJ, why: 'fees of the opened sites plus the cost of every assignment, minimised' },
    asg: { lbl: 'Assignment', alts: withQ(['Σi∈I x_ij = 1', 'Σi∈I x_ij ≥ 1'], ['∀j∈J']), why: 'every market j is served by one reseller: Σ over i, one row per j' },
    link: { lbl: 'Link', alts: withQ(['x_ij ≤ y_i', 'y_i ≥ x_ij', 'x_ij − y_i ≤ 0'], QIJ), why: 'only an opened reseller may serve: x_ij ≤ y_i for every pair (i, j)' },
    dy: { lbl: 'Domain of y', alts: withQ(['y_i ∈ {0,1}', 'y_i binary'], ['∀i∈I']), why: 'a reseller is opened or not: binary' },
    dx: { lbl: 'Domain of x', alts: withQ(['x_ij ∈ {0,1}', 'x_ij binary', 'x_ij ≥ 0'], QIJ), why: 'binary, or x_ij ≥ 0 (each market goes to its cheapest open reseller anyway)' }
  };
  var UFK = ['obj', 'asg', 'link', 'dy', 'dx'];
  ColdRun.register({
    id: 'uflp-model', topic: 'Location', title: 'UFLP: model rows and optimum', tools: ['tokens', 'answers'],
    gen: function (rng, classic) {
      var S = G.locData.spin;
      return { ids: S.res.map(function (r) { return r.id; }), mk: S.mk.map(function (m) { return m.id; }), mkNames: S.mk.map(function (m) { return m.name; }),
        f: S.res.map(function (r) { return classic ? r.f : Math.max(30, r.f + rng.int(-25, 25)); }),
        c: S.c.map(function (row) { return row.map(function (v) { return classic ? v : Math.max(1, v + rng.int(-4, 4)); }); }) };
    },
    statement: function (I) {
      return '<p>A sports brand picks gateway resellers I = {' + I.ids.join(', ') + '} for the markets J = {' + I.mk.join(', ') + '}. f<sub>i</sub> is the yearly fee of reseller i, c<sub>ij</sub> the yearly transport cost if i serves all of market j, both in 1000 €/year:</p>' +
        tbl(['reseller', 'f<sub>i</sub>'].concat(I.mk), I.ids.map(function (id, i) { return [id, I.f[i]].concat(I.c[i]); })) +
        '<p>y<sub>i</sub> = 1 if reseller i is used; x<sub>ij</sub> = 1 if i serves market j. Every market is served by exactly one used reseller.</p>' +
        '<ol><li>Write the model in general form (sums over I and J), each constraint with its ∀ part: objective, assignment row, link row, domain of y, domain of x.</li>' +
        '<li>Give the optimal open set and the minimal cost in 1000 €/year.</li></ol>';
    },
    board: function () { return { lines: UFK.map(function (k) { return UF[k].lbl; }), palette: BASE_TOK }; },
    answers: function () { return [{ key: 'set', label: 'Optimal open set, e.g. {A, B}', unit: '' }, { key: 'obj', label: 'Minimal cost', unit: '1000 €/year' }]; },
    solve: function (I) {
      var D = { res: I.ids.map(function (id, i) { return { id: id, f: I.f[i] }; }), mk: I.mk.map(function (id) { return { id: id }; }), c: I.c };
      var E = G.locLogic.enumerate(D), setCost = {};
      Object.keys(E.bySet).forEach(function (k) { var b = E.bySet[k]; setCost[G.locLogic.setName(D, b.open)] = b.total; });
      return { ids: I.ids, setCost: setCost, obj: E.best.total, set: G.locLogic.setName(D, E.best.open),
        asg: E.best.asg.map(function (i, j) { return I.mk[j] + '←' + I.ids[i]; }) };
    },
    perfectWork: function (S) {
      return { tables: [], graph: { edges: [], nodes: [] }, tree: [], answers: { set: S.set, obj: String(S.obj) },
        tokens: UFK.map(function (k) { return { label: UF[k].lbl, items: UF[k].alts[0].split(' ') }; }) };
    },
    check: function (I, W, S) {
      var items = UFK.map(function (k) { var l = M.line(W, UF[k].lbl); return M.item(UF[k].lbl, M.seqEq(l, UF[k].alts), UF[k].alts[0], l.join(' '), UF[k].why); });
      items.push(bestSetItem(W, S.ids, S.setCost, S.obj, '1000 €/year'));
      items.push(M.item('Minimal cost', M.numEq(W.answers.obj, S.obj), S.obj + ' (1000 €/year)', W.answers.obj, 'fees of the open set + each market at its cheapest open reseller'));
      return M.score(items);
    },
    explain: function (I, S) { return '<p>Open ' + S.set + ': ' + S.asg.join(', ') + '. Cost ' + S.obj + ' (1000 €/year).</p>'; }
  });

  // ======================= CWLP shared data (depot case, Episode 7) =======================
  function cw() { return G.modes.cwlp.core; }
  function cwGen(rng, classic, a, d) {
    var C = cw(), D = C.data;
    for (;;) {
      var A = a.map(function (v) { return classic ? v : Math.max(10, v + rng.int(-6, 6)); }), Dm = d.map(function (v) { return classic ? v : Math.max(5, v + rng.int(-4, 4)); });
      var tot = Dm.reduce(function (s, x) { return s + x; }, 0), cap = A.reduce(function (s, x) { return s + x; }, 0);
      if (classic || cap >= tot) return { ids: D.ids, names: D.names, f: D.f, c: D.c, a: A, d: Dm };
    }
  }
  function cwData(I, showA) {
    var br = I.d.map(function (_, j) { return 'branch ' + (j + 1); });
    return tbl(['depot', 'fee f<sub>i</sub> (€/day)'].concat(showA ? ['wall a<sub>i</sub> (t/day)'] : []).concat(br.map(function (b) { return b + ' (€/t)'; })),
      I.ids.map(function (id, i) { return [id + ' ' + I.names[i], I.f[i]].concat(showA ? [I.a[i]] : []).concat(I.c[i]); }).concat([['demand d<sub>j</sub> (t/day)', ''].concat(showA ? [''] : []).concat(I.d)]));
  }
  function cwSets(I) {
    var C = cw(), tot = I.d.reduce(function (s, x) { return s + x; }, 0);
    return C.sets.map(function (s) {
      var cap = C.cap(s, I.a), cov = cap >= tot, r = cov ? C.ship(s, I.a, I.d) : null;
      return { set: C.setName(s), cap: cap, covers: cov, cost: r && r.ok ? r6(r.total) : null };
    });
  }

  // ======================= CWLP model rows =======================
  var CW = {
    obj: { lbl: 'Objective', alts: OBJ, why: 'fees of the open depots plus € per tonne times tonnes shipped' },
    dem: { lbl: 'Demand', alts: withQ(['Σi∈I x_ij ≥ d_j', 'Σi∈I x_ij = d_j'], ['∀j∈J']), why: 'each branch receives its demand: Σ over depots i, one row per branch j' },
    bigm: { lbl: 'Big-M link', alts: withQ(['x_ij ≤ M y_i', 'M y_i ≥ x_ij', 'x_ij − M y_i ≤ 0'], QIJ), why: 'a closed depot (y_i = 0) ships nothing; open, M must not cut a feasible flow' }
  };
  function capLbl(I) { return 'Capacity row of depot ' + I.ids[I.k]; }
  ColdRun.register({
    id: 'cwlp-model', topic: 'Location', title: 'CWLP: capacity row and big-M', tools: ['tokens', 'answers'],
    gen: function (rng, classic) {
      var D = cw().data, I = cwGen(rng, classic, D.a, D.d);
      I.k = classic ? 0 : rng.int(0, 2); I.j = classic ? 3 : rng.int(0, 4);
      return I;
    },
    statement: function (I) {
      return '<p>A courier chooses transshipment depots I = {' + I.ids.join(', ') + '} for its branches J = {1, …, ' + I.d.length + '}. Each open depot i has a wall: it handles at most a<sub>i</sub> t/day. Transport costs c<sub>ij</sub> in € per tonne:</p>' + cwData(I, true) +
        '<p>y<sub>i</sub> = 1 if depot i is open; x<sub>ij</sub> = tonnes per day from depot i to branch j (token <span class="mono">x_C1</span> = x<sub>C1</sub>, <span class="mono">y_C</span> = y<sub>C</sub>). A branch may be split across depots.</p>' +
        '<ol><li>Objective in general form.</li><li>Demand rows in general form, with their ∀ part.</li><li>The capacity row of depot <b>' + I.ids[I.k] + '</b>, written out with its variables and numbers.</li>' +
        '<li>The big-M link row in general form, with its ∀ part, and the smallest valid M for the pair (' + I.ids[I.k] + ', ' + (I.j + 1) + ') in t/day.</li>' +
        '<li>The minimal cost in €/day without any walls (each branch from its cheapest open depot) and with the walls.</li></ol>';
    },
    board: function (I) {
      var v = [];
      I.ids.forEach(function (id) { v.push('y_' + id); I.d.forEach(function (_, j) { v.push('x_' + id + (j + 1)); }); });
      return { lines: ['Objective', 'Demand', capLbl(I), 'Big-M link'],
        palette: BASE_TOK.concat(['d_j', 'a_i', 'M']).concat(I.a.map(String).filter(function (x, k, s) { return s.indexOf(x) === k; })).concat(v) };
    },
    answers: function () { return [{ key: 'M', label: 'Smallest valid M for the named pair', unit: 't/day' }, { key: 'free', label: 'Minimal cost without walls', unit: '€/day' }, { key: 'obj', label: 'Minimal cost with walls', unit: '€/day' }]; },
    solve: function (I) {
      var C = cw(), id = I.ids[I.k], row = { c: {}, op: '<=', rhs: 0 }, big = I.a.map(function () { return 1e9; });
      I.d.forEach(function (_, j) { row.c['x_' + id + (j + 1)] = 1; });
      row.c['y_' + id] = -I.a[I.k];
      var free = Math.min.apply(null, C.sets.map(function (s) { return C.ship(s, big, I.d).total; }));
      return { row: row, capLbl: capLbl(I), M: Math.min(I.a[I.k], I.d[I.j]), a: I.a[I.k], dj: I.d[I.j], free: r6(free), obj: r6(C.milp(I.a, I.d, 'tight').obj) };
    },
    perfectWork: function (S) {
      var toks = [];
      Object.keys(S.row.c).forEach(function (v) { if (/^x/.test(v)) { if (toks.length) toks.push('+'); toks.push(v); } });
      return { tables: [], graph: { edges: [], nodes: [] }, tree: [], answers: { M: String(S.M), free: fmt(S.free), obj: fmt(S.obj) },
        tokens: [{ label: 'Objective', items: OBJ[0].split(' ') }, { label: 'Demand', items: CW.dem.alts[0].split(' ') },
          { label: S.capLbl, items: toks.concat(['≤', String(S.a), '·', Object.keys(S.row.c).filter(function (v) { return /^y/.test(v); })[0]]) },
          { label: 'Big-M link', items: CW.bigm.alts[0].split(' ') }] };
    },
    check: function (I, W, S) {
      var items = [], id = I.ids[I.k];
      ['obj', 'dem'].forEach(function (k) { var l = M.line(W, CW[k].lbl); items.push(M.item(CW[k].lbl, M.seqEq(l, CW[k].alts), CW[k].alts[0], l.join(' '), CW[k].why)); });
      var cl = M.line(W, S.capLbl), want = Object.keys(S.row.c).filter(function (v) { return /^x/.test(v); }).join(' + ') + ' ≤ ' + S.a + '·y_' + id;
      items.push(M.item(S.capLbl, M.rowEq(M.lin(cl), S.row), want, cl.join(' '), 'everything leaving ' + id + ' fits its wall, and only when ' + id + ' is open: a_i·y_i on the right'));
      var bl = M.line(W, 'Big-M link');
      items.push(M.item('Big-M link', M.seqEq(bl, CW.bigm.alts), CW.bigm.alts[0], bl.join(' '), CW.bigm.why));
      items.push(M.item('Smallest valid M', M.numEq(W.answers.M, S.M), S.M + ' t/day', W.answers.M, 'x_' + id + (I.j + 1) + ' can never exceed the wall (' + S.a + ') nor the demand (' + S.dj + '): M = min(a_i, d_j)'));
      items.push(M.item('Minimal cost without walls', M.numEq(W.answers.free, S.free), S.free + ' €/day', W.answers.free, 'drop the capacity rows: fees + each branch at its cheapest open depot, c_ij·d_j'));
      items.push(M.item('Minimal cost with walls', M.numEq(W.answers.obj, S.obj), S.obj + ' €/day', W.answers.obj, 'the walls force a different or bigger open set: re-cost the sets that cover total demand'));
      return M.score(items);
    },
    explain: function (I, S) { return '<p>Without walls ' + S.free + ' €/day; the walls raise the optimum to ' + S.obj + ' €/day. M = min(a, d) = ' + S.M + ' t/day keeps the relaxation tight.</p>'; }
  });

  // ======================= CWLP: cost every open set =======================
  var SET_HEAD = ['open set', 'capacity', 'covers', 'cost'];
  function yes(s) { s = String(s || '').trim().toLowerCase(); return /^(yes|y|✓|true|ja)$/.test(s) ? true : /^(no|n|✗|x|false|nein)$/.test(s) ? false : null; }
  ColdRun.register({
    id: 'cwlp-sets', topic: 'Location', title: 'CWLP: cost the open sets', tools: ['table', 'answers'],
    gen: function (rng, classic) { var D = cw().data; return cwGen(rng, classic, D.fireA, D.d); },
    statement: function (I) {
      var tot = I.d.reduce(function (s, x) { return s + x; }, 0);
      return '<p>Capacitated depot choice. Depots ' + I.ids.join(', ') + ' with fee, wall a<sub>i</sub> and transport cost per tonne; branch demands in t/day (total ' + tot + ' t/day). A branch may be split across open depots.</p>' + cwData(I, true) +
        '<ol><li>Make a table with the columns <span class="mono">open set</span>, <span class="mono">capacity</span> (t/day), <span class="mono">covers</span> (yes/no: capacity ≥ total demand) and <span class="mono">cost</span> (minimal fees + transport in €/day; <span class="mono">—</span> if the set cannot cover the demand). One row for each of the 7 non-empty open sets, e.g. <span class="mono">{C, Z}</span>.</li>' +
        '<li>Give the best open set and its cost in €/day.</li></ol>';
    },
    answers: function () { return [{ key: 'set', label: 'Best open set, e.g. {C, Z}', unit: '' }, { key: 'obj', label: 'Its cost', unit: '€/day' }]; },
    solve: function (I) {
      var rows = cwSets(I), setCost = {}, best = Infinity;
      rows.forEach(function (r) { if (r.cost !== null) { setCost[r.set] = r.cost; best = Math.min(best, r.cost); } });
      return { ids: I.ids, rows: rows, setCost: setCost, obj: best, set: Object.keys(setCost).filter(function (k) { return setCost[k] === best; })[0] };
    },
    perfectWork: function (S) {
      return { tokens: [], graph: { edges: [], nodes: [] }, tree: [], answers: { set: S.set, obj: fmt(S.obj) },
        tables: [{ head: SET_HEAD.slice(), rows: S.rows.map(function (r) { return [r.set, String(r.cap), r.covers ? 'yes' : 'no', r.cost === null ? '—' : fmt(r.cost)]; }) }] };
    },
    check: function (I, W, S) {
      var T = M.findTable(W, SET_HEAD), got = T ? T.rows : [], items = [], used = {};
      // match by the set named in the row; a row whose set cell is unreadable falls back to its position
      var idx = S.rows.map(function (r) { var k = -1; got.forEach(function (g, j) { var p = parseSet(T.get(g, 'open set'), S.ids); if (k < 0 && !used[j] && p && name(p) === r.set) k = j; }); if (k >= 0) used[k] = true; return k; });
      idx = idx.map(function (k, n) { return k >= 0 || used[n] || !got[n] || parseSet(T.get(got[n], 'open set'), S.ids) ? k : n; });
      S.rows.forEach(function (r, n) {
        var g = idx[n] >= 0 ? got[idx[n]] : null, miss = !T ? 'work missing: no table with columns ' + SET_HEAD.join(', ') : !g ? 'row missing' : '';
        var gs = g ? T.get(g, 'open set') : '', gc = g ? T.get(g, 'capacity') : '', gv = g ? T.get(g, 'covers') : '', gk = g ? T.get(g, 'cost') : '';
        var ps = parseSet(gs, S.ids);
        items.push(M.item(r.set + ' · open set', !miss && !!ps && name(ps) === r.set, r.set, gs, miss || 'each of the 7 non-empty sets once'));
        items.push(M.item(r.set + ' · capacity', !miss && M.numEq(gc, r.cap), r.cap + ' t/day', gc, miss || 'sum of the walls of the open depots'));
        items.push(M.item(r.set + ' · covers', !miss && yes(gv) === r.covers, r.covers ? 'yes' : 'no', gv, miss || r.cap + (r.covers ? ' ≥ ' : ' < ') + 'total demand'));
        items.push(M.item(r.set + ' · cost', !miss && (r.cost === null ? /^(—|–|-|infeasible|n\/a|none|∞)$/i.test(gk) : M.numEq(gk, r.cost)), r.cost === null ? '—' : r.cost + ' €/day', gk,
          miss || (r.cost === null ? 'cannot cover the demand: no plan' : 'fees + cheapest shipping within the walls (split branches if a wall is full)')));
      });
      items.push(bestSetItem(W, S.ids, S.setCost, S.obj, '€/day'));
      items.push(M.item('Best cost', M.numEq(W.answers.obj, S.obj), S.obj + ' €/day', W.answers.obj, 'the smallest cost in the table'));
      return M.score(items);
    },
    explain: function (I, S) { return '<p>Only sets with capacity ≥ demand get a price. Best: ' + S.set + ' at ' + S.obj + ' €/day.</p>'; }
  });

  // ======================= CWLP: capacity shadow prices =======================
  ColdRun.register({
    id: 'cwlp-shadow', topic: 'Location', title: 'CWLP: capacity shadow prices', tools: ['answers', 'table'],
    gen: function (rng, classic) {
      var C = cw(), D = C.data, all = [true, true, true];
      for (;;) {
        var I = cwGen(rng, classic, D.fireA, D.jumpD), R = C.ship(all, I.a, I.d);
        if (classic) return I;
        if (!R.ok || !R.shadow.some(function (s) { return s > 1e-9; })) continue;
        // reject degenerate draws: the shadow price must hold for one t/day more and one t/day less on every wall
        if (I.a.every(function (_, i) {
          var up = I.a.slice(), dn = I.a.slice(); up[i]++; dn[i]--;
          var U = C.ship(all, up, I.d), Dn = C.ship(all, dn, I.d);
          return U.ok && Dn.ok && Math.abs(R.total - U.total - R.shadow[i]) < 1e-6 && Math.abs(Dn.total - R.total - R.shadow[i]) < 1e-6;
        })) return I;
      }
    },
    statement: function (I) {
      var R = cw().ship([true, true, true], I.a, I.d);
      return '<p>All three depots are open. Data (fees in €/day, walls and demand in t/day, transport in € per tonne):</p>' + cwData(I, true) +
        '<p>A solver returns this optimal shipping plan, in t/day:</p>' + tbl(['depot'].concat(I.d.map(function (_, j) { return 'branch ' + (j + 1); })), I.ids.map(function (id, i) { return [id].concat(R.x[i].map(fmt)); })) +
        '<ol><li>The total cost (fees + transport) in €/day.</li><li>The shadow price of each depot\'s capacity row: how many €/day one more t/day of wall would save (0 if it saves nothing).</li></ol>';
    },
    answers: function (I) { return [{ key: 'obj', label: 'Total cost', unit: '€/day' }].concat(I.ids.map(function (id) { return { key: 'sh' + id, label: 'Shadow price of ' + id + '\'s wall', unit: '€/day per t/day' }; })); },
    solve: function (I) {
      var R = cw().ship([true, true, true], I.a, I.d);
      return { ids: I.ids, obj: r6(R.total), fixed: R.fixed, trans: r6(R.trans), shadow: R.shadow.map(r6), load: R.x.map(function (r) { return r6(r.reduce(function (s, x) { return s + x; }, 0)); }), a: I.a };
    },
    perfectWork: function (S) {
      var A = { obj: fmt(S.obj) };
      S.ids.forEach(function (id, i) { A['sh' + id] = fmt(S.shadow[i]); });
      return { tables: [], tokens: [], graph: { edges: [], nodes: [] }, tree: [], answers: A };
    },
    check: function (I, W, S) {
      var items = [M.item('Total cost', M.numEq(W.answers.obj, S.obj), S.obj + ' €/day', W.answers.obj, 'fees ' + S.fixed + ' + transport ' + S.trans + ' (Σ c_ij·x_ij)')];
      S.ids.forEach(function (id, i) {
        var full = Math.abs(S.load[i] - S.a[i]) < 1e-6;
        items.push(M.item('Shadow price of ' + id + '\'s wall', M.numEq(W.answers['sh' + id], S.shadow[i]), S.shadow[i] + ' €/day per t/day', W.answers['sh' + id],
          !full ? id + ' ships ' + S.load[i] + ' of ' + S.a[i] + ' t/day: spare room is worth 0' : 'the wall is full: one more tonne at ' + id + ' replaces the dearest tonne it could take over, saving the € per tonne difference'));
      });
      return M.score(items);
    },
    explain: function (I, S) { return '<p>Total ' + S.obj + ' €/day. Shadow prices ' + S.ids.map(function (id, i) { return id + ' ' + S.shadow[i]; }).join(', ') + ' €/day per t/day: only full walls can be worth more than 0.</p>'; }
  });
})();
