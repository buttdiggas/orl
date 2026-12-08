var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
if (typeof require !== 'undefined' && (!RC.or || !RC.or.solver)) require('./solver.js');
/* ROCK CANDY — fast MILP incumbents (06_tech §1.4).
   RC.or.heur.roundRepair(problem, xLP, opts) → { ok, x, obj, moves, rule }
     1. round the integer variables of the LP point (nearest, then ceil, then floor);
     2. greedy repair: repeatedly apply the single ±1 integer move that most reduces the total
        constraint violation (continuous variables held at their LP values), up to opts.maxMoves (200);
     3. if the problem has continuous variables, re-solve the LP with the integers fixed
        (gives the best continuous part, or rejects the candidate if infeasible).
   Returns the best feasible candidate (by objective), or { ok:false, x:null, obj:null }.
   Deterministic: fixed iteration order, no randomness, no time. */
RC.or = RC.or || {};
RC.or.heur = (function () {
  var TOL = 1e-6;

  function bnd(arr, j, d) { return (arr && arr[j] !== undefined && arr[j] !== null) ? arr[j] : d; }

  function violation(p, x) {
    var v = 0, i, j;
    for (i = 0; i < p.A.length; i++) {
      var s = 0, row = p.A[i];
      for (j = 0; j < x.length; j++) if (row[j]) s += row[j] * x[j];
      var op = p.ops[i], b = p.b[i];
      if (op === '<=' && s > b + TOL) v += s - b;
      else if (op === '>=' && s < b - TOL) v += b - s;
      else if (op === '=' && Math.abs(s - b) > TOL) v += Math.abs(s - b);
    }
    for (j = 0; j < x.length; j++) {
      var l = bnd(p.lb, j, 0), u = bnd(p.ub, j, Infinity);
      if (x[j] < l - TOL) v += l - x[j];
      if (x[j] > u + TOL) v += x[j] - u;
    }
    return v;
  }

  function objective(p, x) { var o = 0; for (var j = 0; j < x.length; j++) o += p.c[j] * x[j]; return o; }

  function repair(p, x, maxMoves) {
    var n = x.length, moves = 0, v = violation(p, x);
    while (v > TOL && moves < maxMoves) {
      var bestJ = -1, bestD = 0, bestV = v;
      for (var j = 0; j < n; j++) {
        if (!(p.int && p.int[j])) continue;
        for (var d = -1; d <= 1; d += 2) {
          var nv = x[j] + d;
          if (nv < bnd(p.lb, j, 0) - TOL || nv > bnd(p.ub, j, Infinity) + TOL) continue;
          x[j] = nv; var vv = violation(p, x); x[j] -= d;
          if (vv < bestV - TOL) { bestV = vv; bestJ = j; bestD = d; }
        }
      }
      if (bestJ < 0) break; // local minimum of the violation
      x[bestJ] += bestD; v = bestV; moves++;
    }
    return { ok: v <= TOL, moves: moves };
  }

  function roundRepair(p, xLP, opts) {
    opts = opts || {};
    var maxMoves = opts.maxMoves || 200, n = p.c.length, dir = p.sense === 'min' ? -1 : 1;
    var hasCont = false, j;
    for (j = 0; j < n; j++) if (!(p.int && p.int[j])) hasCont = true;
    var rules = [['nearest', Math.round], ['ceil', function (v) { return Math.ceil(v - TOL); }], ['floor', function (v) { return Math.floor(v + TOL); }]];
    var best = null;
    rules.forEach(function (rule) {
      var x = xLP.slice();
      for (j = 0; j < n; j++) if (p.int && p.int[j]) x[j] = rule[1](x[j]);
      var rep = repair(p, x, maxMoves);
      if (hasCont) {
        // fix integers, re-optimise the continuous part
        var lb = [], ub = [];
        for (j = 0; j < n; j++) {
          if (p.int && p.int[j]) { lb[j] = x[j]; ub[j] = x[j]; }
          else { lb[j] = bnd(p.lb, j, 0); ub[j] = bnd(p.ub, j, Infinity); }
        }
        var r = RC.or.solver.solveLP({ sense: p.sense, c: p.c, A: p.A, ops: p.ops, b: p.b, lb: lb, ub: ub });
        if (r.status !== 'optimal') return;
        x = r.x;
      } else if (!rep.ok) return;
      var o = objective(p, x);
      if (!best || dir * o > dir * best.obj + 1e-9) best = { ok: true, x: x, obj: Math.round(o * 1e6) / 1e6, moves: rep.moves, rule: rule[0] };
    });
    return best || { ok: false, x: null, obj: null, moves: 0, rule: null };
  }

  return { roundRepair: roundRepair, violation: violation };
})();
if (typeof module !== 'undefined') module.exports = RC.or.heur;
