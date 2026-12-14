/* Field Ops: capacitated warehouse location (CWLP). Kranich Express picks transshipment depots for five branches.
   Phases (cfg.phase): 'model' (UWLP warm-up → capacity row → big-M link), 'plan' (open sets I do/we do/you do, then read
   flows and capacity shadow prices), 'fire' (Zephyr Yard's wall drops to 20 t/day, re-solve), 'jump' (branch 4 needs 25 t/day).
   Every number shown comes from ORSolver; tests/ep7.test.js asserts them. */
(function () {
  var INK = '#1b1b1e', MUS = '#e0a526', TOM = '#d2452f', TEAL = '#5cc8c0', PAPER = '#efe8da', SLATE = '#6b7a80';

  // Units: demand and capacity in t/day, transport in € per tonne, depot running cost in € per day.
  var D = G.cwlpData = {
    ids: ['C', 'L', 'Z'], names: ['Cobblemoor', 'Lanternfield', 'Zephyr Yard'],
    f: [100, 120, 180],
    a: [25, 30, 30],
    c: [[5, 20, 3, 6, 7], [4, 12, 9, 6, 9], [8, 5, 7, 4, 12]],
    d: [10, 10, 10, 15, 10], // branch 4 = 15 t/day; the 25 t/day variant becomes Vane's demand jump (T3)
    lump: [[50, 200, 30, 90, 70], [40, 120, 90, 90, 90], [80, 50, 70, 60, 120]], // walls-free warm-up: €/day for a branch's whole supply
    fireA: [25, 30, 20], jumpD: [10, 10, 10, 25, 10]
  };

  // ---------- pure logic ----------
  function sum(v) { return v.reduce(function (s, x) { return s + x; }, 0); }
  function fixedOf(open) { return sum(open.map(function (o, i) { return o ? D.f[i] : 0; })); }
  function capOf(open, a) { return sum(open.map(function (o, i) { return o ? a[i] : 0; })); }
  function uwlp(open) {
    return fixedOf(open) + sum(D.d.map(function (_, j) { return Math.min.apply(null, D.ids.map(function (_, i) { return open[i] ? D.lump[i][j] : Infinity; })); }));
  }
  // Open set fixed → a transport LP. shadow[i] = € per day saved by one more t/day of capacity at i (= −dual of its wall).
  function ship(open, a, d) {
    var I = [], A = [], ops = [], b = [], cost = [];
    open.forEach(function (o, i) { if (o) I.push(i); });
    var n = I.length * 5;
    I.forEach(function (i, k) {
      var r = new Array(n).fill(0);
      for (var j = 0; j < 5; j++) { cost.push(D.c[i][j]); r[k * 5 + j] = 1; }
      A.push(r); ops.push('<='); b.push(a[i]);
    });
    d.forEach(function (dj, j) { var r = new Array(n).fill(0); I.forEach(function (_, k) { r[k * 5 + j] = 1; }); A.push(r); ops.push('>='); b.push(dj); });
    var res = ORSolver.solveLP({ sense: 'min', c: cost, A: A, ops: ops, b: b });
    if (res.status !== 'optimal') return { ok: false };
    var x = D.ids.map(function () { return [0, 0, 0, 0, 0]; }), sh = [null, null, null], fx = fixedOf(open);
    I.forEach(function (i, k) { for (var j = 0; j < 5; j++) x[i][j] = res.x[k * 5 + j]; sh[i] = -res.duals[k] || 0; });
    return { ok: true, x: x, trans: res.obj, fixed: fx, total: fx + res.obj, shadow: sh };
  }
  // Full MILP: y_i binary, x_ij ≥ 0 (t/day). Wall Σ_j x_ij ≤ a_i·y_i; demand Σ_i x_ij ≥ d_j; link x_ij ≤ M·y_i
  // (M = 'tight' → min(a_i, d_j); a number → that M; 0 → no link rows). relax = LP relaxation only.
  function milp(a, d, M, relax) {
    var n = 18, A = [], ops = [], b = [], i, j, r;
    for (i = 0; i < 3; i++) { r = new Array(n).fill(0); for (j = 0; j < 5; j++) r[3 + 5 * i + j] = 1; r[i] = -a[i]; A.push(r); ops.push('<='); b.push(0); }
    for (j = 0; j < 5; j++) { r = new Array(n).fill(0); for (i = 0; i < 3; i++) r[3 + 5 * i + j] = 1; A.push(r); ops.push('>='); b.push(d[j]); }
    if (M) for (i = 0; i < 3; i++) for (j = 0; j < 5; j++) { r = new Array(n).fill(0); r[3 + 5 * i + j] = 1; r[i] = -(M === 'tight' ? Math.min(a[i], d[j]) : M); A.push(r); ops.push('<='); b.push(0); }
    var p = { sense: 'min', c: D.f.concat([].concat.apply([], D.c)), A: A, ops: ops, b: b, ub: [1, 1, 1], int: [1, 1, 1].concat(new Array(15).fill(0)) };
    return relax ? ORSolver.solveLP(p) : ORSolver.solve(p);
  }
  var SETS = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1], [1, 1, 1]].map(function (s) { return s.map(Boolean); });
  function setName(open) { return '{' + D.ids.filter(function (_, i) { return open[i]; }).join(', ') + '}'; }
  var core = { data: D, sets: SETS, fixed: fixedOf, cap: capOf, uwlp: uwlp, ship: ship, milp: milp, setName: setName };

  // ---------- UI helpers ----------
  function css() {
    if (typeof document === 'undefined' || document.getElementById('cw-css')) return;
    var s = document.createElement('style'); s.id = 'cw-css';
    s.textContent = '.cw-fig{min-height:0;align-self:start;background:#fffdf7;position:sticky;top:12px}.cw-fig>svg{position:static;display:block;width:100%;height:auto}' +
      '.cw-model{white-space:pre-wrap;background:#fff;border:2px solid #1b1b1e;border-radius:6px;padding:8px 10px;font-size:14px;margin:8px 0;overflow-x:auto}' +
      '.cw-model .new{background:#fde9b0}.cw-opts{display:grid;gap:6px;margin-top:8px}.cw-opts .btn{text-align:left;font-family:"IBM Plex Mono",monospace;font-size:14px;white-space:normal;line-height:1.35}' +
      'table.tb td.best{background:#e6f2e2;font-weight:700}table.tb td.no{color:#a33221}table.tb td.full{background:#fbe7e2;font-weight:700}table.tb tr.closed td{color:#6b7a80}' +
      '.cx-term{all:unset;cursor:help;border-bottom:2px dotted #1d4e5a;padding:0 2px}.cx-term:hover,.cx-term:focus-visible{background:#fff2cc;outline:2px solid #5cc8c0}.cx-term.shown{border-bottom-style:solid;cursor:default;background:#e6f2e2}' +
      '@media(max-width:760px){.cw-fig{position:relative}}@media(max-width:480px){.cw-fig .cx-legend{font-size:12px}table.tb th,table.tb td{padding:4px 5px;font-size:13px}}';
    document.head.appendChild(s);
  }

  function figure(o) { // o = { open, x, a, d, fire, lump }
    var s = '<rect width="640" height="410" fill="#fffdf7"/>', by = [38, 114, 190, 266, 342], dy = [86, 210, 334], lab = '';
    s += '<text x="20" y="20" font-family="Oswald,sans-serif" font-size="15" fill="' + SLATE + '">DEPOTS (wall = capacity t/day)</text><text x="620" y="20" text-anchor="end" font-family="Oswald,sans-serif" font-size="15" fill="' + SLATE + '">BRANCHES (demand t/day)</text>';
    if (o.x) D.ids.forEach(function (_, i) {
      o.x[i].forEach(function (v, j) {
        if (v <= 1e-9) return;
        var x1 = 232, y1 = dy[i], x2 = 470, y2 = by[j] + 22, t = 0.3 + 0.2 * i, mx = x1 + (x2 - x1) * t, my = y1 + (y2 - y1) * t;
        s += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + INK + '" stroke-width="' + (3 + v / 3) + '" stroke-linecap="round"/>' +
          '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + MUS + '" stroke-width="' + (v / 3) + '" stroke-linecap="round"/>';
        lab += '<g transform="translate(' + mx + ' ' + my + ')"><rect x="-22" y="-11" width="44" height="21" rx="3" fill="#fff" stroke="' + INK + '" stroke-width="2"/><text y="5" text-anchor="middle" font-size="13" font-weight="600" fill="' + INK + '">' + v + ' t</text></g>';
      });
    });
    s += lab;
    D.ids.forEach(function (id, i) {
      var y = dy[i] - 48, on = o.open[i], load = o.x ? sum(o.x[i]) : 0, a = o.a[i], burnt = o.fire && i === 2, w = 120;
      s += '<g><rect x="20" y="' + y + '" width="212" height="96" rx="5" fill="' + (on ? MUS : '#d6d0c4') + '" stroke="' + INK + '" stroke-width="3"/>' +
        '<text x="32" y="' + (y + 22) + '" font-family="Oswald,sans-serif" font-size="17" font-weight="700" fill="' + INK + '">' + id + ' · ' + D.names[i].toUpperCase() + '</text>' +
        '<text x="32" y="' + (y + 42) + '" font-size="13" fill="' + INK + '">f = ' + D.f[i] + ' €/day' + (on ? ' · open' : ' · closed') + '</text>';
      if (!o.lump) s += '<rect x="32" y="' + (y + 54) + '" width="' + w + '" height="18" fill="#fff" stroke="' + INK + '" stroke-width="2"/>' +
        '<rect x="32" y="' + (y + 54) + '" width="' + (w * Math.min(1, load / a)) + '" height="18" fill="' + (load >= a - 1e-9 && load ? TOM : TEAL) + '"/>' +
        '<line x1="' + (32 + w) + '" y1="' + (y + 50) + '" x2="' + (32 + w) + '" y2="' + (y + 76) + '" stroke="' + INK + '" stroke-width="5"/>' +
        '<text x="' + (40 + w) + '" y="' + (y + 68) + '" font-size="13" font-weight="600" fill="' + INK + '">' + load + '/' + a + ' t</text>';
      if (burnt) s += '<g transform="translate(206 ' + (y + 18) + ')"><path d="M0 -16 C10 -4 12 6 0 14 C-12 6 -10 -4 0 -16Z" fill="' + TOM + '" stroke="' + INK + '" stroke-width="2"/><path d="M0 -4 C5 2 5 8 0 11 C-5 8 -5 2 0 -4Z" fill="' + MUS + '"/></g>' +
        '<text x="32" y="' + (y + 90) + '" font-size="11" fill="' + TOM + '" font-weight="700">FIRE: wall cut 30 → 20 t/day</text>';
      s += '</g>';
    });
    D.d.forEach(function (_, j) {
      var y = by[j], dj = (o.d || D.d)[j], got = o.x ? sum(o.x.map(function (r) { return r[j]; })) : 0;
      s += '<rect x="470" y="' + y + '" width="150" height="44" rx="22" fill="' + (o.x && got >= dj - 1e-9 ? '#e6f2e2' : '#fff') + '" stroke="' + INK + '" stroke-width="3"' + (o.x && got < dj - 1e-9 ? ' stroke-dasharray="7 5"' : '') + '/>' +
        '<text x="545" y="' + (y + 19) + '" text-anchor="middle" font-family="Oswald,sans-serif" font-size="16" font-weight="700" fill="' + INK + '">BRANCH ' + (j + 1) + '</text>' +
        '<text x="545" y="' + (y + 36) + '" text-anchor="middle" font-size="12" fill="' + INK + '">' + (o.lump ? 'whole supply' : 'needs ' + dj + ' t/day') + '</text>';
    });
    return s;
  }
  var LEGEND = '<div class="cx-legend"><span><i class="cx-sw" style="background:' + MUS + ';border-radius:2px"></i>open depot (f = running cost €/day)</span><span><i class="cx-sw" style="background:#d6d0c4;border-radius:2px"></i>closed</span>' +
    '<span><i class="cx-sw" style="background:' + TEAL + ';border-radius:2px"></i>load / wall (t/day)</span><span><i class="cx-sw" style="background:' + TOM + ';border-radius:2px"></i>full: load = wall</span><span><b>12 t</b> on a line = x<sub>ij</sub>, tonnes per day</span></div>';

  function dataTable(kind, a, d, open) {
    var lump = kind === 'lump';
    return '<div class="scroll"><table class="tb tight"><tr><th>depot i</th><th>f<sub>i</sub> €/day</th>' + (lump ? '' : '<th>a<sub>i</sub> t/day</th>') +
      [1, 2, 3, 4, 5].map(function (j) { return '<th>B' + j + '</th>'; }).join('') + '</tr>' +
      D.ids.map(function (id, i) {
        return '<tr' + (open && !open[i] ? ' class="closed"' : '') + '><th>' + id + ' ' + D.names[i] + '</th><td>' + D.f[i] + '</td>' + (lump ? '' : '<td' + (a[i] !== D.a[i] ? ' class="no"' : '') + '>' + a[i] + '</td>') +
          (lump ? D.lump[i] : D.c[i]).map(function (v) { return '<td>' + v + '</td>'; }).join('') + '</tr>';
      }).join('') +
      (lump ? '' : '<tr><th>demand d<sub>j</sub></th><td></td><td>t/day</td>' + d.map(function (v, j) { return '<td' + (v !== D.d[j] ? ' class="no"' : '') + '>' + v + '</td>'; }).join('') + '</tr>') +
      '</table></div><p class="muted" style="margin:4px 0 0;font-size:13px">' + (lump ? 'Cells: € per day to supply branch j <i>completely</i> from depot i (a lump sum, no walls yet).' : 'Cells: c<sub>ij</sub> = € per tonne shipped from depot i to branch Bj.') + '</p>';
  }
  function flowTable(r, a, d) {
    return '<div class="scroll"><table class="tb tight"><tr><th>x<sub>ij</sub> t/day</th>' + [1, 2, 3, 4, 5].map(function (j) { return '<th>B' + j + '</th>'; }).join('') + '<th>load</th><th>wall a<sub>i</sub></th></tr>' +
      D.ids.map(function (id, i) {
        var l = sum(r.x[i]), on = r.shadow[i] !== null;
        return '<tr' + (on ? '' : ' class="closed"') + '><th>' + id + '</th>' + r.x[i].map(function (v) { return '<td>' + (v ? v : '·') + '</td>'; }).join('') +
          '<td' + (on && l >= a[i] - 1e-9 ? ' class="full"' : '') + '>' + l + '</td><td>' + (on ? a[i] : 'closed') + '</td></tr>';
      }).join('') + '<tr><th>received</th>' + d.map(function (_, j) { return '<td>' + sum(r.x.map(function (row) { return row[j]; })) + '</td>'; }).join('') + '<td colspan="2"></td></tr>' +
      '<tr><th>d<sub>j</sub></th>' + d.map(function (v) { return '<td>' + v + '</td>'; }).join('') + '<td colspan="2"></td></tr></table></div>';
  }

  // ---------- the mode ----------
  G.modes.cwlp = function (root, cfg, api) {
    css(); Content.ui.style();
    cfg = cfg || {};
    var ph = cfg.phase || 'model', fire = ph === 'fire' || ph === 'jump', a = fire ? D.fireA : D.a, d = ph === 'jump' ? D.jumpD : D.d, U = Content.ui;
    var TAG = { model: 'Model Desk · from UWLP to CWLP', plan: 'Field Ops · capacitated location', fire: 'Threat level T2 · fire at Zephyr Yard', jump: 'Threat level T3 · demand jump at branch 4' }[ph];
    var H2 = { model: 'Give the warehouses walls', plan: 'Which depots, which flows?', fire: 'Re‑solve after the fire', jump: 'Branch 4 doubles its order' }[ph];
    var BR = {
      model: { q: 'how do we turn last episode\'s location model into one where every depot has a <b>wall</b>, a maximum number of tonnes per day it can handle?',
        idea: 'Branches now order <b>tonnes</b>, and a branch may be fed by several depots (multi‑sourcing). So x<sub>ij</sub> becomes a continuous amount, each depot gets a capacity row, and big‑M links the amounts to the open/closed decision.',
        steps: ['Warm up without walls (lump‑sum costs): type one plan\'s daily cost.', 'Pick what x<sub>ij</sub> now means.', 'Follow the demand row (I do).', 'Build the capacity row with me (we do).', 'Build the big‑M link yourself (you do).'] },
      plan: { q: 'which depots should Kranich Express run, and how many tonnes per day should each send to each branch, at the lowest running cost plus transport (€/day)?',
        idea: 'Fix an open set and the rest is a small transport problem: AURA ships the tonnes (an LP). You check if the walls can cover 55 t/day at all, add fees and transport, and compare the sets.',
        steps: ['Watch me price the set {C, L, Z} (I do).', 'Price {C, Z} with me (we do).', 'Price the other five sets yourself (you do), then send the cheapest.', 'Read the plan: split branches, full walls, and what one more tonne of wall is worth.'] },
      fire: { q: 'Zephyr Yard can now handle only 20 t/day. Which depots should run now, and what does the fire cost per day?',
        idea: 'A smaller wall is just a smaller a<sub>Z</sub> in the capacity row. Check whether the old plan still fits; if not, re‑solve over the open sets.',
        steps: ['Measure how far the old plan breaks the new wall.', 'Re‑price the multi‑depot sets with the new walls.', 'Send the cheapest set and price the fire.'] },
      jump: { q: 'branch 4 now needs 25 t/day instead of 15, and Zephyr Yard is still at 20. Which depots, what cost, and is a quick repair of Zephyr\'s wall worth paying for?',
        idea: 'A higher demand is a bigger d<sub>4</sub> in the demand row. First check which sets can still cover the total; then read the shadow prices to price the repair.',
        steps: ['Type the new total demand.', 'Pick the only open set that can cover it.', 'Price that plan.', 'Read the shadow price of Zephyr\'s wall and judge the repair offer.'] }
    }[ph];
    var HOW = '<ul><li><b>Depot boxes</b> (left): C = Cobblemoor, L = Lanternfield, Z = Zephyr Yard. f = running cost in €/day, paid if the depot is open at all. The bar is the <b>wall</b>: load / capacity a<sub>i</sub> in t/day; red = full.</li>' +
      '<li><b>Branches</b> (right): d<sub>j</sub> = tonnes per day the branch needs. Green = fully supplied.</li>' +
      '<li><b>Lines</b>: x<sub>ij</sub> = tonnes per day from depot i to branch j. Thicker = more tonnes. Each tonne costs c<sub>ij</sub> € (the table).</li>' +
      '<li><b>Cost of a plan</b> = Σ fees of open depots + Σ c<sub>ij</sub>·x<sub>ij</sub>, in €/day.</li>' +
      '<li><b>Shadow price of a wall</b> = € per day saved if that wall moved out by 1 t/day. 0 means extra room there is useless.</li></ul>';

    root.innerHTML = '<div class="fig cw-fig"><svg viewBox="0 0 640 410" role="img" aria-label="Three depots with capacity bars on the left, five branches on the right, flows as lines"></svg>' + LEGEND + '</div>' +
      '<div class="panel"><span class="tag' + (fire ? ' red' : '') + '">' + TAG + '</span><h2>' + H2 + '</h2>' +
      '<div id="task" style="margin-top:10px"></div><div class="fb" id="fb"></div><div id="tbl"></div><div id="sum"></div>' +
      U.brief('cw-' + ph, BR) + U.howto('cw-read', 'How to read the figure and the tables', HOW) + '</div>';
    U.wirePaid(root, api);
    var svg = root.querySelector('svg'), tbl = root.querySelector('#tbl'), sumEl = root.querySelector('#sum'), task = root.querySelector('#task'), fb = root.querySelector('#fb');
    function draw(o) { svg.innerHTML = figure({ open: o.open || [true, true, true], x: o.x || null, a: a, d: d, fire: fire, lump: o.lump }); }

    // step widgets: each renders into #task and calls next() when solved
    function shown(el) { if (api.focus) api.focus(el || task); } // keep the new step on screen
    function step(k, html) { return '<div class="cx-step"><div class="k">' + k + '</div>' + html + '</div>'; }
    function idoStep(k, html, next) {
      task.innerHTML = step(k, html + '<div class="row" style="margin-top:8px"><button class="btn small" id="nx">Next ▸</button></div>');
      task.querySelector('#nx').onclick = next; shown();
    }
    function num(k, html, unit, ans, o, next) { // o: { ok, why(v), hint }
      task.innerHTML = step(k, html + '<div class="cx-calc"><input class="num" id="in" inputmode="decimal" autocomplete="off" aria-label="answer in ' + unit + '"> ' + unit + '</div>' +
        '<div class="row"><button class="btn small" id="ck">Check</button>' + (o.hint ? '<button class="btn small ghost" id="hn">Hint (−€40)</button>' : '') + '</div>');
      var inp = task.querySelector('#in');
      function go() {
        var v = parseFloat(String(inp.value).replace(',', '.'));
        if (isNaN(v)) return api.fb(fb, 'Type a number in ' + unit + ' first.', 'bad');
        if (Math.abs(v - ans) < 1e-6) { api.fb(fb, o.ok, 'good'); return next(); }
        api.mistake(); api.fb(fb, (o.why && o.why(v)) || 'Not quite. Recompute it from the table, in ' + unit + '.', 'bad');
      }
      task.querySelector('#ck').onclick = go;
      inp.onkeydown = function (e) { if (e.key === 'Enter') go(); };
      if (o.hint) task.querySelector('#hn').onclick = function () { api.hint(); if (api.toast) api.toast('−€40 · hint'); api.fb(fb, o.hint, ''); };
      inp.focus({ preventScroll: true }); shown();
    }
    function choose(k, html, opts, next) { // opts: [label, right, why]
      task.innerHTML = step(k, html + '<div class="cw-opts">' + opts.map(function (o, n) { return '<button class="btn small ghost" data-n="' + n + '">' + o[0] + '</button>'; }).join('') + '</div>');
      task.querySelectorAll('[data-n]').forEach(function (b) {
        b.onclick = function () {
          var o = opts[+b.dataset.n];
          if (o[1]) { api.fb(fb, o[2], 'good'); next(o); } else { api.mistake(); api.fb(fb, o[2], 'bad'); b.disabled = true; }
        };
      });
      shown();
    }
    function seq(list) { var n = 0; (function go() { if (n < list.length) list[n++](go); })(); }
    function finish(rc) {
      task.innerHTML = U.recap(rc) + '<div class="row"><button class="btn" id="fin">Continue ▸</button></div>';
      task.querySelector('#fin').onclick = function () { api.done(); }; shown(task.querySelector('#fin'));
    }

    // ----- phase: model -----
    if (ph === 'model') {
      var M = { obj: 'min  Σ_i f_i·y_i + Σ_i Σ_j c_ij·x_ij          (€/day)', dom: 'y_i ∈ {0,1}', dem: '', cap: '', link: '' };
      var showModel = function (nw) {
        sumEl.innerHTML = '<div class="cw-model mono">' + ['obj', 'dem', 'cap', 'link', 'dom'].filter(function (k) { return M[k]; }).map(function (k) { return k === nw ? '<span class="new">' + M[k] + '</span>' : M[k]; }).join('\n') + '</div>';
      };
      var open1 = [true, false, false], open2 = [true, false, true];
      draw({ open: open1, lump: true }); tbl.innerHTML = dataTable('lump', a, d);
      seq([
        function (next) {
          idoStep('I do · warm‑up without walls', 'Episode 6 rules: open a set, every branch takes its cheapest open depot. Open only <b>C</b>: fee 100 + 50 + 200 + 30 + 90 + 70 = <b>540 €/day</b>.', next);
        },
        function (next) {
          draw({ open: open2, lump: true });
          num('You do · warm‑up', 'Now open <b>C and Z</b>. Each branch takes the cheaper of the two (row C or row Z). Fees + supply cost per day?', '€/day', uwlp(open2), {
            ok: '100 + 180 + (50 + 50 + 30 + 60 + 70) = 540 €/day. A <b>tie</b> with {C}: two open sets share the optimum 540. A solver reports one of them; both are right. Without walls nothing forces the second depot.',
            why: function (v) { return v === 280 ? 'That is just the two fees. Add, per branch, the cheaper of C and Z.' : v === 590 || v === 530 ? 'Check branch by branch: B1 min(50, 80), B2 min(200, 50), B3 min(30, 70), B4 min(90, 60), B5 min(70, 120).' : 'Fees 100 + 180, plus the cheaper of rows C and Z in each column.'; },
            hint: 'Column minima of rows C and Z: 50, 50, 30, 60, 70.' }, next);
        },
        function (next) {
          draw({ open: [true, true, true] }); tbl.innerHTML = dataTable('unit', a, d); M.dom = 'y_i ∈ {0,1}'; showModel();
          choose('We do · the data changed', 'The branches now order <b>tonnes per day</b> (d<sub>j</sub>), each tonne costs c<sub>ij</sub> €, and each depot has a wall a<sub>i</sub>. Total demand is 55 t/day. What should x<sub>ij</sub> be now?', [
            ['x_ij ≥ 0 = tonnes per day from depot i to branch j (continuous)', true, 'Yes. A branch may now be fed by several depots (<b>multi‑sourcing</b>). Same model in shares: s<sub>ij</sub> = x<sub>ij</sub>/d<sub>j</sub> ∈ [0, 1] is the fraction of branch j\'s order that comes from i.'],
            ['x_ij ∈ {0,1} = depot i supplies all of branch j (as in Episode 6)', false, 'That is single sourcing. With walls it can strand a branch: if no open depot has 15 t/day left for branch 4, the model must open another depot just to avoid splitting.'],
            ['x_ij = number of branches depot i serves', false, 'Counting branches ignores how heavy each one is. A 15 t branch fills a wall faster than a 10 t one.']
          ], function () { M.dom = 'y_i ∈ {0,1},  x_ij ≥ 0  (t/day)'; showModel('dom'); next(); });
        },
        function (next) {
          idoStep('I do · the demand row', 'Branch 4 needs 15 t/day. Whatever the depots send there must add up to at least that:<div class="cx-calc">x<sub>C4</sub> + x<sub>L4</sub> + x<sub>Z4</sub> ≥ 15</div>One such row for every branch: Σ<sub>i</sub> x<sub>ij</sub> ≥ d<sub>j</sub>. With costs ≥ 0 the optimum never over‑delivers, so "≥" and "=" give the same plan.', function () {
            M.dem = 'Σ_i x_ij ≥ d_j                  ∀ j   demand (t/day)'; showModel('dem'); next();
          });
        },
        function (next) {
          num('We do · the capacity row, depot C', 'Cobblemoor ships to five branches. Its wall says: x<sub>C1</sub> + x<sub>C2</sub> + x<sub>C3</sub> + x<sub>C4</sub> + x<sub>C5</sub> ≤ <b>?</b> · y<sub>C</sub>. Which number goes in front of y<sub>C</sub>? (Read the a<sub>i</sub> column.)', 't/day', 25, {
            ok: '25 t/day. If y<sub>C</sub> = 1 the five lines share 25 t/day; if y<sub>C</sub> = 0 the right side is 0, so a closed Cobblemoor ships nothing.',
            why: function (v) { return v === 1 ? 'With 1 the open depot could ship only 1 t/day in total. y is 0 or 1; the wall size multiplies it.' : v === 55 ? '55 is total demand, not Cobblemoor\'s wall.' : 'Look up Cobblemoor\'s capacity a<sub>C</sub> in the table, in t/day.'; } }, next);
        },
        function (next) {
          choose('We do · the general row', 'Now for every depot. Which <b>one</b> row both caps a depot at its wall and keeps a closed depot at zero?', [
            ['Σ_j x_ij ≤ a_i · y_i    ∀ i', true, 'One row per depot: the sum over its five lines, at most its wall, and 0 if closed. Three rows in total.'],
            ['Σ_j x_ij ≤ a_i    ∀ i', false, 'This caps the depot but y has vanished: a closed depot could still ship 25 t/day and pay no fee. It works only together with a separate link row.'],
            ['Σ_i x_ij ≤ a_i · y_i    ∀ j', false, 'Wrong index: this sums what one <i>branch</i> receives, and a branch has no wall. Sum over the branches j for each depot i.'],
            ['x_ij ≤ a_i · y_i    ∀ i, j', false, 'That caps each line separately: Cobblemoor could send 25 t to each branch, 125 t/day through a 25 t wall.']
          ], function () { M.cap = 'Σ_j x_ij ≤ a_i·y_i              ∀ i   wall (t/day)'; showModel('cap'); next(); });
        },
        function (next) {
          draw({ open: [false, false, true] });
          num('You do · the big‑M link', 'Many models also write a link per line: x<sub>ij</sub> ≤ M · y<sub>i</sub>. M must never block a legal flow, but smaller is better. Type the <b>smallest valid M</b> for the line Zephyr Yard → branch 4.', 't/day', Math.min(D.a[2], D.d[3]), {
            ok: 'M = min(a<sub>Z</sub>, d<sub>4</sub>) = min(30, 15) = 15 t/day. The line can never carry more than branch 4 needs, nor more than Zephyr\'s wall. Small M matters: with M = min(a<sub>i</sub>, d<sub>j</sub>) on every line the LP relaxation already gives the true optimum (' + milp(D.a, D.d, 'tight', true).obj + ' €/day); with M = 1000 it gives only ' + milp(D.a, D.d, 1000, true).obj + ' €/day, and branch and bound has to work for the rest.',
            why: function (v) { return v < 15 ? 'Too small: branch 4 could legally get all 15 t/day from Zephyr Yard, and M = ' + v + ' would forbid it.' : v === 30 ? 'Valid, but the line also cannot carry more than branch 4 orders. Take the smaller of the two limits.' : v >= 1000 ? 'Valid (a typical template value) but weak: the LP relaxation lets y be tiny, e.g. y = 0.015. Find the smallest safe value.' : 'Valid but not the smallest. Which two limits cap this line?'; },
            hint: 'Two numbers cap the tonnes on Z → 4: Zephyr\'s wall a<sub>Z</sub> and branch 4\'s order d<sub>4</sub>.' }, function () { M.link = 'x_ij ≤ min(a_i, d_j)·y_i         ∀ i, j   big‑M link'; showModel('link'); next(); });
        },
        function () {
          draw({ open: [true, true, true] });
          finish({ title: 'Recap: from UWLP to CWLP', computed: 'Without walls {C} and {C, Z} tie at 540 €/day. With walls: x<sub>ij</sub> ≥ 0 in t/day, demand Σ<sub>i</sub> x<sub>ij</sub> ≥ d<sub>j</sub>, wall Σ<sub>j</sub> x<sub>ij</sub> ≤ a<sub>i</sub>·y<sub>i</sub>, link x<sub>ij</sub> ≤ min(a<sub>i</sub>, d<sub>j</sub>)·y<sub>i</sub>.',
            why: 'y<sub>i</sub> multiplies the wall, so a closed depot has room 0; the big‑M link says the same per line and tightens the LP relaxation.',
            drill: '"Extend the uncapacitated model by capacities and per‑unit costs": change x to amounts, add the capacity row with y on the right, add or explain the big‑M link, then solve.',
            pit: 'Dropping y from the capacity row (Σ<sub>j</sub> x<sub>ij</sub> ≤ a<sub>i</sub>) without a link: closed depots ship for free. Or a huge M that makes the LP relaxation useless.' });
        }
      ]);
      return;
    }

    // ----- shared: price open sets one at a time -----
    var rows = [], total = sum(d);
    function renderSum(best) {
      sumEl.innerHTML = rows.length ? '<div class="scroll" style="margin-top:8px"><table class="tb tight"><tr><th>open set</th><th>fees</th><th>wall</th><th>transp.</th><th>total</th></tr>' +
        rows.map(function (r) {
          return '<tr><th>' + setName(r.open) + '</th><td>' + fixedOf(r.open) + '</td><td' + (r.res.ok ? '' : ' class="no"') + '>' + capOf(r.open, a) + (r.res.ok ? '' : ' &lt; ' + total) + '</td><td>' + (r.res.ok ? r.res.trans : '—') + '</td><td' + (best && r.res.ok && r.res.total === best ? ' class="best"' : '') + '>' + (r.res.ok ? r.res.total : '—') + '</td></tr>';
        }).join('') + '</table></div><p class="muted" style="margin:4px 0 0;font-size:13px">Fees, transport and total in €/day; wall = Σ a<sub>i</sub> of the open depots in t/day (red: less than the ' + total + ' t/day demand, so the set cannot cover it).</p>' : '';
    }
    function priceSet(open, k, next) { // you do: wall → covers? → total
      var res = ship(open, a, d), cap = capOf(open, a);
      draw({ open: open });
      num(k + ' · set ' + setName(open), 'Open ' + setName(open) + '. Add up the walls of the open depots: how many t/day can this set handle at most?', 't/day', cap, {
        ok: 'Walls of ' + setName(open) + ' = ' + cap + ' t/day.', why: function () { return 'Add the a<sub>i</sub> of the open depots only (' + setName(open) + '), using the current walls.'; } }, function () {
        choose(k + ' · set ' + setName(open), 'Walls ' + cap + ' t/day, branches need ' + total + ' t/day. Can this set cover the demand?', [
          ['Yes: ' + cap + ' ≥ ' + total, res.ok, res.ok ? 'It fits. AURA ships the tonnes (the transport LP for this open set): see the lines and the table.' : cap + ' < ' + total + '. No flow plan can squeeze ' + total + ' t through ' + cap + ' t of wall.'],
          ['No: ' + cap + ' < ' + total, !res.ok, !res.ok ? 'Right: ' + cap + ' < ' + total + ' t/day. Whatever the flows, some branch would go short. The set is infeasible; no need to ship anything.' : 'Compare again: ' + cap + ' is not less than ' + total + '.']
        ], function () {
          if (!res.ok) { rows.push({ open: open, res: res }); renderSum(); return next(); }
          draw({ open: open, x: res.x }); tbl.innerHTML = flowTable(res, a, d);
          num(k + ' · set ' + setName(open), 'AURA\'s flows cost <b>' + res.trans + ' €/day</b> in transport. Total cost of this plan (fees of the open depots + transport)?', '€/day', res.total, {
            ok: setName(open) + ': ' + res.fixed + ' + ' + res.trans + ' = ' + res.total + ' €/day.',
            why: function (v) { return v === res.trans ? 'That is transport only. Add the running cost f<sub>i</sub> of every open depot.' : 'Fees: ' + D.ids.filter(function (_, i) { return open[i]; }).map(function (id) { return 'f<sub>' + id + '</sub>'; }).join(' + ') + ', plus ' + res.trans + '.'; } }, function () {
            rows.push({ open: open, res: res }); renderSum(); next();
          });
        });
      });
    }
    function pickBest(k, next) {
      var feas = rows.filter(function (r) { return r.res.ok; }), best = Math.min.apply(null, feas.map(function (r) { return r.res.total; }));
      choose(k, 'Every set is priced. Which plan do you send to Greta?', feas.map(function (r) {
        return [setName(r.open) + ' · ' + r.res.total + ' €/day', r.res.total === best, r.res.total === best ? 'The cheapest feasible plan: ' + setName(r.open) + ', ' + best + ' €/day.' : r.res.total + ' €/day is ' + (r.res.total - best) + ' €/day more than the cheapest set in your table.'];
      }), function (o) { var r = feas.filter(function (x) { return x.res.total === best; })[0]; renderSum(best); draw({ open: r.open, x: r.res.x }); tbl.innerHTML = flowTable(r.res, a, d); next(r); });
    }
    function sameSet(p, q) { return p.every(function (v, i) { return v === q[i]; }); }

    if (ph === 'plan') {
      var all = [true, true, true], CZ = [true, false, true], R3 = ship(all, a, d), RCZ = ship(CZ, a, d);
      tbl.innerHTML = dataTable('unit', a, d); draw({ open: all });
      var rest = SETS.filter(function (s) { return !sameSet(s, all) && !sameSet(s, CZ); });
      var best;
      seq([
        function (next) {
          draw({ open: all, x: R3.x });
          idoStep('I do · set {C, L, Z}', 'All three open. Walls 25 + 30 + 30 = 85 ≥ 55 t/day, so it can cover the demand. AURA ships the tonnes (see the lines): every branch from its cheapest depot, no wall is reached.' +
            '<div class="cx-calc">transport = 10·3 + 10·7 (C) + 10·4 (L) + 10·5 + 15·4 (Z) = ' + R3.trans + '</div><div class="cx-calc">total = fees 100 + 120 + 180 + ' + R3.trans + ' = <b>' + R3.total + ' €/day</b></div>', function () {
            rows.push({ open: all, res: R3 }); renderSum(); tbl.innerHTML = flowTable(R3, a, d); next();
          });
        },
        function (next) {
          draw({ open: CZ });
          num('We do · set {C, Z}', 'Close Lanternfield. Walls of C and Z: 25 + 30 = ?', 't/day', 55, { ok: '55 t/day, exactly the 55 t/day the branches need. It fits, with zero room to spare: both walls will be full.' }, next);
        },
        function (next) {
          draw({ open: CZ, x: RCZ.x }); tbl.innerHTML = flowTable(RCZ, a, d);
          num('We do · set {C, Z}', 'AURA ships (lines and table). Cobblemoor\'s transport: 5 t × 5 € + 10 t × 3 € + 10 t × 7 € = ?', '€/day', 125, {
            ok: '25 + 30 + 70 = 125 €/day from Cobblemoor.', why: function () { return 'Multiply tonnes by € per tonne line by line: x<sub>C1</sub>·c<sub>C1</sub> = 5·5, x<sub>C3</sub>·c<sub>C3</sub> = 10·3, x<sub>C5</sub>·c<sub>C5</sub> = 10·7.'; } }, next);
        },
        function (next) {
          num('We do · set {C, Z}', 'Zephyr Yard: 5 t × 8 € + 10 t × 5 € + 15 t × 4 € = 150 €/day. Total = fees 100 + 180 + transport 125 + 150 = ?', '€/day', RCZ.total, {
            ok: '280 + 275 = <b>555 €/day</b>. Cheaper than all three (650): Lanternfield\'s 120 € fee buys less than it saves.', why: function (v) { return v === 275 ? 'That is transport only; add the two fees (100 + 180).' : 'Fees 280 plus transport 125 + 150.'; } }, function () {
            rows.push({ open: CZ, res: RCZ }); renderSum(); next();
          });
        },
        function (next) { var n = 0; (function go() { if (n < rest.length) priceSet(rest[n++], 'You do', go); else next(); })(); },
        function (next) { pickBest('You do · send the plan', function (r) { best = r; next(); }); },
        function (next) {
          choose('Read the plan', 'Find the branch that receives tonnes from <b>two</b> depots (multi‑sourcing). Which one?', [1, 2, 3, 4, 5].map(function (j) {
            var src = best.res.x.filter(function (r) { return r[j - 1] > 0; }).length;
            return ['Branch ' + j, src > 1, src > 1 ? 'Branch 1: 5 t from Cobblemoor and 5 t from Zephyr Yard.' : 'Branch ' + j + ' gets all its ' + d[j - 1] + ' t from one depot. Look for a column of the x table with two entries.'];
          }), next);
        },
        function (next) {
          num('Read the plan', 'What share of branch 1\'s 10 t/day comes from Cobblemoor?', '%', 50, {
            ok: '5 of 10 t = 50 % (s<sub>C1</sub> = 0.5). Branch 1 is cheapest from Cobblemoor (5 €/t), but Cobblemoor\'s wall is full, so the rest comes from Zephyr Yard at 8 €/t. That split is impossible with Episode 6\'s binary x.',
            why: function (v) { return v === 5 ? '5 is tonnes. As a share of the branch\'s 10 t/day, in percent?' : 'x<sub>C1</sub> / d<sub>1</sub> × 100.'; } }, next);
        },
        function (next) {
          num('We do · shadow price of Cobblemoor\'s wall', 'Both walls are full (red). Suppose Cobblemoor\'s wall moved out by 1 t/day. The best use: ship 1 t more of branch 1 from Cobblemoor and 1 t less from Zephyr Yard. Saving per day = <button type="button" class="cx-term" data-v="8">c<sub>Z1</sub></button> − <button type="button" class="cx-term" data-v="5">c<sub>C1</sub></button> = ?', '€/day', RCZ.shadow[0], {
            ok: '8 − 5 = <b>3 €/day</b> per extra t/day of wall. That is the shadow price of Cobblemoor\'s capacity row (a solver prints it as the marginal −3: the cost falls by 3).',
            why: function (v) { return v === 5 || v === 8 ? 'That is one line\'s € per tonne. The saving is the difference: the tonne moves from the dearer line to the cheaper one.' : 'Read c<sub>Z1</sub> and c<sub>C1</sub> in the cost table (€ per tonne) and subtract.'; } }, next);
          wireTerms();
        },
        function (next) {
          num('You do · shadow price of Zephyr\'s wall', 'Zephyr Yard is full too. What would <b>1 more t/day</b> of wall at Zephyr Yard save per day?', '€/day', RCZ.shadow[2], {
            ok: '<b>0 €/day</b>. To use extra room at Zephyr, we would have to take a tonne away from Cobblemoor, and every Cobblemoor line is cheaper than Zephyr\'s line to the same branch (5 vs 8, 3 vs 7, 7 vs 12). So the spare tonne sits idle. Full is not the same as valuable.',
            why: function (v) { return v === 3 ? 'That was Cobblemoor\'s. Try it: which tonne could you move <i>to</i> Zephyr Yard, and does that save money?' : 'Find a tonne to move from Cobblemoor to Zephyr Yard and price the move. Is any move cheaper?'; },
            hint: 'Compare c<sub>Zj</sub> with c<sub>Cj</sub> for branches 1, 3 and 5, which Cobblemoor serves now.' }, next);
        },
        function () {
          fb.insertAdjacentHTML('afterend', U.howto('cw-degen', 'Why can a full wall be worth 0?', '<p>Here total wall = total demand = 55 t/day, so both rows are tight at once (a degenerate optimum). The shadow price then depends on the direction: one more tonne of Zephyr wall is worth 0, but one tonne <i>less</i> makes the whole plan infeasible. Shadow prices hold for small moves in one direction.</p>', true));
          U.wirePaid(root, api);
          finish({ title: 'Recap: solving the CWLP', computed: 'Open Cobblemoor and Zephyr Yard: fees 280 + transport 275 = <b>555 €/day</b>. {C, L, Z} costs 650, {C, L} 570, {L, Z} 620, the singles cannot cover 55 t/day. Branch 1 is split 50/50. Shadow prices: Cobblemoor 3 €/day per t, Zephyr 0.',
            why: 'For a fixed open set the flows are a transport LP; comparing the open sets (or branch and bound over y) finds the best set.',
            drill: '"Solve the capacitated model and interpret the result": which depots open, the flows, which walls bind, and what extra capacity would be worth (the marginals).',
            pit: 'Reading "full wall" as "valuable wall". Only a positive shadow price says that more room saves money.' });
        }
      ]);
      return;
    }

    if (ph === 'fire') {
      var old = ship([true, false, true], D.a, D.d), multi = SETS.filter(function (s) { return s.filter(Boolean).length > 1; });
      tbl.innerHTML = dataTable('unit', a, d); draw({ open: [true, false, true], x: old.x });
      var bestF;
      seq([
        function (next) {
          num('Check the old plan', 'The 555 plan sends 30 t/day through Zephyr Yard. The new wall is 20 t/day. How many t/day are over the wall?', 't/day', sum(old.x[2]) - a[2], {
            ok: '30 − 20 = 10 t/day over: the old plan breaks the new row x<sub>Z1</sub> + … + x<sub>Z5</sub> ≤ 20·y<sub>Z</sub>. And Cobblemoor is already full, so nothing can simply move there. Re‑solve.' }, next);
        },
        function (next) {
          rows = SETS.filter(function (s) { return s.filter(Boolean).length === 1; }).map(function (s) { return { open: s, res: ship(s, a, d) }; });
          renderSum();
          idoStep('Re‑solve', 'Single depots are out: no single wall reaches 55 (the table rows). Now price the four multi‑depot sets with the new walls.', next);
        },
        function (next) { var n = 0; (function go() { if (n < multi.length) priceSet(multi[n++], 'You do', go); else next(); })(); },
        function (next) { pickBest('You do · send the new plan', function (r) { bestF = r; next(); }); },
        function (next) {
          num('Price the fire', 'The old plan cost 555 €/day. What does the fire cost Kranich Express per day?', '€/day', bestF.res.total - old.total, {
            ok: bestF.res.total + ' − 555 = <b>' + (bestF.res.total - old.total) + ' €/day</b>. Zephyr Yard closes entirely: with 20 t of wall it cannot pay its 180 € fee. Lanternfield (fee 120) opens instead, and both walls are full again.' }, next);
        },
        function () {
          finish({ title: 'Recap: re‑solving after a capacity cut', computed: 'Zephyr\'s wall 30 → 20 t/day: the 555 plan is 10 t/day over. New optimum {C, L} = 220 + 350 = <b>570 €/day</b>, +15 €/day. {C, Z} (45 t) and {L, Z} (50 t) cannot cover 55.',
            why: 'A fire only changes one coefficient a<sub>Z</sub>; the model is the same, so we re‑check feasibility and re‑compare.',
            drill: '"Capacity of one location falls to …: re‑solve and compare": change a<sub>i</sub>, check total capacity first, then solve again.',
            pit: 'Patching the old plan ("move 10 t elsewhere") instead of re‑solving. Here the best answer drops the burnt depot completely.' });
        }
      ]);
      return;
    }

    if (ph === 'jump') {
      var all3 = [true, true, true], RJ = ship(all3, a, d), multiJ = SETS.filter(function (s) { return s.filter(Boolean).length > 1; }), fixedZ = ship(all3, [25, 30, 30], d);
      tbl.innerHTML = dataTable('unit', a, d); draw({ open: [true, true, false] });
      seq([
        function (next) {
          num('You do · the new demand', 'Branch 4 orders 25 t/day instead of 15. New total demand of the five branches?', 't/day', total, { ok: '10 + 10 + 10 + 25 + 10 = 65 t/day.' }, next);
        },
        function (next) {
          choose('You do · which sets survive?', 'Walls now: C 25, L 30, Z 20 t/day. Which open set can cover 65 t/day?', multiJ.map(function (s) {
            var c = capOf(s, a), okk = c >= total;
            return [setName(s), okk, okk ? setName(s) + ': 25 + 30 + 20 = 75 ≥ 65. The only one: every depot must run, burnt or not.' : setName(s) + ' has ' + c + ' t/day of wall, less than 65.'];
          }), function () { rows = multiJ.map(function (s) { return { open: s, res: ship(s, a, d) }; }); next(); });
        },
        function (next) {
          draw({ open: all3, x: RJ.x }); tbl.innerHTML = flowTable(RJ, a, d);
          num('You do · price it', 'AURA ships: transport ' + RJ.trans + ' €/day (lines and table). Total cost per day?', '€/day', RJ.total, {
            ok: '400 + ' + RJ.trans + ' = <b>' + RJ.total + ' €/day</b>. Zephyr Yard is full (20/20); Cobblemoor and Lanternfield have room left.',
            why: function (v) { return v === RJ.trans ? 'Transport only. All three fees are due: 100 + 120 + 180.' : 'Fees 400 plus transport ' + RJ.trans + '.'; } }, function () { renderSum(RJ.total); next(); });
        },
        function (next) {
          num('You do · which wall pinches?', 'Only Zephyr Yard is full. What would 1 more t/day of wall at Zephyr Yard save per day? (Look at branch 4 in the flow table.)', '€/day', RJ.shadow[2], {
            ok: 'Branch 4 gets 15 t from Lanternfield at 6 €/t; a tonne from Zephyr Yard costs 4 €/t. Each extra tonne of Zephyr wall saves 6 − 4 = <b>2 €/day</b>. Cobblemoor and Lanternfield have spare room, so their shadow prices are 0.',
            why: function (v) { return v === 4 || v === 6 ? 'That is one line\'s cost. Which tonne would move to Zephyr Yard, and what is the difference in € per tonne?' : 'Find the branch Zephyr could take a tonne from, and compare the two € per tonne.'; },
            hint: 'Branch 4: c<sub>L4</sub> = 6, c<sub>Z4</sub> = 4.' }, next);
        },
        function (next) {
          num('Vane\'s offer', 'A NULLPUNKT "repair crew" offers to restore Zephyr\'s wall by 10 t/day (back to 30) for <b>25 €/day</b>. Using the shadow price, how much would the 10 t/day save per day?', '€/day', RJ.total - fixedZ.total, {
            ok: '10 × 2 = 20 €/day (re‑solved with a 30 t wall: ' + RJ.total + ' → ' + fixedZ.total + '). The price holds over the whole 10 t here, because branch 4 still takes 15 t from Lanternfield.' }, next);
        },
        function (next) {
          choose('Decide', 'Saving 20 €/day, price 25 €/day. Pay Vane?', [
            ['Refuse: the repair costs more than it saves', true, 'Paying 25 to save 20 loses 5 €/day. Vane priced his crew just above the shadow price. Kranich runs all three depots at ' + RJ.total + ' €/day.'],
            ['Pay: a full wall is always worth fixing', false, 'Worth exactly what the shadow price says: 2 €/day per tonne, 20 for ten. At 25 you would lose 5 €/day.']
          ], next);
        },
        function () {
          finish({ title: 'Recap: demand jump and shadow prices', computed: 'Demand 55 → 65 t/day with walls 25/30/20: only {C, L, Z} (75 t) can cover it, at 400 + 320 = <b>720 €/day</b>. Zephyr\'s wall has shadow price 2 €/day per t; Vane\'s 10 t repair saves 20 and costs 25: refuse.',
            why: 'A shadow price is the cost change per unit of right‑hand side; walls with spare room price at 0.',
            drill: '"Demand at one customer rises to …: re‑solve, then say what extra capacity is worth" using the marginals of the capacity rows.',
            pit: 'Assuming a shadow price holds for any amount. Check the range: here it holds for 10 t, but not forever.' });
        }
      ]);
    }

    function wireTerms() {
      task.querySelectorAll('.cx-term').forEach(function (b) {
        b.onclick = function () { if (b.classList.contains('shown')) return; api.hint(); b.classList.add('shown'); b.innerHTML += ' [' + b.dataset.v + ' €/t]'; if (api.toast) api.toast('Hint used: cost revealed'); };
      });
    }
  };
  G.modes.cwlp.core = core;
})();
