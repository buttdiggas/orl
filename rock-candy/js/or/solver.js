var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
/* ROCK CANDY — LP / MILP solver. Fork of CONSTRAINED game/js/solver.js (06_tech §1.4).
   Dense two-phase simplex (Bland's rule) + branch-and-bound that records its tree.
   LP pivoting is unchanged from the original solver, so LP results (x, obj, duals) are identical.
   Problem format:
   { sense:'max'|'min', c:[n], A:[[n]...m], ops:['<='|'>='|'='], b:[m],
     lb:[n] (default 0, -Infinity = free), ub:[n] (default Infinity), int:[n] bool }
   Fork changes:
   - solveMILP returns status 'limit' (not 'optimal') when the node/time limit stopped the search,
     with x, obj (incumbent, may be null), bound (best bound) and gap = |bound - obj| / max(1, |obj|).
   - proven: true only when the search finished.
   - opts: { nodeLimit (2000), timeLimitMs (optional, UI only: NOT deterministic, never use in sim/ or models/ hindsight),
             strategy:'depth'|'best', branch:'first'|'mostFractional', onNode(node), heuristic:bool (seed incumbent via RC.or.heur) }
   - 'best' strategy really explores the best-bound node first (the original version popped the worst).
   - inBasis[] boolean array instead of basis.indexOf in pricing (same pivots, faster).
   - root LP unbounded → status 'unbounded'; LP iteration cap → node status 'limit'. */
RC.or = RC.or || {};
RC.or.solver = (function () {
  var EPS = 1e-9;

  function now() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }

  function simplexStd(c, A, ops, b, deadline) {
    // maximize c x, s.t. A x (ops) b, x >= 0. Returns {status,x,obj,duals}
    var m = A.length, n = c.length, i, j;
    var rows = [], sign = [];
    for (i = 0; i < m; i++) {
      var r = A[i].slice(), rhs = b[i], op = ops[i], s = 1;
      if (rhs < 0) { r = r.map(function (v) { return -v; }); rhs = -rhs; s = -1;
        op = op === '<=' ? '>=' : op === '>=' ? '<=' : '='; }
      rows.push({ a: r, rhs: rhs, op: op }); sign.push(s);
    }
    var nSlack = 0, slackCol = [], artCol = [], idCol = [];
    rows.forEach(function (r, i) { slackCol[i] = r.op === '=' ? -1 : n + nSlack++; });
    var nArt = 0, base = n + nSlack;
    rows.forEach(function (r, i) { artCol[i] = r.op === '<=' ? -1 : base + nArt++; });
    var N = base + nArt, T = [], basis = [], inBasis = new Array(N).fill(false);
    for (i = 0; i < m; i++) {
      var row = new Array(N + 1).fill(0);
      for (j = 0; j < n; j++) row[j] = rows[i].a[j];
      if (slackCol[i] >= 0) row[slackCol[i]] = rows[i].op === '<=' ? 1 : -1;
      if (artCol[i] >= 0) row[artCol[i]] = 1;
      row[N] = rows[i].rhs;
      T.push(row);
      basis[i] = rows[i].op === '<=' ? slackCol[i] : artCol[i];
      inBasis[basis[i]] = true;
      idCol[i] = basis[i];
    }
    function pivot(pr, pc) {
      var p = T[pr][pc], k, Tp = T[pr];
      for (k = 0; k <= N; k++) Tp[k] /= p;
      for (var r = 0; r < m; r++) if (r !== pr && Math.abs(T[r][pc]) > EPS) {
        var f = T[r][pc], Tr = T[r]; for (k = 0; k <= N; k++) Tr[k] -= f * Tp[k];
      }
      inBasis[basis[pr]] = false; basis[pr] = pc; inBasis[pc] = true;
    }
    function run(cost, allowed) {
      var maxIt = Math.max(5000, 50 * (m + N));
      for (var it = 0; it < maxIt; it++) {
        if (deadline && it % 200 === 199 && now() > deadline) return 'time';
        var enter = -1;
        for (var jj = 0; jj < N; jj++) {
          if (inBasis[jj] || !allowed(jj)) continue;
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
      return 'limit';
    }
    var isArt = function (j) { return j >= base; };
    if (nArt > 0) {
      var c1 = new Array(N).fill(0); for (j = base; j < N; j++) c1[j] = -1;
      var s1 = run(c1, function () { return true; });
      if (s1 === 'limit' || s1 === 'time') return { status: s1 };
      var infeas = 0; for (i = 0; i < m; i++) if (isArt(basis[i])) infeas += T[i][N];
      if (infeas > 1e-7) return { status: 'infeasible' };
      for (i = 0; i < m; i++) if (isArt(basis[i])) {
        for (j = 0; j < base; j++) if (Math.abs(T[i][j]) > EPS) { pivot(i, j); break; }
      }
    }
    var c2 = new Array(N).fill(0); for (j = 0; j < n; j++) c2[j] = c[j];
    var st = run(c2, function (j) { return !isArt(j); });
    if (st !== 'optimal') return { status: st };
    var x = new Array(n).fill(0);
    for (i = 0; i < m; i++) if (basis[i] < n) x[basis[i]] = T[i][N];
    var obj = 0; for (j = 0; j < n; j++) obj += c[j] * x[j];
    var duals = [];
    for (i = 0; i < m; i++) {
      var col = idCol[i], y = 0;
      for (var r = 0; r < m; r++) y += c2[basis[r]] * T[r][col];
      duals[i] = y * sign[i];
    }
    return { status: 'optimal', x: x, obj: obj, duals: duals };
  }

  // opts (internal): {deadline}
  function solveLP(p, opts) {
    var n = p.c.length, m = p.A.length, cols = [], j, i;
    var lb = p.lb || [], ub = p.ub || [];
    for (j = 0; j < n; j++) {
      var l = (lb[j] === undefined || lb[j] === null) ? 0 : lb[j];
      cols.push(l === -Infinity ? { free: true, shift: 0 } : { free: false, shift: l });
    }
    var map = [];
    var nn = 0; cols.forEach(function (cc, j) { map[j] = cc.free ? [nn++, nn++] : [nn++]; });
    var dir = p.sense === 'min' ? -1 : 1, c = new Array(nn).fill(0), A = [], ops = [], b = [];
    for (j = 0; j < n; j++) { c[map[j][0]] = dir * p.c[j]; if (cols[j].free) c[map[j][1]] = -dir * p.c[j]; }
    for (i = 0; i < m; i++) {
      var row = new Array(nn).fill(0), rhs = p.b[i];
      for (j = 0; j < n; j++) { var a = p.A[i][j] || 0; if (!a) continue;
        row[map[j][0]] += a; if (cols[j].free) row[map[j][1]] -= a; rhs -= a * cols[j].shift; }
      A.push(row); ops.push(p.ops[i]); b.push(rhs);
    }
    for (j = 0; j < n; j++) {
      var u = (ub[j] === undefined || ub[j] === null) ? Infinity : ub[j];
      if (u < Infinity) { var r2 = new Array(nn).fill(0); r2[map[j][0]] = 1; if (cols[j].free) r2[map[j][1]] = -1;
        A.push(r2); ops.push('<='); b.push(u - cols[j].shift); }
    }
    var res = simplexStd(c, A, ops, b, opts && opts.deadline);
    if (res.status !== 'optimal') return { status: res.status };
    var x = [];
    for (j = 0; j < n; j++) x[j] = cols[j].shift + res.x[map[j][0]] - (cols[j].free ? res.x[map[j][1]] : 0);
    var obj = 0; for (j = 0; j < n; j++) obj += p.c[j] * x[j];
    var duals = res.duals.slice(0, m).map(function (y) { return dir * y; });
    return { status: 'optimal', x: x.map(clean), obj: clean(obj), duals: duals.map(clean), proven: true };
  }

  function clean(v) { var r = Math.round(v); return Math.abs(v - r) < 1e-7 ? r : Math.round(v * 1e6) / 1e6; }

  function pickBranch(p, x, rule) {
    var frac = -1, bestF = -1;
    for (var j = 0; j < p.c.length; j++) {
      if (!(p.int && p.int[j])) continue;
      var f = Math.abs(x[j] - Math.round(x[j]));
      if (f <= 1e-6) continue;
      if (rule !== 'mostFractional') return j;
      if (f > bestF + 1e-12) { bestF = f; frac = j; }
    }
    return frac;
  }

  // Branch & bound with recorded tree.
  function solveMILP(p, opts) {
    opts = opts || {};
    var limit = opts.nodeLimit || 2000, tree = [], best = null, dir = p.sense === 'min' ? -1 : 1;
    var deadline = opts.timeLimitMs ? now() + opts.timeLimitMs : 0, timedOut = false, lpLimit = false;
    var n = p.c.length;
    var rootLb = [], rootUb = [];
    for (var k = 0; k < n; k++) {
      rootLb[k] = (p.lb && p.lb[k] !== undefined && p.lb[k] !== null) ? p.lb[k] : 0;
      rootUb[k] = (p.ub && p.ub[k] !== undefined && p.ub[k] !== null) ? p.ub[k] : Infinity;
    }
    if (opts.heuristic && RC.or.heur && RC.or.heur.roundRepair) {
      var root0 = solveLP(p);
      if (root0.status === 'optimal') {
        var h = RC.or.heur.roundRepair(p, root0.x);
        if (h && h.ok) best = { x: h.x, obj: h.obj, node: -1 };
      }
    }
    // node.bound = parent's LP objective (in problem units): an optimistic bound for the subtree
    var stack = [{ lb: rootLb, ub: rootUb, parent: null, label: 'root', depth: 0, bound: null }];
    var rootStatus = null;
    while (stack.length && tree.length < limit) {
      if (deadline && now() > deadline) { timedOut = true; break; }
      var idx = stack.length - 1;
      if (opts.strategy === 'best') {
        for (var s = stack.length - 2; s >= 0; s--) {
          if (stack[s].bound !== null && (stack[idx].bound === null || dir * stack[s].bound > dir * stack[idx].bound + 1e-9)) idx = s;
        }
      }
      var nd = stack.splice(idx, 1)[0], id = tree.length;
      var res = solveLP({ sense: p.sense, c: p.c, A: p.A, ops: p.ops, b: p.b, lb: nd.lb, ub: nd.ub }, { deadline: deadline });
      if (res.status === 'time') { stack.push(nd); timedOut = true; break; }
      var node = { id: id, parent: nd.parent, label: nd.label, depth: nd.depth, status: '', obj: null, x: null };
      tree.push(node);
      if (id === 0) rootStatus = res.status;
      if (res.status !== 'optimal') {
        node.status = res.status;
        if (res.status === 'limit') lpLimit = true;
        if (opts.onNode) opts.onNode(node);
        continue;
      }
      node.obj = res.obj; node.x = res.x;
      if (best && dir * res.obj <= dir * best.obj + 1e-9) { node.status = 'pruned'; if (opts.onNode) opts.onNode(node); continue; }
      var frac = pickBranch(p, res.x, opts.branch);
      if (frac < 0) { node.status = 'integer'; best = { x: res.x, obj: res.obj, node: id }; if (opts.onNode) opts.onNode(node); continue; }
      node.status = 'branched'; node.branchVar = frac;
      var fv = res.x[frac], lo = Math.floor(fv), hi = Math.ceil(fv);
      var up = { lb: nd.lb.slice(), ub: nd.ub.slice(), parent: id, depth: nd.depth + 1, bound: res.obj, label: 'x' + (frac + 1) + ' ≥ ' + hi };
      up.lb[frac] = hi;
      var dn = { lb: nd.lb.slice(), ub: nd.ub.slice(), parent: id, depth: nd.depth + 1, bound: res.obj, label: 'x' + (frac + 1) + ' ≤ ' + lo };
      dn.ub[frac] = lo;
      stack.push(up); stack.push(dn); // explore "≤" branch first
      if (opts.onNode) opts.onNode(node);
    }
    if (best && best.node >= 0) tree[best.node].status = 'incumbent';
    var stopped = stack.length > 0;
    var out = { tree: tree, nodes: tree.length, x: best ? best.x : null, obj: best ? best.obj : null };
    if (!stopped && !lpLimit) {
      out.proven = true;
      if (best) { out.status = 'optimal'; out.bound = best.obj; out.gap = 0; }
      else out.status = rootStatus === 'unbounded' ? 'unbounded' : 'infeasible';
      return out;
    }
    // stopped early (node limit, time limit or an LP iteration cap): honest best-found
    var bound = best ? best.obj : null;
    stack.forEach(function (o) {
      var b = o.bound === null ? (dir > 0 ? Infinity : -Infinity) : o.bound;
      if (bound === null || dir * b > dir * bound) bound = b;
    });
    out.status = 'limit'; out.proven = false; out.bound = bound === null ? null : clean(bound);
    out.reason = timedOut ? 'time' : (stopped ? 'nodes' : 'lp');
    out.gap = (best && isFinite(bound)) ? Math.abs(bound - best.obj) / Math.max(1, Math.abs(best.obj)) : null;
    return out;
  }

  // public LP entry: opts {timeLimitMs} optional; a time-out reports status 'limit'
  function publicLP(p, o) {
    var r = solveLP(p, o && o.timeLimitMs ? { deadline: now() + o.timeLimitMs } : null);
    if (r.status === 'time') r.status = 'limit';
    r.proven = r.status !== 'limit';
    return r;
  }
  function solve(p, opts) {
    var hasInt = p.int && p.int.some(Boolean);
    return hasInt ? solveMILP(p, opts) : publicLP(p, opts);
  }
  return { solveLP: publicLP, solveMILP: solveMILP, solve: solve };
})();
// The forked GAMS interpreter calls the global ORSolver (CONSTRAINED name); keep the alias.
var ORSolver = RC.or.solver;
if (typeof globalThis !== 'undefined' && !globalThis.ORSolver) globalThis.ORSolver = RC.or.solver;
if (typeof module !== 'undefined') module.exports = RC.or.solver;
