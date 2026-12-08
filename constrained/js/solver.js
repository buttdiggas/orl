/* Kranich Logistics — LP / MILP solver core.
   Dense two-phase simplex (Bland's rule) + branch-and-bound that records its tree,
   so levels can SHOW the B&B tree and GAMS lessons can report .L and .M values.
   Problem format:
   { sense:'max'|'min', c:[n], A:[[n]...m], ops:['<='|'>='|'='], b:[m],
     lb:[n] (default 0, -Infinity = free), ub:[n] (default Infinity), int:[n] bool } */
var ORSolver = (function () {
  var EPS = 1e-9;

  function simplexStd(c, A, ops, b) {
    // maximize c x, s.t. A x (ops) b, x >= 0. Returns {status,x,obj,duals}
    var m = A.length, n = c.length, i, j;
    var rows = [], sign = [];
    for (i = 0; i < m; i++) {
      var r = A[i].slice(), rhs = b[i], op = ops[i], s = 1;
      if (rhs < 0) { r = r.map(function (v) { return -v; }); rhs = -rhs; s = -1;
        op = op === '<=' ? '>=' : op === '>=' ? '<=' : '='; }
      rows.push({ a: r, rhs: rhs, op: op }); sign.push(s);
    }
    // columns: n original | slack/surplus per row (if any) | artificial per row (if needed)
    var nSlack = 0, slackCol = [], artCol = [], idCol = [];
    rows.forEach(function (r, i) { slackCol[i] = r.op === '=' ? -1 : n + nSlack++; });
    var nArt = 0, base = n + nSlack;
    rows.forEach(function (r, i) { artCol[i] = r.op === '<=' ? -1 : base + nArt++; });
    var N = base + nArt, T = [], basis = [];
    for (i = 0; i < m; i++) {
      var row = new Array(N + 1).fill(0);
      for (j = 0; j < n; j++) row[j] = rows[i].a[j];
      if (slackCol[i] >= 0) row[slackCol[i]] = rows[i].op === '<=' ? 1 : -1;
      if (artCol[i] >= 0) row[artCol[i]] = 1;
      row[N] = rows[i].rhs;
      T.push(row);
      basis[i] = rows[i].op === '<=' ? slackCol[i] : artCol[i];
      idCol[i] = basis[i];
    }
    function pivot(pr, pc) {
      var p = T[pr][pc], k;
      for (k = 0; k <= N; k++) T[pr][k] /= p;
      for (var r = 0; r < m; r++) if (r !== pr && Math.abs(T[r][pc]) > EPS) {
        var f = T[r][pc]; for (k = 0; k <= N; k++) T[r][k] -= f * T[pr][k];
      }
      basis[pr] = pc;
    }
    function run(cost, allowed) {
      // maximize cost·x over current tableau; returns 'optimal'|'unbounded'
      var maxIt = Math.max(5000, 50 * (m + N));
      for (var it = 0; it < maxIt; it++) {
        var enter = -1;
        for (var jj = 0; jj < N; jj++) {
          if (!allowed(jj) || basis.indexOf(jj) >= 0) continue;
          var rc = cost[jj];
          for (var r = 0; r < m; r++) rc -= cost[basis[r]] * T[r][jj];
          if (rc > EPS) { enter = jj; break; } // Bland: first improving column
        }
        if (enter < 0) return 'optimal';
        var leave = -1, best = Infinity;
        for (r = 0; r < m; r++) if (T[r][enter] > EPS) {
          var ratio = T[r][N] / T[r][enter];
          if (ratio < best - EPS || (Math.abs(ratio - best) <= EPS && basis[r] < basis[leave])) { best = ratio; leave = r; }
        }
        if (leave < 0) return 'unbounded';
        pivot(leave, enter);
      }
      return 'limit'; // iteration cap hit: do not pretend the point is optimal
    }
    var isArt = function (j) { return j >= base; };
    if (nArt > 0) {
      var c1 = new Array(N).fill(0); for (j = base; j < N; j++) c1[j] = -1;
      if (run(c1, function () { return true; }) === 'limit') return { status: 'limit' };
      var infeas = 0; for (i = 0; i < m; i++) if (isArt(basis[i])) infeas += T[i][N];
      if (infeas > 1e-7) return { status: 'infeasible' };
      for (i = 0; i < m; i++) if (isArt(basis[i])) { // drive artificials out
        for (j = 0; j < base; j++) if (Math.abs(T[i][j]) > EPS) { pivot(i, j); break; }
      }
    }
    var c2 = new Array(N).fill(0); for (j = 0; j < n; j++) c2[j] = c[j];
    var st = run(c2, function (j) { return !isArt(j); });
    if (st === 'unbounded' || st === 'limit') return { status: st };
    var x = new Array(n).fill(0);
    for (i = 0; i < m; i++) if (basis[i] < n) x[basis[i]] = T[i][N];
    var obj = 0; for (j = 0; j < n; j++) obj += c[j] * x[j];
    // duals y_i = c_B B^-1 e_i, read from the column that started as identity for row i
    var duals = [];
    for (i = 0; i < m; i++) {
      var col = idCol[i], y = 0;
      for (var r = 0; r < m; r++) y += c2[basis[r]] * T[r][col];
      duals[i] = y * sign[i];
    }
    return { status: 'optimal', x: x, obj: obj, duals: duals };
  }

  function solveLP(p) {
    var n = p.c.length, m = p.A.length, cols = [], j, i;
    var lb = p.lb || [], ub = p.ub || [];
    // variable transform: x_j = shift + x' (lb finite) or x+ - x- (free)
    for (j = 0; j < n; j++) {
      var l = lb[j] === undefined ? 0 : lb[j];
      cols.push(l === -Infinity ? { free: true, shift: 0 } : { free: false, shift: l });
    }
    var map = []; // new column index list per original var
    var nn = 0; cols.forEach(function (cc, j) { map[j] = cc.free ? [nn++, nn++] : [nn++]; });
    var dir = p.sense === 'min' ? -1 : 1, c = new Array(nn).fill(0), A = [], ops = [], b = [];
    for (j = 0; j < n; j++) { c[map[j][0]] = dir * p.c[j]; if (cols[j].free) c[map[j][1]] = -dir * p.c[j]; }
    for (i = 0; i < m; i++) {
      var row = new Array(nn).fill(0), rhs = p.b[i];
      for (j = 0; j < n; j++) { var a = p.A[i][j] || 0; if (!a) continue;
        row[map[j][0]] += a; if (cols[j].free) row[map[j][1]] -= a; rhs -= a * cols[j].shift; }
      A.push(row); ops.push(p.ops[i]); b.push(rhs);
    }
    var extra = 0;
    for (j = 0; j < n; j++) {
      var u = ub[j] === undefined ? Infinity : ub[j];
      if (u < Infinity) { var r2 = new Array(nn).fill(0); r2[map[j][0]] = 1; if (cols[j].free) r2[map[j][1]] = -1;
        A.push(r2); ops.push('<='); b.push(u - cols[j].shift); extra++; }
    }
    var res = simplexStd(c, A, ops, b);
    if (res.status !== 'optimal') return res;
    var x = [];
    for (j = 0; j < n; j++) x[j] = cols[j].shift + res.x[map[j][0]] - (cols[j].free ? res.x[map[j][1]] : 0);
    var obj = 0; for (j = 0; j < n; j++) obj += p.c[j] * x[j];
    var duals = res.duals.slice(0, m).map(function (y) { return dir * y; });
    return { status: 'optimal', x: x.map(clean), obj: clean(obj), duals: duals.map(clean) };
  }

  function clean(v) { var r = Math.round(v); return Math.abs(v - r) < 1e-7 ? r : Math.round(v * 1e6) / 1e6; }

  // Branch & bound with recorded tree. opts: {nodeLimit, strategy:'depth'|'best'}
  function solveMILP(p, opts) {
    opts = opts || {};
    var limit = opts.nodeLimit || 2000, tree = [], best = null, dir = p.sense === 'min' ? -1 : 1;
    var stack = [{ lb: (p.lb || []).slice(), ub: (p.ub || []).slice(), parent: null, label: 'root', depth: 0 }];
    while (stack.length && tree.length < limit) {
      if (opts.strategy === 'best') stack.sort(function (a, b) { return (a.bound || 0) - (b.bound || 0); });
      var nd = stack.pop(), id = tree.length;
      var res = solveLP({ sense: p.sense, c: p.c, A: p.A, ops: p.ops, b: p.b, lb: nd.lb, ub: nd.ub });
      var node = { id: id, parent: nd.parent, label: nd.label, depth: nd.depth, status: '', obj: null, x: null };
      tree.push(node);
      if (res.status !== 'optimal') { node.status = res.status === 'infeasible' ? 'infeasible' : 'unbounded'; continue; }
      node.obj = res.obj; node.x = res.x;
      if (best && dir * res.obj <= dir * best.obj + 1e-9) { node.status = 'pruned'; continue; }
      var frac = -1, fv = 0;
      for (var j = 0; j < p.c.length; j++) if (p.int && p.int[j] && Math.abs(res.x[j] - Math.round(res.x[j])) > 1e-6) { frac = j; fv = res.x[j]; break; }
      if (frac < 0) { node.status = 'integer'; best = { x: res.x, obj: res.obj, node: id }; continue; }
      node.status = 'branched'; node.branchVar = frac;
      var lo = Math.floor(fv), hi = Math.ceil(fv);
      var up = { lb: nd.lb.slice(), ub: nd.ub.slice(), parent: id, depth: nd.depth + 1, bound: -dir * res.obj, label: 'x' + (frac + 1) + ' ≥ ' + hi };
      up.lb[frac] = hi;
      var dn = { lb: nd.lb.slice(), ub: nd.ub.slice(), parent: id, depth: nd.depth + 1, bound: -dir * res.obj, label: 'x' + (frac + 1) + ' ≤ ' + lo };
      dn.ub[frac] = lo;
      stack.push(up); stack.push(dn); // explore "≤" branch first
    }
    if (best) tree[best.node].status = 'incumbent';
    return { status: (stack.length && tree.length >= limit) ? 'limit' : (best ? 'optimal' : 'infeasible'), proven: !(stack.length && tree.length >= limit),
      x: best ? best.x : null, obj: best ? best.obj : null, tree: tree };
  }

  function solve(p, opts) {
    var hasInt = p.int && p.int.some(Boolean);
    return hasInt ? solveMILP(p, opts) : solveLP(p);
  }
  return { solveLP: solveLP, solveMILP: solveMILP, solve: solve };
})();
if (typeof module !== 'undefined') module.exports = ORSolver;
