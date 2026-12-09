/* ROCK CANDY — ui/desks/ship.js: the Ship desk. Transport tableau over the county map (supply rows × territory
 * columns, editable kg), the by-hand NWC → MODI workbench (ported from CONSTRAINED game/js/modes/transport.js)
 * until vm.unlocks.solveShip, and price setting per territory/product with a demand-curve preview.
 *
 * mount(root, vm, cmd) → {update(vm), unmount()}
 * Bench(spec) → workbench object (exported for tests): spec = {rows:[{id,name}], cols:[{id,name}], sup:[kg], dem:[kg], c:[[¢/kg]],
 *                 shortCost?:[¢/kg per column for a dummy row], practice?:bool}  — B.nontrivial = more than one row after balancing
 *
 * VM (ShipVM). Quantities dag, money cents.
 * {
 *   week: 3,
 *   products: [{id:'HC', name:'Hard candy'}, {id:'BR', name:'Blue rock candy'}],
 *   supply:   [{node:'N5', name:'Desert Wash', kind:'kitchen'|'hub', stock:{HC:dag, BR:dag}}],     // tableau rows
 *   territories: [{node:'N1', name:'Dulce Springs',
 *                  demand:{HC:dag, BR:dag},                      // forecast market demand at the planned price (column totals)
 *                  price:{HC:cents, BR:cents}, refPrice:{HC:cents, BR:cents},  // planned price per kg; reference price
 *                  curve:{HC:{q0:dag, p0:cents, eps:1.6}} | null,           // demand preview Q = q0·(P/p0)^−eps
 *                  curvePts:{HC:[{price:cents, q:dag}]} | null}],          // OR explicit curve points (wins over curve)
 *   cost:     {'N5|N1': 470, ...},                                 // integer cents per kg shipped on that relation (= what the books charge)
 *   tableaux: {HC:{rows,cols,sup,dem,c,shortCost}} | null,          // the Professor's transport instance per product (workbench numbers)
 *   hub:      {node:'N11', name} | null,                              // for the practice tableau
 *   ship:     [{from:'N5', to:'N1', p:'HC', q:dag}],               // current plan
 *   unlocks:  {solveShip:false},
 *   solve:    null | {p:'HC', status:'optimal', obj:cents, ship:[...]},       // last solver result (unlocked only)
 *   map:      MapVM | null,                                         // base map; flows are drawn from `ship` for the active product
 *   done:     false,
 *   msg:      null | {kind, text}
 * }
 * Intents: cmd('ship-set',{from,to,p,q}) ; cmd('price-set',{node,p,price}) ; cmd('select-node',id) ;
 *          cmd('workbench-done',{p, ship:[{from,to,p,q}], cost}) — the hand MODI reached optimality (controller may unlock solveShip) ;
 *          cmd('mistake',{desk:'ship', step}) ; cmd('solve-ship',{p}) ; cmd('apply-ship',{p}) ; cmd('ship-done')
 * Local UI state (not in the VM): active product tab, view ('plan' | 'bench'), the workbench progress.
 */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../../rc.js') : {});
RC.ui = RC.ui || {};
RC.ui.ship = (function () {

  /* ---------- the hand workbench (NWC → MODI), state machine without DOM ---------- */
  function Bench(spec) {
    var esc = RC.ui.util.esc;
    var B = { phase: 'balance', fb: { text: '', kind: '' }, mistakes: 0, iter: 0, costs: [] };
    var sup = spec.sup.slice(), dem = spec.dem.slice(), c = spec.c.map(function (r) { return r.slice(); });
    var rows = spec.rows.map(function (r) { return r.name; }), cols = spec.cols.map(function (r) { return r.name; });
    var rowIds = spec.rows.map(function (r) { return r.id; }), colIds = spec.cols.map(function (r) { return r.id; });
    var m = sup.length, n = dem.length, X = null, basic = null, ptr = [0, 0], remS, remD, u = [], v = [], ent = null, path = [], sel = {};
    var tS = sup.reduce(function (a, b) { return a + b; }, 0), tD = dem.reduce(function (a, b) { return a + b; }, 0);
    var dummy = tS > tD ? 'col' : tS < tD ? 'row' : null, shortCost = spec.shortCost || dem.map(function () { return 0; });
    var anyShortCost = shortCost.some(function (x) { return x > 0; });
    B.practice = !!spec.practice;
    B.nontrivial = m + (dummy === 'row' ? 1 : 0) > 1;   // one row and no shortfall: NWC is optimal at once, nothing to learn
    function short(s) { return esc(s); }
    function fb(t, k) { B.fb = { text: t, kind: k || '' }; }
    function bad(t) { B.mistakes++; fb(t, 'bad'); if (B.onMistake) B.onMistake(B.phase); }
    function init() {
      m = sup.length; n = dem.length;
      X = c.map(function (r) { return r.map(function () { return 0; }); });
      basic = c.map(function (r) { return r.map(function () { return false; }); });
      remS = sup.slice(); remD = dem.slice(); ptr = [0, 0]; B.phase = 'nwc';
    }
    if (!dummy) { init(); fb('Supply ' + tS + ' kg = demand ' + tD + ' kg: already balanced. Start the North-West-Corner rule.', 'good'); }

    function cost() { var s = 0; for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) if (basic[i][j]) s += c[i][j] * X[i][j]; return s; }
    function f(i, j) { return u[i] + v[j] - c[i][j]; }
    function potentials() {
      var U = new Array(m).fill(null), Vv = new Array(n).fill(null); Vv[0] = 0;
      for (var k = 0; k < m + n; k++) for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) if (basic[i][j]) {
        if (U[i] === null && Vv[j] !== null) U[i] = c[i][j] - Vv[j];
        if (Vv[j] === null && U[i] !== null) Vv[j] = c[i][j] - U[i];
      }
      return { u: U, v: Vv };
    }
    function cycle(ei, ej) {
      var prev = {}, start = 'r' + ei, goal = 'c' + ej, q = [start]; prev[start] = null;
      while (q.length) {
        var x = q.shift(); if (x === goal) break;
        var isR = x[0] === 'r', k = +x.slice(1);
        for (var t = 0; t < (isR ? n : m); t++) {
          var i = isR ? k : t, j = isR ? t : k, y = isR ? 'c' + j : 'r' + i;
          if (basic[i][j] && !(i === ei && j === ej) && !(y in prev)) { prev[y] = [x, i, j]; q.push(y); }
        }
      }
      var cells = [], cur = goal; while (prev[cur]) { cells.push([prev[cur][1], prev[cur][2]]); cur = prev[cur][0]; }
      return cells.reverse();
    }
    function maxF() { var best = { f: -Infinity }; for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) if (!basic[i][j] && f(i, j) > best.f) best = { f: f(i, j), i: i, j: j }; return best; }

    B.tableHtml = function () {
      var ph = B.phase, showUV = u.length && ph !== 'nwc' && ph !== 'cost0' && ph !== 'balance' && ph !== 'degen';
      var h = '<table class="tb rc-bench-tb"><caption class="sr-only">Transport tableau, cost in cents per kg in each cell corner</caption><thead><tr><th scope="col">' + (ph === 'pot' ? 'u<sub>i</sub> ↓ · v<sub>j</sub> →' : '') + '</th>' + cols.map(function (cn, j) {
        var vIn = ph === 'pot' ? '<br><input class="num sm" data-bv="' + j + '" data-fk="bv' + j + '" aria-label="v' + (j + 1) + '" inputmode="numeric" value="' + (j === 0 ? '0' : '') + '"' + (j === 0 ? ' readonly' : '') + '>' : (showUV ? '<br>v=' + v[j] : '');
        return '<th scope="col">' + esc(cn) + '<br><span class="rc-d">d=' + dem[j] + '</span>' + vIn + '</th>';
      }).join('') + '<th scope="col">supply</th></tr></thead><tbody>';
      for (var i = 0; i < m; i++) {
        h += '<tr><th scope="row">' + esc(rows[i]) + (ph === 'pot' ? '<br><input class="num sm" data-bu="' + i + '" data-fk="bu' + i + '" aria-label="u' + (i + 1) + '" inputmode="numeric">' : (showUV ? '<br>u=' + u[i] : '')) + '</th>';
        for (var j = 0; j < n; j++) {
          var b = basic && basic[i][j], sign = '';
          if (ph === 'delta' || ph === 'cyc') {
            if (ent && ent[0] === i && ent[1] === j) sign = 'cyc-plus';
            else if (ph === 'delta') { var k = -1; path.forEach(function (p, kk) { if (p[0] === i && p[1] === j) k = kk; }); if (k >= 0) sign = k % 2 === 0 ? 'cyc-minus' : 'cyc-plus'; }
            else if (sel[i + ',' + j]) sign = 'cyc-minus';
          }
          var corner = ph === 'nwc' && ptr[0] === i && ptr[1] === j ? ' is-corner' : '';
          var fv = (ph === 'eval' || ph === 'cyc' || ph === 'delta') && !b && u.length ? f(i, j) : null;
          var lab = rows[i] + ' to ' + cols[j] + ', cost ' + c[i][j] + (b ? ', basic, ' + X[i][j] + ' kg' : '') + (fv !== null ? ', f = ' + fv : '');
          h += '<td class="cell ' + (b ? 'basic ' : '') + sign + corner + '" tabindex="0" role="button" aria-label="' + esc(lab) + '" data-bi="' + i + '" data-bj="' + j + '" data-fk="bc' + i + '_' + j + '"><span class="c">' + c[i][j] + '</span>' +
            (b ? X[i][j] : (ent && ent[0] === i && ent[1] === j ? '+Δ' : '')) +
            (fv !== null ? '<span class="f ' + (fv > 0 ? 'pos' : '') + '">f=' + fv + '</span>' : '') + '</td>';
        }
        h += '<td>' + sup[i] + '</td></tr>';
      }
      return h + '</tbody></table>';
    };

    B.taskHtml = function () {
      var ph = B.phase;
      if (ph === 'balance') {
        return '<h3>Step 1 · Balance the tableau</h3><p>Total supply Σa = <b>' + tS + '</b> kg, total forecast demand Σd = <b>' + tD + '</b> kg. A transport tableau needs Σa = Σd. ' +
          (dummy === 'col' ? 'Add a dummy column <b>“carry over”</b> (stock you keep) with cost 0.' : 'Add a dummy row <b>“shortfall”</b> (demand you cannot serve). Unserved demand is not free: a kg short in a town loses its price there. Only the difference between towns matters (the total shortfall is fixed), so its cost in each column is <b>your price there minus your lowest town price</b>, in ¢/kg' + (anyShortCost ? ' (filled in for you).' : ': 0 everywhere this week, because your prices are equal.')) +
          ' <b>How many kg does it hold?</b></p><div class="row"><input class="num" data-fk="bdd" data-bin="dd" inputmode="numeric" aria-label="dummy quantity in kg"><button type="button" class="btn small" data-bact="balance">Add dummy</button></div>';
      }
      if (ph === 'nwc') return '<h3>Step 2 · North-West-Corner rule</h3><p>Click the cell that receives the next allocation. The bench fills in min(remaining supply, remaining demand). Costs are ignored at this step.</p><p class="mono">Remaining supply: ' + remS.join(' / ') + ' · remaining demand: ' + remD.join(' / ') + '</p>';
      if (ph === 'degen') {
        return '<h3>Both exhausted!</h3><p>Row <b>' + esc(rows[ptr[0]]) + '</b> and column <b>' + esc(cols[ptr[1]]) + '</b> ran out at the same time. What does the textbook rule say?</p><div class="opts">' +
          '<button type="button" class="opt" data-bact="degen" data-d="right">Move right and place a 0 in that cell, then continue down</button>' +
          '<button type="button" class="opt" data-bact="degen" data-d="down">Move down and place a 0 in that cell, then continue right</button>' +
          '<button type="button" class="opt" data-bact="degen" data-d="diag">Jump diagonally to the next cell, with no extra entry</button></div>';
      }
      if (ph === 'cost0' || ph === 'costN') {
        return '<h3>' + (ph === 'cost0' ? 'Start solution complete' : 'Basis changed') + '</h3><p>Compute the total cost Σ c<sub>ij</sub>·x<sub>ij</sub> of the highlighted plan, in cents.</p><div class="row"><input class="num" data-fk="bcs" data-bin="cs" inputmode="numeric" aria-label="total cost in cents"><button type="button" class="btn small" data-bact="cost">Check</button></div>';
      }
      if (ph === 'pot') return '<h3>Step 3 · Potentials (iteration ' + (B.iter + 1) + ')</h3><p>For every <b>basic</b> cell, c<sub>ij</sub> = u<sub>i</sub> + v<sub>j</sub>. Start with v₁ = 0 and type u and v into the table headers.</p><button type="button" class="btn small" data-bact="pot">Check potentials</button>';
      if (ph === 'eval') return '<h3>Step 4 · Read the evaluation numbers</h3><p>f = u + v − c. f &gt; 0 means each kg moved into that cell <b>saves</b> f cents. Click the cell that should <b>enter</b> the basis, or declare the plan optimal.</p><button type="button" class="btn small" data-bact="opt">All f ≤ 0: optimal!</button>';
      if (ph === 'cyc') return '<h3>Step 5 · Zig-zag path</h3><p>The entering cell is marked <b>+Δ</b>. Click the <b>basic</b> cells that form the closed path (alternating row and column moves, turning only at basic cells), then confirm.</p><button type="button" class="btn small" data-bact="cyc">Confirm path</button>';
      if (ph === 'delta') return '<h3>Step 6 · How much can we shift?</h3><p>Δ = the smallest quantity among the <b>−Δ</b> cells (red outline). That cell leaves the basis.</p><div class="row"><input class="num" data-fk="bdl" data-bin="dl" inputmode="numeric" aria-label="delta in kg"><button type="button" class="btn small" data-bact="delta">Shift Δ</button></div>';
      return '<h3>Optimal plan: ' + cost() + ' ¢</h3><p>Cost path: ' + B.costs.join(' → ') + ' ¢. Every f ≤ 0, so no relation can lower the cost.' + (dummy === 'col' ? ' The dummy column is stock you keep for next week.' : dummy === 'row' ? ' The dummy row is demand nobody serves.' : '') + (dummy === 'row' ? ' The cost includes the price differences on the dummy row; freight alone is Σ over the real cells.' : '') + '</p>' +
        (B.practice ? '<button type="button" class="btn small" data-bact="use">Done: unlock the Professor ▸</button>' : '<button type="button" class="btn small" data-bact="use">Use this plan ▸</button>');
    };

    B.cell = function (i, j) {
      if (B.phase === 'nwc') {
        if (i !== ptr[0] || j !== ptr[1]) return bad('The NWC rule always takes the top-left cell of what is left: row ' + short(rows[ptr[0]]) + ', column ' + short(cols[ptr[1]]) + '. Costs are ignored.');
        var q = Math.min(remS[i], remD[j]); X[i][j] = q; basic[i][j] = true; remS[i] -= q; remD[j] -= q;
        fb('Allocated ' + q + ' kg to ' + short(rows[i]) + '→' + short(cols[j]) + '.', 'good');
        if (i === m - 1 && j === n - 1) B.phase = 'cost0';
        else if (remS[i] === 0 && remD[j] === 0) B.phase = 'degen';
        else if (remS[i] === 0) ptr = [i + 1, j]; else ptr = [i, j + 1];
      } else if (B.phase === 'eval') {
        if (basic[i][j]) return fb('Basic cells have f = 0 by construction. Pick an empty cell.', 'bad');
        var mx = maxF();
        if (mx.f <= 0) return bad('No empty cell has f > 0, so nothing can improve the plan.');
        if (f(i, j) !== mx.f) return bad('f = ' + f(i, j) + ' here. The textbook rule takes the <b>maximum</b> f (+' + mx.f + ').');
        ent = [i, j]; sel = {}; B.phase = 'cyc'; fb('Entering relation ' + short(rows[i]) + '→' + short(cols[j]) + ' with f = +' + mx.f + '.', 'good');
      } else if (B.phase === 'cyc') {
        if (!basic[i][j]) return fb('A zig-zag path turns only at basic (highlighted) cells.', 'bad');
        var key = i + ',' + j; if (sel[key]) delete sel[key]; else sel[key] = true; fb('', '');
      }
    };

    B.act = function (a, inp, d) {
      var val = inp !== undefined && inp !== null && inp !== '' ? parseFloat(inp) : NaN;
      if (a === 'balance') {
        var need = Math.abs(tS - tD);
        if (val !== need) return bad('The dummy absorbs what is left over: |Σa − Σd|.');
        if (dummy === 'col') { dem.push(need); cols.push('carry over'); colIds.push(null); c.forEach(function (r) { r.push(0); }); }
        else { sup.push(need); rows.push('shortfall'); rowIds.push(null); c.push(dem.map(function (_, j) { return shortCost[j] || 0; })); }
        init(); fb('Balanced: ' + Math.max(tS, tD) + ' = ' + Math.max(tS, tD) + '. ' + (dummy === 'col' ? 'The ' + need + ' kg in “carry over” stay in stock.' : 'The ' + need + ' kg of “shortfall” is demand you will not serve.'), 'good');
      } else if (a === 'degen') {
        if (d === 'diag') return bad('Then the plan would have only m + n − 2 basic cells, and the potentials could not all be computed. Place a 0 in a neighbouring cell.');
        var i = ptr[0], j = ptr[1];
        if (d === 'right') { basic[i][j + 1] = true; X[i][j + 1] = 0; } else { basic[i + 1][j] = true; X[i + 1][j] = 0; }
        ptr = [i + 1, j + 1];
        fb('A degenerate basic cell holding 0. It looks empty but belongs to the basis, so there are m + n − 1 = ' + (m + n - 1) + ' basic cells.', 'good');
        B.phase = ptr[0] >= m || ptr[1] >= n ? 'cost0' : 'nwc';
      } else if (a === 'cost') {
        if (val !== cost()) return bad('Multiply each basic quantity (kg) by its cost (the small number, ¢/kg) and add them up, dummy cells included (carry-over cells cost 0).');
        B.costs.push(val); fb('Total cost ' + val + ' ¢' + (B.phase === 'cost0' ? '. A legal plan, but is it optimal? Ask MODI.' : '.'), 'good'); B.phase = 'pot'; u = []; v = [];
      } else if (a === 'pot') {
        var U2 = d.u, V2 = d.v, wrong = [];
        for (var i2 = 0; i2 < m; i2++) for (var j2 = 0; j2 < n; j2++) if (basic[i2][j2] && U2[i2] + V2[j2] !== c[i2][j2]) wrong.push(short(rows[i2]) + '→' + short(cols[j2]) + ' (c=' + c[i2][j2] + ')');
        if (wrong.length) return bad('These basic cells are not satisfied: ' + wrong.join(', ') + '. Work outwards from v₁ = 0: a basic cell in column 1 gives u, then that row\'s basic cells give more v.');
        u = U2; v = V2; B.phase = 'eval'; fb('Potentials consistent. The evaluation numbers f = u + v − c now appear in every empty cell.', 'good');
      } else if (a === 'opt') {
        var mx = maxF();
        if (mx.f > 0) return bad('Not yet: cell ' + short(rows[mx.i]) + '→' + short(cols[mx.j]) + ' has f = +' + mx.f + '. Shifting goods there saves money.');
        B.phase = 'done'; if (B.costs[B.costs.length - 1] !== cost()) B.costs.push(cost());
        fb('Every f ≤ 0, so no relation can lower the cost. <b>Optimal at ' + cost() + ' ¢.</b>', 'good');
      } else if (a === 'cyc') {
        var want = cycle(ent[0], ent[1]), got = Object.keys(sel);
        var same = got.length === want.length && want.every(function (p) { return sel[p[0] + ',' + p[1]]; });
        if (!same) return bad('That is not the closed path. It uses exactly ' + want.length + ' basic cells: each row and column on the path contains exactly two path cells. Try again.');
        path = want; B.phase = 'delta'; fb('Path found. Signs alternate: + at the entering cell, then − + − … around the loop (red = −Δ, green = +Δ).', 'good');
      } else if (a === 'delta') {
        var minus = path.filter(function (_, k) { return k % 2 === 0; }), dd = Math.min.apply(null, minus.map(function (p) { return X[p[0]][p[1]]; }));
        if (val !== dd) return bad('Look only at the red (−Δ) cells and take the minimum. Otherwise some quantity would turn negative.');
        X[ent[0]][ent[1]] = dd; basic[ent[0]][ent[1]] = true;
        path.forEach(function (p, k) { X[p[0]][p[1]] += k % 2 === 0 ? -dd : dd; });
        var leave = minus.filter(function (p) { return X[p[0]][p[1]] === 0; })[0]; basic[leave[0]][leave[1]] = false;
        ent = null; path = []; sel = {}; B.iter++; B.phase = 'costN'; u = []; v = [];
        fb('Shifted ' + dd + ' kg. ' + short(rows[leave[0]]) + '→' + short(cols[leave[1]]) + ' leaves the basis.', 'good');
      }
    };

    B.hint = function () {
      if (B.phase === 'pot') { var p = potentials(); return { fill: p, text: 'Potentials filled in. Check one: pick a basic cell and verify u + v = c.' }; }
      var msg = { balance: '|Σa − Σd| = |' + tS + ' − ' + tD + '|.', nwc: 'Current corner: row ' + (ptr[0] + 1) + ', column ' + (ptr[1] + 1) + '.', degen: 'The basis needs m + n − 1 cells.', cost0: 'Cost = Σ cost × quantity over the highlighted cells.', costN: 'Cost = Σ cost × quantity over the highlighted cells.',
        eval: 'Find the largest positive f.', cyc: 'Start at the +Δ cell, move along its row to a basic cell, then along that column, and so on until you are back.', delta: 'Minimum quantity among the red cells.', done: 'Done: use the plan.' }[B.phase];
      return { text: msg || '' };
    };

    /* Final plan as [{from,to,kg}] without dummy rows/columns. */
    B.plan = function () {
      var out = [];
      for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) if (basic[i][j] && X[i][j] > 0 && rowIds[i] && colIds[j]) out.push({ from: rowIds[i], to: colIds[j], kg: X[i][j] });
      return out;
    };
    B.cost = cost;
    B.size = function () { return [m, n]; };
    return B;
  }

  /* ---------- demand curve preview ---------- */
  function curveSvg(t, p, U) {
    var pts = (t.curvePts && t.curvePts[p]) || null, cv = t.curve && t.curve[p], price = (t.price || {})[p] || 0, ref = (t.refPrice || {})[p] || (cv && cv.p0) || price || 100;
    var Pmin = Math.round(ref * 0.4), Pmax = Math.round(ref * 2), N = 24;
    function Q(P) {
      if (pts && pts.length) {
        var s = pts.slice().sort(function (a, b) { return a.price - b.price; });
        if (P <= s[0].price) return s[0].q;
        for (var k = 1; k < s.length; k++) if (P <= s[k].price) { var a = s[k - 1], b = s[k], w = (P - a.price) / (b.price - a.price); return a.q + w * (b.q - a.q); }
        return s[s.length - 1].q;
      }
      if (cv) return cv.q0 * Math.pow(P / cv.p0, -cv.eps);
      return null;
    }
    if (Q(ref) === null) return '<p class="muted">No demand preview for this market.</p>';
    var qmax = Q(Pmin) * 1.05 || 1, W = 260, H = 150, L = 46, B = 30, T = 10, R = 10;
    function x(q) { return L + q / qmax * (W - L - R); }
    function y(P) { return T + (Pmax - P) / (Pmax - Pmin) * (H - T - B); }
    var d = '';
    for (var k = 0; k <= N; k++) { var P = Pmin + (Pmax - Pmin) * k / N; d += (k ? 'L' : 'M') + x(Q(P)).toFixed(1) + ' ' + y(P).toFixed(1); }
    var pc = Math.max(Pmin, Math.min(Pmax, price)), qc = Q(pc);
    var s = '<svg class="rc-curve" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Sales curve: at ' + U.price(price) + ' per kg the forecast is about ' + U.kgNum(qc) + ' kg per week">' +
      '<g stroke="#1a1612" stroke-opacity=".12">' + [0.25, 0.5, 0.75].map(function (f) { return '<path d="M' + L + ' ' + (T + f * (H - T - B)).toFixed(0) + 'H' + (W - R) + '"/>'; }).join('') + '</g>' +
      '<path d="M' + L + ' ' + T + 'V' + (H - B) + 'H' + (W - R) + '" fill="none" stroke="#1a1612" stroke-width="2"/>' +
      '<path d="M' + L + ' ' + y(ref).toFixed(1) + 'H' + (W - R) + '" stroke="#1f6f6b" stroke-width="1.5" stroke-dasharray="5 4"/>' +
      '<text x="' + (W - R) + '" y="' + (y(ref) - 4).toFixed(0) + '" text-anchor="end" font-size="10" fill="#1f6f6b">ref ' + U.price(ref) + '</text>' +
      '<path d="' + d + '" fill="none" stroke="#1a1612" stroke-width="2.5"/>' +
      '<path d="M' + L + ' ' + y(pc).toFixed(1) + 'H' + x(qc).toFixed(1) + 'V' + (H - B) + '" fill="none" stroke="#1a1612" stroke-width="1" stroke-dasharray="2 3"/>' +
      '<circle cx="' + x(qc).toFixed(1) + '" cy="' + y(pc).toFixed(1) + '" r="6" fill="#0072B2" stroke="#1a1612" stroke-width="2"/>' +
      '<text x="' + (L - 4) + '" y="' + (T + 8) + '" text-anchor="end" font-size="10" fill="#1a1612">' + U.price(Pmax).replace('.00', '') + '</text>' +
      '<text x="' + (L - 4) + '" y="' + (H - B) + '" text-anchor="end" font-size="10" fill="#1a1612">' + U.price(Pmin).replace('.00', '') + '</text>' +
      '<text x="' + (W - R) + '" y="' + (H - B + 14) + '" text-anchor="end" font-size="10" fill="#1a1612">' + U.kgNum(qmax) + ' kg</text>' +
      '<text x="' + L + '" y="' + (H - 4) + '" font-size="10" fill="#1a1612">' + (pts ? 'your kg/week →' : 'Q kg/week (market) →') + '</text>' +
      '<text x="10" y="' + (T + 50) + '" font-size="10" fill="#1a1612" transform="rotate(-90 10 ' + (T + 50) + ')">P $/kg ↑</text></svg>';
    return { svg: s, q: qc };
  }

  /* ---------- the desk ---------- */
  var mountSeq = 0;
  function mount(root, vm, cmd) {
    var U = RC.ui.util, esc = U.esc, cur = vm;
    var ui = { p: (vm.products && vm.products[0] && vm.products[0].id) || 'HC', view: 'plan' }, bench = null, benchSig = null, benchNote = '';
    var mapUid = 'shipmap' + (++mountSeq);

    function qOf(from, to, p) { var q = 0; (cur.ship || []).forEach(function (s) { if (s.from === from && s.to === to && s.p === p) q += s.q; }); return q; }
    function costOf(from, to) { var c = (cur.cost || {})[from + '|' + to]; return c === undefined ? null : c; }
    function benchSpec() {
      var p = ui.p, tb = cur.tableaux && cur.tableaux[p];
      if (ui.practice) return practiceSpec();
      if (tb) {   // the Professor's own instance: same rounding, same rows (kitchen, stocked hub), demand net of corner stock
        var keepR = [], keepC = [];
        tb.sup.forEach(function (q, i) { if (q > 0) keepR.push(i); }); tb.dem.forEach(function (q, j) { if (q > 0) keepC.push(j); });
        return { rows: keepR.map(function (i) { return tb.rows[i]; }), cols: keepC.map(function (j) { return tb.cols[j]; }),
          sup: keepR.map(function (i) { return tb.sup[i]; }), dem: keepC.map(function (j) { return tb.dem[j]; }),
          c: keepR.map(function (i) { return keepC.map(function (j) { return tb.c[i][j]; }); }), shortCost: keepC.map(function (j) { return (tb.shortCost || [])[j] || 0; }) };
      }
      var S = (cur.supply || []).filter(function (s) { return ((s.stock || {})[p] || 0) >= 100; });
      var T = (cur.territories || []).filter(function (t) { return ((t.demand || {})[p] || 0) >= 100; });
      return {
        rows: S.map(function (s) { return { id: s.node, name: s.name || s.node }; }), cols: T.map(function (t) { return { id: t.node, name: t.name || t.node }; }),
        sup: S.map(function (s) { return Math.floor(s.stock[p] / 100); }), dem: T.map(function (t) { return Math.floor(t.demand[p] / 100); }),
        c: S.map(function (s) { return T.map(function (t) { var c = costOf(s.node, t.node); return c === null ? 999 : c; }); })
      };
    }
    // practice tableau (two sources) for weeks whose real tableau has one source and no shortfall: real freight costs,
    // made-up stock ("last week's van left 30 kg at the truck-stop hub")
    function practiceSpec() {
      var k = (cur.supply || [])[0] || { node: 'N5', name: 'Kitchen' }, h = cur.hub || { node: 'N11', name: 'Hub' };
      var T = (cur.territories || []).slice(0, 4), dem = [20, 15, 25, 15].slice(0, T.length);
      return { practice: true, rows: [{ id: k.node, name: k.name || k.node }, { id: h.node, name: (h.name || h.node) + ' (practice)' }],
        cols: T.map(function (t) { return { id: t.node, name: t.name || t.node }; }), sup: [45, 30], dem: dem,
        c: [k.node, h.node].map(function (i) { return T.map(function (t) { var c = costOf(i, t.node); return c === null ? 999 : c; }); }) };
    }
    function ensureBench() {
      var spec = benchSpec(), sig = ui.p + (ui.practice ? 'P' : '') + JSON.stringify(spec);
      if (bench && sig === benchSig) return spec;
      if (bench && bench.phase !== 'balance' && !!bench.practice === !!ui.practice) benchNote = 'The stock or forecast changed, so the workbench restarted with the new numbers.';
      benchSig = sig;
      bench = spec.rows.length && spec.cols.length ? Bench(spec) : null;
      if (bench) bench.onMistake = function (step) { cmd('mistake', { desk: 'ship', step: step }); };
      return spec;
    }

    function tableauHtml() {
      var p = ui.p, S = cur.supply || [], T = cur.territories || [], total = 0, shipped = 0;
      var h = '<p class="rc-how"><b>How to read:</b> rows = where your candy is (kg in stock, plus the hard candy you cook this week), columns = towns (the kg you can expect to sell there at your price: your share of the town, after the rival and the street dealer). Type the kg to send in a cell; the small corner number is the shipping cost in ¢ per kg.</p><div class="scroll"><table class="tb rc-tab-plan"><caption class="sr-only">Shipping plan for ' + esc(p) + ' in kg; small number = cost in cents per kg</caption><thead><tr><th scope="col">from \\ to</th>' +
        T.map(function (t) { return '<th scope="col">' + esc(t.name || t.node) + '<br><span class="rc-d">sells ~' + U.kgNum((t.demand || {})[p] || 0) + ' kg</span></th>'; }).join('') + '<th scope="col">sent / stock kg</th></tr></thead><tbody>';
      var colSum = T.map(function () { return 0; });
      S.forEach(function (s, i) {
        var rs = 0, stock = (s.stock || {})[p] || 0;
        h += '<tr><th scope="row">' + esc(s.name || s.node) + '<br><span class="rc-d">' + esc(s.kind || '') + '</span></th>';
        T.forEach(function (t, j) {
          var q = qOf(s.node, t.node, p), c = costOf(s.node, t.node);
          rs += q; colSum[j] += q; if (c !== null) total += Math.round(q * c / 100);
          h += '<td class="cell cell-in"><span class="c">' + (c === null ? '—' : c) + '</span><input class="num sm" data-ship="' + esc(s.node) + '|' + esc(t.node) + '" data-r="' + i + '" data-c="' + j + '" data-fk="sh' + i + '_' + j + '" inputmode="decimal" aria-label="' + esc((s.name || s.node) + ' to ' + (t.name || t.node) + ', kg of ' + p + ', cost ' + (c === null ? 'n/a' : c + ' cents per kg')) + '" value="' + (q ? U.kgNum(q).replace(',', '') : '') + '" placeholder="0"' + (c === null ? ' disabled' : '') + '></td>';
        });
        shipped += rs;
        var st = rs > stock ? 'bad' : rs === stock && stock > 0 ? 'ok' : '';
        h += '<td class="rc-bal ' + st + '">' + (st === 'bad' ? U.icon('stop') : st === 'ok' ? U.icon('ok') : '') + '<span class="mono">' + U.kgNum(rs) + ' / ' + U.kgNum(stock) + '</span></td></tr>';
      });
      h += '<tr class="rc-sum"><th scope="row">sent / wanted kg</th>' + T.map(function (t, j) {
        var d = (t.demand || {})[p] || 0, st = colSum[j] > d ? 'warn' : colSum[j] === d && d > 0 ? 'ok' : '';
        return '<td class="rc-bal ' + st + '">' + (st === 'warn' ? U.icon('warn') : st === 'ok' ? U.icon('ok') : '') + '<span class="mono">' + U.kgNum(colSum[j]) + ' / ' + U.kgNum(d) + '</span></td>';
      }).join('') + '<td class="mono"><b>' + U.kgNum(shipped) + '</b></td></tr></tbody></table></div>';
      var over = S.some(function (s) { var r = 0; T.forEach(function (t) { r += qOf(s.node, t.node, p); }); return r > ((s.stock || {})[p] || 0); });
      h += '<div class="rc-fc"><div><span class="rc-lab">Transport cost (' + esc(p) + ')</span><b class="mono">' + U.fx(U.money(total, { cents: true }), 'Σ<sub>i,j</sub> x<sub>ij</sub> (kg) × c<sub>ij</sub> (¢/kg). c<sub>ij</sub> is the cost per kg on the relation, shown in each cell corner.') + '</b></div>' +
        '<div><span class="rc-lab">Shipped</span><b class="mono">' + U.kg(shipped) + '</b></div></div>' +
        (over ? '<p class="rc-bad" role="status">' + U.icon('stop') + ' A row ships more than its stock. The plan will be cut back.</p>' : '') +
        '<p class="muted small">A column over its forecast (' + U.icon('warn') + ') is allowed: the extra kg may stay unsold. Arrow keys move between cells.</p>';
      return h;
    }

    function benchHtml() {
      ensureBench();
      if (!bench) return '<p class="muted">No stock of this product to ship (or no forecast demand). Cook first.</p>';
      var triv = !bench.practice && !bench.nontrivial && !(cur.unlocks && cur.unlocks.solveShip);
      return (benchNote ? '<div class="fb" role="status">' + esc(benchNote) + '</div>' : '') +
        (bench.practice ? '<div class="fb" role="status">Practice tableau: your real freight costs, made-up stock (say last week\'s van left 30 kg at the hub). <button type="button" class="btn small ghost" data-act="real">Back to this week\'s tableau</button></div>' :
          triv ? '<div class="fb" role="status">This week\'s tableau has one source and enough stock: the North-West-Corner plan is already optimal, there is nothing to choose. You can still fill it in, but to unlock the Professor <button type="button" class="btn small" data-act="practice">Solve a practice tableau with two sources ▸</button></div>' : '') +
        (bench.practice ? '' : '<p class="muted">Rows: stock in whole kg. Columns: kg you expect to sell in each town at your price, minus stock already there (the Professor\'s numbers). The small number is the cost in ¢ per kg, exactly what the books charge. Highlighted cells are basic.</p>') +
        '<div class="scroll">' + bench.tableHtml() + '</div><div class="rc-bench-task">' + bench.taskHtml() + '</div>' +
        '<div class="fb ' + esc(bench.fb.kind) + '" role="status" aria-live="polite">' + bench.fb.text + '</div>' +
        '<div class="row"><button type="button" class="btn small ghost" data-act="hint">Hint</button><span class="muted small">mistakes: ' + bench.mistakes + '</span></div>';
    }

    function pricesHtml() {
      var p = ui.p;
      return '<div class="rc-prices">' + (cur.territories || []).map(function (t) {
        var cv = curveSvg(t, p, U), price = (t.price || {})[p] || 0;
        return '<div class="rc-pcard"><h3>' + esc(t.name || t.node) + ' <span class="mono muted">' + esc(t.node) + '</span></h3>' +
          '<div class="row"><span class="rc-lab">Your price ' + esc(p) + '</span>' + U.stepper({ key: 'price:' + t.node + ':' + p, value: price, min: 0, step: 50, big: 500, fmt: 'price', unit: '$/kg', label: 'price of ' + p + ' in ' + (t.name || t.node) + ', dollars per kg' }) + '</div>' +
          (typeof cv === 'string' ? cv : cv.svg + '<p class="small">At <b class="mono">' + U.price(price) + '/kg</b> you can expect to sell about <b class="mono">' + U.kgNum(cv.q) + ' kg</b> here this week' + (t.curvePts ? '' : ' (whole market, all sellers)') + ((t.refPrice || {})[p] ? '; usual price ' + U.price(t.refPrice[p]) + '/kg' : '') + '.</p>') + '</div>';
      }).join('') + '</div><p class="muted small">Curve = the kg YOU sell at each price, from the market rule itself: your share against the rival (at its prices of last week) and the street dealer, times a market that shrinks as prices rise. A forecast, not a promise. Higher price → fewer kg, but more per kg.</p>';
    }

    function render() {
      var v = cur, p = ui.p;
      var flows = (v.ship || []).filter(function (s) { return s.p === p; });
      var mvm = Object.assign({}, v.map || {}, { flows: flows, title: 'Flows · ' + p });
      var badges = {};
      (v.territories || []).forEach(function (t) { badges[t.node] = 'sells ~' + U.kgNum((t.demand || {})[p] || 0) + ' kg'; });
      (v.supply || []).forEach(function (s) { badges[s.node] = 'stock ' + U.kgNum((s.stock || {})[p] || 0) + ' kg'; });
      mvm.badges = Object.assign(badges, (v.map && v.map.badges) || {});
      var tabs = '<div class="rc-seg" role="tablist" aria-label="Product">' + (v.products || []).map(function (pr) {
        return '<button type="button" role="tab" class="rc-seg-b' + (pr.id === p ? ' is-on' : '') + '" aria-selected="' + (pr.id === p) + '" data-prod="' + esc(pr.id) + '">' + U.candy(pr.id, 24) + esc(pr.name) + '</button>';
      }).join('') + '</div>';
      var views = '<div class="rc-seg" role="tablist" aria-label="Mode"><button type="button" role="tab" class="rc-seg-b' + (ui.view === 'plan' ? ' is-on' : '') + '" aria-selected="' + (ui.view === 'plan') + '" data-view="plan">Tableau</button>' +
        '<button type="button" role="tab" class="rc-seg-b' + (ui.view === 'bench' ? ' is-on' : '') + '" aria-selected="' + (ui.view === 'bench') + '" data-view="bench">Workbench · NWC → MODI</button></div>';
      var solve = '';
      if (v.unlocks && v.unlocks.solveShip) {
        solve = '<div class="rc-lp row"><button type="button" class="btn dark small" data-act="solve">Solve transport ▸</button>' +
          (v.solve && v.solve.p === p ? '<span class="mono">' + esc(v.solve.status) + (v.solve.obj !== undefined ? ' · cost ' + U.money(v.solve.obj, { cents: true }) : '') + '</span>' +
            (v.solve.status === 'optimal' ? '<button type="button" class="btn small ghost" data-act="apply">Use solver plan</button>' : '') : '') + '</div>';
      } else {
        solve = '<p class="rc-note">' + U.icon('lock') + ' <b>Solve</b> unlocks after you finish one tableau by hand on the Workbench (NWC → MODI until every f ≤ 0).</p>';
      }
      U.keepFocus(root, function () {
        root.innerHTML = '<div class="rc-desk rc-ship">' +
          '<section class="panel rc-ship-map"><span class="tag">Ship · week ' + (v.week || '') + '</span><h2>Kitchen → territories</h2>' + tabs +
          '<p class="rc-how"><b>How to read:</b> ◆ kitchen, ■ hub, ● town; grey lines are roads (km); coloured arrows are the kg you plan to send.</p><div class="rc-map-fig">' + RC.ui.map.svg(mvm, { id: mapUid, compact: true, crop: true }) + '</div>' +
          '<details class="rc-listview"><summary>List view (table)</summary>' + RC.ui.map.listView(mvm) + '</details></section>' +
          '<section class="panel rc-ship-work">' + views + (ui.view === 'bench' ? benchHtml() : tableauHtml()) + solve + '</section>' +
          '<section class="panel rc-ship-price"><h2 class="h3">Prices · ' + esc(p) + ' per town ($ per kg)</h2><p class="rc-how"><b>How to read:</b> the curve shows how many kg you can expect to sell (across) at each price (up). The blue dot is your price; the dashed line is the usual price.</p>' + pricesHtml() +
          '<div class="rc-cta">' + (v.msg && v.msg.text ? '<div class="fb ' + esc(v.msg.kind || '') + '" role="status">' + esc(v.msg.text) + '</div>' : '') +
          '<button type="button" class="btn stamp" data-act="done">' + (v.done ? 'Shipping plan ✓' : 'Lock shipping plan ▶') + '</button></div></section></div>';
      });
      mapBind.roving();
    }

    var mapBind = RC.ui.map.bind(root, function (id) { cmd('select-node', id); });
    var offS = U.bindSteppers(root, function (key, val) {
      var k = key.split(':');
      if (k[0] === 'price') cmd('price-set', { node: k[1], p: k[2], price: val });
    });
    var offs = [
      U.on(root, 'click', '[data-prod]', function (e, b) { ui.p = b.dataset.prod; benchNote = ''; render(); }),
      U.on(root, 'click', '[data-view]', function (e, b) { ui.view = b.dataset.view; render(); }),
      U.on(root, 'change', '[data-ship]', function (e, inp) {
        var ft = inp.dataset.ship.split('|'), x = parseFloat(String(inp.value).replace(',', ''));
        var q = isNaN(x) || x < 0 ? 0 : Math.round(x * 100);
        cmd('ship-set', { from: ft[0], to: ft[1], p: ui.p, q: q });
      }),
      U.on(root, 'keydown', '[data-ship]', function (e, inp) {
        var r = +inp.dataset.r, c = +inp.dataset.c, d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
        if (e.key === 'Enter') { inp.dispatchEvent(new Event('change', { bubbles: true })); e.preventDefault(); return; }
        if (!d) return;
        if (d[1] && ((d[1] < 0 && inp.selectionStart > 0) || (d[1] > 0 && inp.selectionEnd < inp.value.length))) return;
        var nx = root.querySelector('[data-r="' + (r + d[0]) + '"][data-c="' + (c + d[1]) + '"]');
        if (nx) { e.preventDefault(); nx.focus(); nx.select(); }
      }),
      U.on(root, 'click', '[data-bi]', function (e, td) { if (!bench) return; bench.cell(+td.dataset.bi, +td.dataset.bj); render(); }),
      U.on(root, 'keydown', '[data-bi]', function (e, td) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bench.cell(+td.dataset.bi, +td.dataset.bj); render(); } }),
      U.on(root, 'keydown', '[data-bin]', function (e, inp) { if (e.key === 'Enter') { e.preventDefault(); var b = inp.parentNode.querySelector('[data-bact]'); if (b) b.click(); } }),
      U.on(root, 'click', '[data-bact]', function (e, b) {
        if (!bench) return;
        var a = b.dataset.bact;
        benchNote = '';
        if (a === 'use') {
          var plan = bench.plan().map(function (x) { return { from: x.from, to: x.to, p: ui.p, q: x.kg * 100 }; });
          if (bench.practice) { cmd('workbench-done', { p: ui.p, practice: true, nontrivial: true, cost: bench.cost() }); ui.practice = false; render(); return; }
          cmd('workbench-done', { p: ui.p, ship: plan, cost: bench.cost(), nontrivial: bench.nontrivial });
          ui.view = 'plan'; render(); return;
        }
        if (a === 'pot') {
          var Uu = [], Vv = [];
          root.querySelectorAll('[data-bu]').forEach(function (x) { Uu[+x.dataset.bu] = parseFloat(x.value); });
          root.querySelectorAll('[data-bv]').forEach(function (x) { Vv[+x.dataset.bv] = parseFloat(x.value); });
          bench.act('pot', null, { u: Uu, v: Vv });
        } else {
          var inp = root.querySelector('[data-bin]');
          bench.act(a, inp ? inp.value : null, b.dataset.d);
        }
        render();
      }),
      U.on(root, 'click', '[data-act]', function (e, b) {
        var a = b.dataset.act;
        if (a === 'hint') {
          if (!bench) return;
          var h = bench.hint();
          bench.fb = { text: esc(h.text), kind: '' };
          render();
          if (h.fill) {
            root.querySelectorAll('[data-bu]').forEach(function (x) { x.value = h.fill.u[+x.dataset.bu]; });
            root.querySelectorAll('[data-bv]').forEach(function (x) { x.value = h.fill.v[+x.dataset.bv]; });
          }
          cmd('hint', { desk: 'ship', step: bench.phase });
        } else if (a === 'practice') { ui.practice = true; benchNote = ''; render(); }
        else if (a === 'real') { ui.practice = false; benchNote = ''; render(); }
        else if (a === 'solve') cmd('solve-ship', { p: ui.p });
        else if (a === 'apply') cmd('apply-ship', { p: ui.p });
        else if (a === 'done') cmd('ship-done');
      })];
    render();
    return {
      update: function (v) { cur = v; if (!(v.products || []).some(function (x) { return x.id === ui.p; }) && v.products && v.products[0]) ui.p = v.products[0].id; render(); },
      unmount: function () { mapBind.off(); offS(); offs.forEach(function (f) { f(); }); root.innerHTML = ''; }
    };
  }

  return { mount: mount, Bench: Bench, curveSvg: curveSvg };
})();
if (typeof module !== 'undefined') module.exports = RC.ui.ship;
