/* Field Ops: Hitchcock transport problem: balance → North-West-Corner → MODI (u, v, f, zig-zag path, Δ).
   Story units: crates of bread; c = € per crate; a = crates a bakery can bake per morning; d = crates a café ordered.
   Teaching flow: brief + "how to read" (folded, below the tableau), I do → we do → you do for NWC, potentials and f. */
G.modes.transport = function (root, cfg, api) {
  var sup = cfg.sup.slice(), dem = cfg.dem.slice(), c = cfg.c.map(function (r) { return r.slice(); }), rows = cfg.rows.slice(), cols = cfg.cols.slice();
  var m = sup.length, n, X = null, basic = null, phase = 'balance', ptr = [0, 0], remS, remD, u = [], v = [], ent = null, path = [], sel = {}, iter = 0, lastCost = null;
  var tS = sup.reduce(function (a, b) { return a + b; }, 0), tD = dem.reduce(function (a, b) { return a + b; }, 0);
  var allocs = 0, order = [], potStep = 0, known = null, evalStep = 0, fDemo = null, fGuide = null, shownF = {}, lastF = 0, lastD = 0, history = [], prevCost = null, degenSteps = 0;
  var op = ''; // all explanations folded: the current step comes first (UX pass)
  // cfg.start (given start plan, skips balance + NWC), cfg.scaffold ('we' | 'you': less worked help), cfg.title/brief/howto/cost0/recap (text overrides). Unset = Episode 4.
  var doN = cfg.scaffold === 'we' ? 0 : cfg.scaffold === 'you' ? -1 : 2, fixN = false, R0 = cfg.recap || {};

  if (!document.getElementById('tp-css')) {
    var st = document.createElement('style'); st.id = 'tp-css';
    st.textContent = '.tp details{margin:8px 0;border:2px solid #1b1b1e;border-radius:6px;background:#fff;padding:6px 10px}.tp summary{cursor:pointer;font-weight:600;font-family:Oswald,sans-serif;letter-spacing:.5px}' +
      '.tp details p,.tp details li{font-size:15px;margin:6px 0}.tp ol,.tp ul{margin:4px 0;padding-left:22px}.tp .brief b.k{display:inline-block;min-width:0;color:#1d4e5a}' +
      '.tp-legend{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin:10px 0 4px;font-size:13px}.tp-legend .sw{display:inline-block;position:relative;width:46px;height:34px;border:2px solid #1b1b1e;vertical-align:middle;margin-right:4px;background:#fff;font:600 15px "IBM Plex Mono",monospace;text-align:center;line-height:30px}' +
      '.tp-legend .sw i{position:absolute;top:0;right:3px;font:11px "IBM Plex Mono",monospace;font-style:normal;color:#6b7a80;line-height:14px}.tp-legend .sw.b{background:#fde9b0}.tp-legend .sw.p{box-shadow:inset 0 0 0 4px #3f8f4f}.tp-legend .sw.mi{box-shadow:inset 0 0 0 4px #d2452f}' +
      '.tp-legend .sw em{position:absolute;bottom:0;left:3px;font:11px "IBM Plex Mono",monospace;font-style:normal;color:#3f8f4f;line-height:14px}' +
      '.tp .say{background:#fff;border:2px dashed #1b1b1e;border-radius:6px;padding:8px 10px;margin:8px 0}.tp .say .who{font-family:Oswald,sans-serif;font-size:13px;letter-spacing:1px;color:#1d4e5a}' +
      '.tp .stage-lbl{display:inline-block;font:12px Oswald,sans-serif;letter-spacing:1px;padding:1px 8px;border-radius:10px;background:#1d4e5a;color:#fff;margin-right:6px}' +
      '.tp table.tb th small{font-weight:400;font-size:12px;color:#40525a}.tp .recap li{margin:6px 0}' +
      '@media(min-width:761px){.tp-task{grid-row:span 2;align-self:start}.tp table.tb td.cell{width:100px}.tp table.tb tr>th:first-child{width:118px}}@media(max-width:480px){.tp-legend .sw{width:36px;height:28px;line-height:24px;font-size:13px}.tp .cell{min-width:50px;height:54px;font-size:15px}.tp table.tb th,.tp table.tb td{padding:4px 4px}.tp input.num{width:4.2em}}';
    document.head.appendChild(st);
  }

  root.innerHTML = '<div class="panel tp"><span class="tag">Field Ops · Transport tableau</span><h2>' + (cfg.title || 'Brotzeit bakeries: ovens → cafés') + '</h2>' +
    '<div class="scroll"><table class="tb" id="tb"></table></div>' +
    '<div class="tp-legend" aria-label="Legend"><span><span class="sw b">10<i>2</i></span>small number = € per crate on that route (c<sub>ij</sub>); big number = crates shipped (x<sub>ij</sub>); yellow = route used in the plan (basic)</span>' +
    '<span><span class="sw"><i>4</i><em>f=2</em></span>f = € saved per crate if this unused route is used</span>' +
    '<span><span class="sw p"></span>+Δ crates</span><span><span class="sw mi"></span>−Δ crates</span></div>' +
    '</div><div class="panel tp tp-task"><div id="task"></div><div class="fb" id="fb"></div><div class="row" style="margin-top:10px"><button class="btn small ghost" id="hint">Hint (−€40)</button></div></div>' +
    '<div class="panel tp" style="align-self:start">' + '<details class="brief"' + op + '><summary>What\'s going on</summary>' + (cfg.brief || (
    '<p><b class="k">The question:</b> every morning three bakeries (A1–A3) bake bread and three cafés (N1–N3) have ordered crates. Which bakery sends how many crates to which café, so that every café gets its order and the delivery bill (in €) is as small as possible?</p>' +
    '<p><b class="k">The idea:</b> first build any legal plan quickly (North‑West‑Corner). Then MODI gives every bakery and café a "hidden price"; these reveal which unused route would save money. Shift crates onto it, repeat until no route saves anything.</p>' +
    '<p><b class="k">What you\'ll do:</b></p><ol><li>Balance supply and demand with a dummy café.</li><li>Build a start plan with the NWC rule and price it (€).</li><li>Compute hidden prices u, v and the saving f of every unused route.</li><li>Shift Δ crates around a zig‑zag loop. Repeat until no f &gt; 0.</li></ol>')) + '</details>' + '<details' + op + '><summary>How to read this tableau</summary><ul>' + (cfg.howto || (
    '<li><b>Rows A1–A3</b> = bakeries (Altona, Barmbek, Harburg). <b>a</b> = crates that bakery can bake per morning (supply).</li>' +
    '<li><b>Columns N1–N3</b> = cafés. <b>d</b> = crates that café ordered (demand). <b>N4*</b> = dummy café (added in step 1).</li>' +
    '<li><b>Cell</b> = route bakery → café. Small grey number top‑right = cost in € per crate. Big number = crates shipped on that route.</li>' +
    '<li><b>Yellow cell</b> = route used in the plan, a <i>basic</i> cell. A basic cell can hold 0 crates (degenerate); it still counts.</li>' +
    '<li><b>u<sub>i</sub>, v<sub>j</sub></b> (MODI, row and column headers) = hidden prices of bakery i and café j. <b>f</b> (bottom‑left, green if positive) = € saved per crate if that unused route is used.</li>' +
    '<li>Total cost = Σ (€ per crate × crates) over the yellow cells, in € per morning.</li>')) + '</ul></details></div>';
  var tb = root.querySelector('#tb'), task = root.querySelector('#task'), fb = root.querySelector('#fb');
  if (cfg.start) { // balanced instance with a given start plan: x > 0 = basic; too few basic cells → the player places the 0
    n = dem.length; X = cfg.start.map(function (r) { return r.slice(); }); basic = X.map(function (r) { return r.map(function (x) { return x > 0; }); });
    phase = [].concat.apply([], basic).filter(Boolean).length < m + n - 1 ? 'fix0' : 'cost0';
  }

  function R(i) { return rows[i].split(' ')[0]; }
  function Cn(j) { return cols[j].split(' ')[0]; }
  function rt(i, j) { return R(i) + '→' + Cn(j); }
  function sub(k) { return String(k + 1).replace(/\d/g, function (d) { return '₀₁₂₃₄₅₆₇₈₉'[+d]; }); }
  function sg(x) { return x < 0 ? '(' + x + ')' : String(x); }
  function cost() { var s = 0; for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) if (basic[i][j]) s += c[i][j] * X[i][j]; return s; }
  function f(i, j) { return u[i] + v[j] - c[i][j]; }
  function potentials() { // solve u_i + v_j = c_ij on basic cells with v1 = 0; record the order of derivation
    var U = new Array(m).fill(null), Vv = new Array(n).fill(null), ord = []; Vv[0] = 0;
    for (var k = 0; k < m + n; k++) for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) if (basic[i][j]) {
      if (U[i] === null && Vv[j] !== null) { U[i] = c[i][j] - Vv[j]; ord.push({ k: 'u', x: i, i: i, j: j, val: U[i] }); }
      if (Vv[j] === null && U[i] !== null) { Vv[j] = c[i][j] - U[i]; ord.push({ k: 'v', x: j, i: i, j: j, val: Vv[j] }); }
    }
    return { u: U, v: Vv, order: ord };
  }
  function cycle(ei, ej) { // path in basis tree from row ei to column ej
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
    return cells.reverse(); // from row ei side to column ej side; all alternate starting with '-'
  }
  function potCell(kind, k) {
    var name = kind + sub(k), val = known && known[kind][k] !== undefined ? known[kind][k] : (kind === 'v' && k === 0 ? 0 : null);
    return '<br><label style="font-weight:400">' + name + ' <input class="num" data-' + kind + '="' + k + '" aria-label="' + name + '" value="' + (val !== null ? val : '') + '"' + (val !== null ? ' readonly style="width:3.2em;background:#eee"' : ' style="width:3.2em"') + '></label>';
  }
  function table() {
    var showUV = u.length && phase !== 'nwc' && phase !== 'cost0' && phase !== 'pot';
    var h = '<tr><th style="font-weight:400;font-size:12px">bakery ↓<br>café →</th>' + cols.map(function (cn, j) {
      var lbl = cn === 'N4*' ? 'N4*<br><small>dummy: not baked</small>' : 'Café ' + G.esc(cn);
      return '<th>' + lbl + '<br><small>d = ' + dem[j] + '</small>' + (phase === 'pot' ? potCell('v', j) : (showUV ? '<br>v' + sub(j) + ' = ' + v[j] : '')) + '</th>';
    }).join('') + '<th>a<br><small>can bake</small></th></tr>';
    for (var i = 0; i < m; i++) {
      h += '<tr><th>' + G.esc(rows[i]) + (phase === 'pot' ? potCell('u', i) : (showUV ? '<br>u' + sub(i) + ' = ' + u[i] : '')) + '</th>';
      for (var j = 0; j < (n || dem.length); j++) {
        var b = basic && basic[i][j], sign = '';
        if (phase === 'delta' || phase === 'cyc') { if (ent && ent[0] === i && ent[1] === j) sign = 'cyc-plus'; else if (phase === 'delta') { var k = path.findIndex(function (p) { return p[0] === i && p[1] === j; }); if (k >= 0) sign = k % 2 === 0 ? 'cyc-minus' : 'cyc-plus'; } else if (sel[i + ',' + j]) sign = 'cyc-minus'; }
        var fv = (phase === 'eval' || phase === 'cyc' || phase === 'delta') && !b && u.length && (shownF.all || shownF[i + ',' + j]) ? f(i, j) : null;
        var lab = rt(i, j) + ': ' + c[i][j] + ' € per crate' + (b ? ', ' + X[i][j] + ' crates, in the plan' : '') + (fv !== null ? ', f = ' + fv : '');
        h += '<td class="cell ' + (b ? 'basic ' : '') + sign + '" tabindex="0" aria-label="' + lab + '" data-i="' + i + '" data-j="' + j + '"><span class="c">' + c[i][j] + '</span>' + (b ? X[i][j] : (ent && ent[0] === i && ent[1] === j ? '+Δ' : '')) +
          (fv !== null ? '<span class="f ' + (fv > 0 ? 'pos' : '') + '">f=' + fv + '</span>' : '') + '</td>';
      }
      h += '<td>' + sup[i] + '</td></tr>';
    }
    tb.innerHTML = h;
    tb.querySelectorAll('.cell').forEach(function (td) {
      td.onclick = function () { cell(+td.dataset.i, +td.dataset.j); };
      td.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cell(+td.dataset.i, +td.dataset.j); } };
    });
  }
  function lbl(t) { return '<span class="stage-lbl">' + t + '</span>'; }
  function say(html) { return '<div class="say"><div class="who">THE PROFESSOR SHOWS</div>' + html + '</div>'; }
  function numRow(id, label, btn) { return '<div class="row"><label for="' + id + '">' + label + '</label><input class="num" id="' + id + '" inputmode="numeric" aria-label="' + label.replace(/<[^>]+>/g, '') + '"><button class="btn" id="ok">' + btn + '</button></div>'; }
  function val(id) { var e = task.querySelector('#' + id); return e ? parseFloat(String(e.value).replace(/[−–]/g, '-')) : NaN; }
  function onEnter(id) { var e = task.querySelector('#' + id); if (e) { e.onkeydown = function (ev) { if (ev.key === 'Enter') task.querySelector('#ok').click(); }; e.focus({ preventScroll: true }); } }

  function render() {
    if (phase === 'balance') {
      n = dem.length;
      task.innerHTML = '<h3>Step 1 · Balance the market</h3>' +
        '<p>The bakeries can bake Σa = 40 + 90 + 50 = <b>' + tS + ' crates</b> per morning. The cafés ordered Σd = 10 + 50 + 70 = <b>' + tD + ' crates</b>.</p>' +
        '<p><b>How many crates does the dummy café N4* order?</b></p>' + numRow('dd', 'd<sub>4</sub> =', 'Add dummy column') +
        '<details' + op + '><summary>Why a dummy café?</summary><p>The tableau method only works when supply = demand. So we invent a café <b>N4*</b> that takes the crates nobody ordered. Shipping to it costs <b>0 €</b>: in reality those crates are simply <b>not baked</b>. In the final plan, the crates a bakery "sends" to N4* are its spare oven capacity.</p></details>';
      onEnter('dd');
      task.querySelector('#ok').onclick = function () {
        var d = val('dd');
        if (d !== tS - tD) { api.mistake(); return api.fb(fb, 'The dummy café takes exactly the crates nobody ordered: what the bakeries can bake minus what the cafés want. ' + (d === tS ? 'It is not all ' + tS + ' crates; the real cafés still get theirs.' : ''), 'bad'); }
        dem.push(d); cols.push('N4*'); c.forEach(function (r) { r.push(0); }); n = dem.length;
        X = c.map(function (r) { return r.map(function () { return 0; }); }); basic = c.map(function (r) { return r.map(function () { return false; }); });
        remS = sup.slice(); remD = dem.slice(); phase = 'nwc';
        api.fb(fb, 'Balanced: ' + tS + ' = ' + tD + ' + ' + d + '. The ' + d + ' crates "delivered" to N4* are crates we simply do not bake, so every N4* route costs 0 € per crate.', 'good'); render();
      };
    } else if (phase === 'nwc') {
      var rem = '<p class="mono" style="font-size:14px">Can still bake: ' + remS.map(function (s, i) { return R(i) + ' ' + s; }).join(' · ') + '<br>Still ordered: ' + remD.map(function (s, j) { return Cn(j) + ' ' + s; }).join(' · ') + '</p>';
      var head = '<h3>Step 2 · North‑West‑Corner rule</h3><p><b>Rule:</b> ignore the costs. Always fill the <b>top‑left</b> cell of what is left with as many crates as possible: min(crates the bakery can still bake, crates the café still needs). Row used up → go down. Column served → go right.</p>';
      if (allocs === 0) {
        task.innerHTML = head + lbl('I DO') + say('<p>Top‑left cell: <b>A1 Altona → café N1</b>. Altona can bake <b>' + remS[0] + '</b> crates, N1 ordered <b>' + remD[0] + '</b>.</p><p>Ship min(' + remS[0] + ', ' + remD[0] + ') = <b>' + Math.min(remS[0], remD[0]) + ' crates</b>. N1 is then fully served, so its column is finished: the next corner is <b>one column to the right</b>, A1 → N2. The price of 2 € per crate played no role.</p>') +
          '<button class="btn" id="ok">Next ▸ place the ' + Math.min(remS[0], remD[0]) + ' crates</button>' + rem;
        task.querySelector('#ok').onclick = function () { cell(0, 0); };
      } else if (allocs === 1) {
        var i1 = ptr[0], j1 = ptr[1];
        task.innerHTML = head + lbl('WE DO') + '<p>The corner is now <b>' + rt(i1, j1) + '</b> (highlighted with a dashed frame). ' + rows[i1] + ' has ' + sup[i1] + ' − ' + (sup[i1] - remS[i1]) + ' = <b>' + remS[i1] + '</b> crates left; café ' + Cn(j1) + ' still needs <b>' + remD[j1] + '</b>.</p>' +
          '<p><b>How many crates go on ' + rt(i1, j1) + '?</b></p>' + numRow('qq', 'x =', 'Ship') + rem;
        onEnter('qq');
        task.querySelector('#ok').onclick = function () {
          var q = val('qq'), want = Math.min(remS[i1], remD[j1]);
          if (q !== want) { api.mistake(); return api.fb(fb, q > want ? 'Too many: ' + (q > remS[i1] ? rows[i1] + ' can only bake ' + remS[i1] + ' more crates.' : 'café ' + Cn(j1) + ' only needs ' + remD[j1] + ' more.') : 'As many as possible: the smaller of ' + remS[i1] + ' (bakery left) and ' + remD[j1] + ' (café still needs).', 'bad'); }
          cell(i1, j1);
        };
      } else {
        task.innerHTML = head + lbl('YOU DO') + '<p><b>Click the cell that receives the next crates.</b> The game fills in min(left to bake, still ordered).</p>' + rem;
      }
    } else if (phase === 'degen') {
      task.innerHTML = '<h3>Both used up at once!</h3><p>' + rows[ptr[0]] + ' has baked its last crate <b>and</b> café ' + Cn(ptr[1]) + ' is fully served by the same shipment. Going down <i>and</i> right would skip a cell.</p>' +
        '<p>MODI later needs exactly m + n − 1 = ' + m + ' + ' + n + ' − 1 = <b>' + (m + n - 1) + '</b> used (basic) cells: one equation per used route to find the ' + (m + n) + ' hidden prices (one of them fixed). <b>What does the standard rule say?</b></p><div class="opts">' +
        '<button class="opt" data-d="right">Move right and place a 0 in that cell, then continue down</button><button class="opt" data-d="down">Move down and place a 0 in that cell, then continue right</button><button class="opt" data-d="diag">Jump diagonally to the next cell, with no extra entry</button></div>';
      task.querySelectorAll('[data-d]').forEach(function (b) { b.onclick = function () { degen(b.dataset.d); }; });
    } else if (phase === 'fix0') { // cfg.start with too few positive cells: the player supplies the degenerate 0
      var nb = 0; basic.forEach(function (r) { r.forEach(function (b) { if (b) nb++; }); });
      task.innerHTML = '<h3>Count the used routes first</h3><p>This start plan ships crates on <b>' + nb + '</b> routes (yellow). MODI writes one equation u<sub>i</sub> + v<sub>j</sub> = c<sub>ij</sub> per used route and fixes v₁ = 0. Enough equations for every hidden price?</p>' +
        (fixN ? '<p>' + nb + ' yellow cells, but ' + (m + n - 1) + ' are needed. <b>Click the empty cell that gets the missing 0 crates.</b> It must link the yellow cells into one connected group: a cell whose row and column are already linked through yellow cells would close a loop and add nothing.</p>' :
          '<p><b>How many used (basic) cells must a plan with m = ' + m + ' bakeries and n = ' + n + ' cafés have?</b></p>' + numRow('nb', 'm + n − 1 =', 'Check'));
      if (!fixN) {
        onEnter('nb');
        task.querySelector('#ok').onclick = function () {
          if (val('nb') !== m + n - 1) { api.mistake(); return api.fb(fb, 'There are m + n = ' + (m + n) + ' hidden prices (one per bakery, one per café) and one is fixed at v₁ = 0. Each used route gives one equation. How many equations are needed?', 'bad'); }
          fixN = true; api.fb(fb, m + ' + ' + n + ' − 1 = <b>' + (m + n - 1) + '</b>. The plan shows only ' + nb + ': one basic cell holds <b>0 crates</b> and was never written down.', 'good'); render();
        };
      }
    } else if (phase === 'cost0' || phase === 'costN') {
      var terms = [];
      for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) if (basic[i][j]) terms.push(X[i][j] + '×' + c[i][j]);
      task.innerHTML = '<h3>' + (phase === 'cost0' ? 'Start plan complete: what does it cost?' : 'Crates shifted: what does the new plan cost?') + '</h3>' +
        '<p>Total cost = Σ c<sub>ij</sub>·x<sub>ij</sub>: for every yellow cell, crates × € per crate, then add up.' + (cols.indexOf('N4*') >= 0 ? ' Dummy routes cost 0 €.' : '') + '</p>' +
        (phase === 'costN' ? '<p class="muted" style="color:#40525a">Prediction: the old plan cost ' + prevCost + ' €; each of the Δ = ' + lastD + ' crates saves f = ' + lastF + ' €.</p>' : '') +
        numRow('cs', 'Total (€ per morning) =', 'Check');
      onEnter('cs');
      task.querySelector('#ok').onclick = function () {
        var vv = val('cs');
        if (vv !== cost()) { api.mistake(); return api.fb(fb, 'Not ' + (isNaN(vv) ? 'that' : vv + ' €') + '. Go through the ' + terms.length + ' yellow cells: ' + terms.slice(0, 2).join(' + ') + ' + … (crates × € per crate). Cells with 0 crates or 0 € add nothing.', 'bad'); }
        lastCost = vv; history.push(vv);
        api.fb(fb, phase === 'cost0' ? (cfg.cost0 ? cfg.cost0.replace('%', vv) : 'The NWC start plan costs <b>' + vv + ' € per morning</b>. It is legal (every café gets its order, no bakery over capacity) but it was built blind to prices. Can it be cheaper? MODI will tell.') :
          '<b>' + vv + ' €</b> = ' + prevCost + ' − ' + lastF + ' × ' + lastD + '. Exactly the predicted saving: f really is the € saved per crate moved.', 'good');
        phase = 'pot'; u = []; v = []; startPot(); render();
      };
    } else if (phase === 'pot') {
      var expl = '<details' + op + '><summary>What are hidden prices?</summary><p>Give every bakery a number u<sub>i</sub> and every café a number v<sub>j</sub>, chosen so that <b>for every used route, u<sub>i</sub> + v<sub>j</sub> = its cost</b> c<sub>ij</sub> in € per crate. Think of u and v as the plan\'s internal "price split" of each route between the bakery end and the café end.</p><p>One price can be chosen freely (only sums matter), so the standard method fixes <b>v<sub>1</sub> = 0</b>. Then each used route gives the next price: u = c − v, or v = c − u.</p></details>';
      var done = potStep >= order.length;
      var head2 = '<h3>Step 3 · Hidden prices u, v (iteration ' + (iter + 1) + ')</h3>';
      if (iter === 0 && potStep < doN) {
        var o = order[potStep], other = o.k === 'u' ? 'v' + sub(o.j) + ' = ' + known.v[o.j] : 'u' + sub(o.i) + ' = ' + known.u[o.i];
        task.innerHTML = head2 + lbl('I DO') + say((potStep === 0 ? '<p>Start: <b>v₁ = 0</b> (fixed).</p>' : '') + '<p>Route <b>' + rt(o.i, o.j) + '</b> is used (yellow) and costs <b>' + c[o.i][o.j] + ' €</b> per crate, and ' + other + '. So ' +
          (o.k === 'u' ? 'u' + sub(o.i) + ' + ' + sg(known.v[o.j]) + ' = ' + c[o.i][o.j] + ' → <b>u' + sub(o.i) + ' = ' + c[o.i][o.j] + ' − ' + sg(known.v[o.j]) + ' = ' + o.val + '</b>.' : sg(known.u[o.i]) + ' + v' + sub(o.j) + ' = ' + c[o.i][o.j] + ' → <b>v' + sub(o.j) + ' = ' + c[o.i][o.j] + ' − ' + sg(known.u[o.i]) + ' = ' + o.val + '</b>.') + '</p>') +
          '<button class="btn" id="ok">Next ▸ write ' + o.k + sub(o.x) + ' = ' + o.val + ' into the table</button>';
        task.querySelector('#ok').onclick = function () { known[o.k][o.x] = o.val; potStep++; api.fb(fb, '', ''); render(); };
      } else if (iter === 0 && potStep === doN && !done) {
        var g = order[doN], gv = g.k === 'u' ? known.v[g.j] : known.u[g.i], nm = g.k + sub(g.x), on = g.k === 'u' ? 'v' + sub(g.j) : 'u' + sub(g.i);
        task.innerHTML = head2 + lbl('WE DO') + '<p>Next used route: <b>' + rt(g.i, g.j) + '</b>, cost <b>' + c[g.i][g.j] + ' €</b> per crate. We know ' + on + ' = ' + gv + '.</p><p>' +
          (g.k === 'u' ? nm + ' + ' + sg(gv) : sg(gv) + ' + ' + nm) + ' = ' + c[g.i][g.j] + '. <b>What is ' + nm + '?</b></p>' + numRow('gp', nm + ' =', 'Check');
        onEnter('gp');
        task.querySelector('#ok').onclick = function () {
          var x = val('gp');
          if (x !== g.val) { api.mistake(); return api.fb(fb, 'Check: ' + (isNaN(x) ? '?' : x) + ' + ' + sg(gv) + ' = ' + (isNaN(x) ? '?' : x + gv) + ', but the route costs ' + c[g.i][g.j] + ' €. ' + nm + ' = ' + c[g.i][g.j] + ' − ' + sg(gv) + '.', 'bad'); }
          known[g.k][g.x] = g.val; potStep++; api.fb(fb, 'Right: ' + nm + ' = ' + c[g.i][g.j] + ' − ' + sg(gv) + ' = ' + g.val + '. Now finish the rest yourself.', 'good'); render();
        };
      } else {
        task.innerHTML = head2 + lbl(iter === 0 ? 'YOU DO' : 'ON YOUR OWN') + '<p>Type the missing u and v into the table headers. For every <b>yellow</b> cell, u<sub>i</sub> + v<sub>j</sub> must equal its € per crate. Work outwards from the prices you know. ' + (iter > 0 ? 'Start again from v₁ = 0: the plan changed, so the prices change.' : '') + '</p><button class="btn" id="ok">Check hidden prices</button>';
        task.querySelector('#ok').onclick = function () {
          var U = [], Vv = [];
          tb.querySelectorAll('[data-u]').forEach(function (e) { U[+e.dataset.u] = parseFloat(String(e.value).replace(/[−–]/g, '-')); });
          tb.querySelectorAll('[data-v]').forEach(function (e) { Vv[+e.dataset.v] = parseFloat(String(e.value).replace(/[−–]/g, '-')); });
          var bad = [];
          for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) if (basic[i][j] && U[i] + Vv[j] !== c[i][j]) bad.push(rt(i, j) + ' (costs ' + c[i][j] + ' €, but u + v = ' + (isNaN(U[i] + Vv[j]) ? '?' : U[i] + Vv[j]) + ')');
          if (bad.length) { api.mistake(); return api.fb(fb, 'These used routes do not add up: ' + bad.join(', ') + '. Work outwards from v₁ = 0: a yellow cell in column ' + Cn(0) + ' gives that row\'s u, then that row\'s yellow cells give more v. Negative prices are fine.', 'bad'); }
          u = U; v = Vv; phase = 'eval'; evalStep = iter === 0 ? (doN < 0 ? 2 : doN === 0 ? 1 : 0) : 2; shownF = evalStep === 2 ? { all: true } : {};
          var cand = []; for (var i2 = 0; i2 < m; i2++) for (var j2 = 0; j2 < n; j2++) if (!basic[i2][j2]) cand.push([i2, j2]);
          var mx = maxF(); fGuide = mx.f > 0 ? [mx.i, mx.j] : cand[0]; fDemo = cand.filter(function (p) { return !(p[0] === fGuide[0] && p[1] === fGuide[1]); })[0];
          api.fb(fb, 'All hidden prices consistent: every used route\'s cost is split exactly into u + v.', 'good'); render();
        };
      }
      task.insertAdjacentHTML('beforeend', expl);
    } else if (phase === 'eval') {
      var head3 = '<h3>Step 4 · Savings f of the unused routes</h3>', expl3 = '<details' + op + '><summary>What does f mean?</summary><p>For an unused route, u<sub>i</sub> + v<sub>j</sub> is what that route <i>would</i> cost by the plan\'s hidden prices. Compare with what it really costs:</p><p class="mono"><b>f = u<sub>i</sub> + v<sub>j</sub> − c<sub>ij</sub></b></p><p>f &gt; 0: the route is cheaper than the plan "expects", so <b>each crate sent there saves f €</b>. f &lt; 0: each crate would add |f| €. Used routes always have f = 0.</p></details>';
      if (evalStep === 0) {
        var a = fDemo[0], b2 = fDemo[1], fv = f(a, b2); shownF[a + ',' + b2] = true;
        task.innerHTML = head3 + lbl('I DO') + say('<p>Route <b>' + rt(a, b2) + '</b> is unused. By the hidden prices it would cost u' + sub(a) + ' + v' + sub(b2) + ' = ' + u[a] + ' + ' + sg(v[b2]) + ' = <b>' + (u[a] + v[b2]) + ' €</b>. It really costs <b>' + c[a][b2] + ' €</b> per crate.</p><p>f = ' + (u[a] + v[b2]) + ' − ' + c[a][b2] + ' = <b>' + fv + '</b>. ' + (fv > 0 ? 'Each crate sent there would save ' + fv + ' €.' : fv === 0 ? 'Using it would neither save nor cost anything.' : 'Each crate sent there would make the bill ' + (-fv) + ' € higher. Not this one.') + '</p>') +
          '<button class="btn" id="ok">Next ▸</button>';
        task.querySelector('#ok').onclick = function () { evalStep = 1; api.fb(fb, '', ''); render(); };
      } else if (evalStep === 1) {
        var a1 = fGuide[0], b1 = fGuide[1];
        task.innerHTML = head3 + lbl('WE DO') + '<p>Route <b>' + rt(a1, b1) + '</b>: u' + sub(a1) + ' = ' + u[a1] + ', v' + sub(b1) + ' = ' + v[b1] + ', real cost ' + c[a1][b1] + ' € per crate.</p><p><b>f = u + v − c = ?</b></p>' + numRow('fg', 'f =', 'Check');
        onEnter('fg');
        task.querySelector('#ok').onclick = function () {
          var x = val('fg'), w = f(a1, b1);
          if (x !== w) { api.mistake(); return api.fb(fb, (x === -w ? 'Sign flipped: the standard method uses f = u + v − c (positive = saving), not c − u − v. ' : '') + 'By hidden prices: ' + u[a1] + ' + ' + sg(v[b1]) + ' = ' + (u[a1] + v[b1]) + ' €. Real cost: ' + c[a1][b1] + ' €.', 'bad'); }
          shownF = { all: true }; evalStep = 2;
          api.fb(fb, 'f = ' + (u[a1] + v[b1]) + ' − ' + c[a1][b1] + ' = <b>' + w + '</b>. ' + (w > 0 ? 'Every crate moved onto ' + rt(a1, b1) + ' saves ' + w + ' €. ' : '') + 'All other f values are now shown in the empty cells.', 'good'); render();
        };
      } else {
        task.innerHTML = head3 + lbl(iter === 0 ? 'YOU DO' : 'READ') + '<p>Every unused route shows its f (bottom‑left). <b>Click the route that should enter the plan</b> (standard rule: the <b>largest</b> positive f), or declare the plan optimal if no f is positive.</p><button class="btn" id="opt">All f ≤ 0: optimal!</button>';
        task.querySelector('#opt').onclick = function () {
          var mx = maxF();
          if (mx.f > 0) { api.mistake(); return api.fb(fb, 'Not yet: route ' + rt(mx.i, mx.j) + ' has f = +' + mx.f + ', so every crate moved there saves ' + mx.f + ' €.', 'bad'); }
          phase = 'done'; api.fb(fb, 'Every f ≤ 0: no unused route can save a single euro. <b>Optimal at ' + cost() + ' € per morning.</b>', 'good'); render();
        };
      }
      task.insertAdjacentHTML('beforeend', expl3);
    } else if (phase === 'cyc') {
      task.innerHTML = '<h3>Step 5 · Zig‑zag path</h3><p>We push Δ crates onto the new route <b>' + rt(ent[0], ent[1]) + '</b> (+Δ). <b>Click the yellow cells that form the closed loop</b>, then confirm.</p>' +
        '<button class="btn" id="ok">Confirm path</button>' +
        '<details' + op + '><summary>Why alternate + and −?</summary><p>If ' + rt(ent[0], ent[1]) + ' gets +Δ crates, café ' + Cn(ent[1]) + ' receives Δ too many. So a used route in <b>its column</b> must lose Δ (−Δ). That bakery now bakes Δ fewer, so a used route in <b>its row</b> gains Δ (+Δ)… and so on, until the loop returns to ' + R(ent[0]) + '\'s row.</p><p>Each row and column on the loop has one + and one −, so <b>every bakery still bakes the same and every café still gets its order</b>. The loop turns only at used (yellow) cells.</p></details>';
      task.querySelector('#ok').onclick = function () {
        var want = cycle(ent[0], ent[1]), got = Object.keys(sel);
        var same = got.length === want.length && want.every(function (p) { return sel[p[0] + ',' + p[1]]; });
        if (!same) { api.mistake(); return api.fb(fb, 'That is not the closed loop. It uses exactly ' + want.length + ' yellow cells; every row and column on the loop contains exactly two loop cells (the +Δ cell counts). Start in column ' + Cn(ent[1]) + ' with a yellow cell, then turn along its row.', 'bad'); }
        path = want; phase = 'delta';
        api.fb(fb, 'Loop found: ' + rt(ent[0], ent[1]) + ' +Δ → ' + path.map(function (p, k) { return rt(p[0], p[1]) + (k % 2 === 0 ? ' −Δ' : ' +Δ'); }).join(' → ') + '. Red = loses Δ crates, green = gains Δ.', 'good'); render();
      };
    } else if (phase === 'delta') {
      var minus = path.filter(function (_, k) { return k % 2 === 0; });
      task.innerHTML = '<h3>Step 6 · How many crates can we shift?</h3><p>The red (−Δ) routes each lose Δ crates: ' + minus.map(function (p) { return rt(p[0], p[1]) + ' has ' + X[p[0]][p[1]]; }).join(', ') + '. No route can ship fewer than 0 crates, so <b>Δ = the smallest of these</b>. That route drops out of the plan. (If a red cell holds a degenerate 0, Δ = 0 is the honest answer.)</p>' +
        numRow('dl', 'Δ =', 'Shift Δ crates');
      onEnter('dl');
      task.querySelector('#ok').onclick = function () {
        var d = Math.min.apply(null, minus.map(function (p) { return X[p[0]][p[1]]; })), vv = val('dl');
        if (vv !== d) { api.mistake(); return api.fb(fb, vv > d ? 'Too many: some red route would ship a negative number of crates. Take the minimum over the red cells only.' + (d === 0 ? ' A red cell holding 0 crates (a degenerate basic cell) allows Δ = 0.' : '') : 'We want to shift as many crates as possible (each saves ' + f(ent[0], ent[1]) + ' €). Take the minimum over the red cells, not over all cells.', 'bad'); }
        lastF = f(ent[0], ent[1]); lastD = d; prevCost = cost();
        X[ent[0]][ent[1]] = d; basic[ent[0]][ent[1]] = true;
        path.forEach(function (p, k) { X[p[0]][p[1]] += k % 2 === 0 ? -d : d; });
        var leave = minus.find(function (p) { return X[p[0]][p[1]] === 0; }); basic[leave[0]][leave[1]] = false;
        var e0 = ent; ent = null; path = []; sel = {}; iter++; u = []; v = [];
        if (d === 0) { // degenerate pivot: no crate moves, only the basis changes
          degenSteps++; lastCost = prevCost; history.push(prevCost + ' (degenerate)');
          api.fb(fb, '<b>Degenerate step.</b> A −Δ cell (' + rt(leave[0], leave[1]) + ') already held 0 crates, so Δ = 0: <b>no crate moves</b> and the cost stays <b>' + prevCost + ' €</b>, so nothing is saved this time. Only the basis changes: the 0 moves from ' + rt(leave[0], leave[1]) + ' to ' + rt(e0[0], e0[1]) + ', which gives new hidden prices u, v. Carry on with them.', 'good');
          phase = 'pot'; startPot(); render(); return;
        }
        phase = 'costN';
        api.fb(fb, 'Shifted Δ = ' + d + ' crates: ' + rt(e0[0], e0[1]) + ' now carries ' + d + ', and ' + rt(leave[0], leave[1]) + ' drops to 0 and leaves the plan. Every café still gets its order.', 'good'); render();
      };
    } else {
      var ref = R0.ref || [460, 440, 430], same = history.join() === ref.join(), plan = [];
      var greedy = R0.extra !== undefined ? R0.extra : '<details' + op + '><summary>The other start: Greedy (cheapest cell first)</summary><p><b>Rule:</b> instead of the top‑left corner, always fill the <b>cheapest</b> cell still open with as many crates as possible. Leave the 0‑€ dummy column N4* until last, otherwise Greedy would "ship" the cheapest crates to nobody first.</p>' +
        '<p class="mono" style="font-size:14px">A1→N1 (2 €): 10 · A1→N2 (3 €): 30 · A2→N3 (3 €): 70 · A3→N2 (6 €): 20 · then N4*: A2 20, A3 30<br>cost = 10×2 + 30×3 + 70×3 + 20×6 = 20 + 90 + 210 + 120 = <b>440 €</b></p>' +
        '<p>6 = m + n − 1 basic cells, so MODI can start from it. Greedy (440 €) starts closer to the optimum than NWC (460 €); MODI decides in both cases, and from 440 € one more shift reaches 430 €.</p></details>';
      for (var i3 = 0; i3 < m; i3++) for (var j3 = 0; j3 < n; j3++) if (basic[i3][j3] && X[i3][j3] > 0) plan.push(rt(i3, j3) + ' ' + X[i3][j3] + (cols[j3] === 'N4*' ? ' (not baked)' : ''));
      task.innerHTML = '<h3>Recap · optimal plan: ' + cost() + ' € per morning</h3><button class="btn" id="nx">' + (R0.btn || 'Send the plan to the bakeries ▸') + '</button><ul class="recap">' +
        '<li><b>What we computed:</b> the cheapest delivery plan. Costs ' + history.join(' → ') + ' €' + (same ? '' : (R0.refTxt !== undefined ? R0.refTxt : ' (the textbook run, with the 0 placed to the right, goes 460 → 440 → 430 €)')) + '.' + (degenSteps ? ' ' + degenSteps + ' of your steps ' + (degenSteps > 1 ? 'were' : 'was') + ' <b>degenerate</b> (Δ = 0): only the basis changed, the cost did not. That is legal and normal; MODI just needs another round.' : '') + ' Plan: ' + plan.join(', ') + '.' + (cols.indexOf('N4*') >= 0 ? ' The crates "sent" to N4* are spare oven capacity.' : '') + '</li>' +
        '<li><b>Why it works:</b> f is exactly the € saved per crate moved around a loop. When no unused route has f &gt; 0, no shift can save money, so the plan is optimal.</li>' +
        '<li><b>Typical exercise:</b> ' + (R0.drill || 'balance with a dummy (cost 0), NWC or Greedy start and its cost (see below), u and v with v<sub>1</sub> = 0, all f = u + v − c, the zig‑zag path, Δ, the leaving cell and the new cost.') + '</li>' +
        '<li><b>Classic pitfall:</b> ' + (R0.pit || 'the degenerate 0. When a row and a column run out together, the NWC must still place a basic cell holding 0 crates; without it there are fewer than m + n − 1 = ' + (m + n - 1) + ' basic cells and the hidden prices cannot be computed. Also: f &gt; 0 means improving only with f = u + v − c.') + '</li></ul>' +
        greedy;
      task.querySelector('#nx').onclick = api.done;
    }
    table();
    if (phase === 'nwc' && allocs > 0) { var cur = tb.querySelector('[data-i="' + ptr[0] + '"][data-j="' + ptr[1] + '"]'); if (cur && allocs === 1) cur.style.outline = '3px dashed #1d4e5a'; }
    if (api.focus) api.focus(task.querySelector('input,button') || task);
  }
  function startPot() {
    var p = potentials(); order = p.order; potStep = 0; known = { u: {}, v: { 0: 0 } };
    if (iter > 0) potStep = order.length; // later iterations: on your own
  }
  function maxF() { var best = { f: -Infinity }; for (var i = 0; i < m; i++) for (var j = 0; j < n; j++) if (!basic[i][j] && f(i, j) > best.f) best = { f: f(i, j), i: i, j: j }; return best; }
  function cell(i, j) {
    if (phase === 'nwc') {
      if (i !== ptr[0] || j !== ptr[1]) { api.mistake(); return api.fb(fb, 'The NWC rule ignores the € per crate and always takes the top‑left cell of what is left: ' + rt(ptr[0], ptr[1]) + '. Rows that are used up and columns that are served are skipped.', 'bad'); }
      if (allocs === 1 && val('qq') !== Math.min(remS[i], remD[j])) return api.fb(fb, 'Right cell. Now type how many crates go there.', '');
      var q = Math.min(remS[i], remD[j]); X[i][j] = q; basic[i][j] = true; remS[i] -= q; remD[j] -= q; allocs++;
      var msg = '<b>' + q + ' crates</b> ' + rows[i] + ' → café ' + Cn(j) + (cols[j] === 'N4*' ? ' (the dummy: crates not baked)' : '') + '. ';
      if (i === m - 1 && j === n - 1) { phase = 'cost0'; msg += 'All bakeries used up, all orders served: the start plan is complete.'; }
      else if (remS[i] === 0 && remD[j] === 0) { phase = 'degen'; msg += R(i) + ' is used up and ' + Cn(j) + ' is served at the same time.'; }
      else if (remS[i] === 0) { ptr = [i + 1, j]; msg += R(i) + ' has baked all ' + sup[i] + ' crates → go down. Café ' + Cn(j) + ' still needs ' + remD[j] + '.'; }
      else { ptr = [i, j + 1]; msg += 'Café ' + Cn(j) + ' has all ' + dem[j] + ' crates → go right. ' + R(i) + ' can still bake ' + remS[i] + '.'; }
      api.fb(fb, msg, 'good');
      render();
    } else if (phase === 'fix0') {
      if (!fixN) return api.fb(fb, 'First type how many used cells MODI needs.', '');
      if (basic[i][j]) return api.fb(fb, rt(i, j) + ' is already used. The missing 0 goes into an empty cell.', 'bad');
      var loop = cycle(i, j);
      if (loop.length) { api.mistake(); return api.fb(fb, 'A 0 on ' + rt(i, j) + ' closes a loop with ' + loop.map(function (p) { return rt(p[0], p[1]); }).join(', ') + ': its equation repeats what those routes already say, and the other group of hidden prices still has no link to v₁ = 0. Pick a cell that joins the two groups.', 'bad'); }
      basic[i][j] = true; X[i][j] = 0; phase = 'cost0';
      api.fb(fb, rt(i, j) + ' is now a basic cell with <b>0 crates</b>: nothing drives there, but its equation links every bakery and café to v₁ = 0. ' + (m + n - 1) + ' basic cells: MODI can start.', 'good'); render();
    } else if (phase === 'eval') {
      if (evalStep < 2) return api.fb(fb, 'First finish the worked step above.', '');
      if (basic[i][j]) return api.fb(fb, 'This route is already used: u + v = c there, so f = 0 by construction. Pick an empty cell.', 'bad');
      var mx = maxF();
      if (mx.f <= 0) { api.mistake(); return api.fb(fb, 'f = ' + f(i, j) + ' here: sending crates on ' + rt(i, j) + ' would ' + (f(i, j) < 0 ? 'add ' + (-f(i, j)) + ' € each' : 'save nothing') + '. No route has f > 0, so nothing can improve the plan.', 'bad'); }
      if (f(i, j) !== mx.f) { api.mistake(); return api.fb(fb, 'f = ' + f(i, j) + ' here' + (f(i, j) > 0 ? ' (saves ' + f(i, j) + ' € per crate)' : (f(i, j) < 0 ? ' (each crate would cost ' + (-f(i, j)) + ' € more)' : '')) + '. The standard rule takes the <b>largest</b> f: +' + mx.f + '.', 'bad'); }
      ent = [i, j]; sel = {}; phase = 'cyc'; api.fb(fb, 'Entering route ' + rt(i, j) + ' with f = +' + mx.f + ': every crate moved there saves ' + mx.f + ' €, if any crate can be moved (the loop decides). Now: how do we move crates without breaking any order?', 'good'); render();
    } else if (phase === 'cyc') {
      if (ent[0] === i && ent[1] === j) return api.fb(fb, 'That is the entering cell (+Δ); it is already on the loop. Click the yellow cells.', '');
      if (!basic[i][j]) return api.fb(fb, 'A zig‑zag path turns only at used (yellow) cells: an unused route has no crates to take away or add to safely.', 'bad');
      var k = i + ',' + j; if (sel[k]) delete sel[k]; else sel[k] = true; api.fb(fb, '', ''); render();
    }
  }
  function degen(dir) {
    if (dir === 'diag') { api.mistake(); return api.fb(fb, 'Then the plan would have only m + n − 2 = ' + (m + n - 2) + ' used cells, one equation short: the hidden prices could not all be computed. Place a 0 in a neighbouring cell.', 'bad'); }
    var i = ptr[0], j = ptr[1];
    if (dir === 'right') { basic[i][j + 1] = true; X[i][j + 1] = 0; ptr = [i + 1, j + 1]; } else { basic[i + 1][j] = true; X[i + 1][j] = 0; ptr = [i + 1, j + 1]; }
    api.fb(fb, 'A degenerate basic cell: ' + (dir === 'right' ? rt(i, j + 1) : rt(i + 1, j)) + ' holds <b>0 crates</b>. Nothing is shipped there, but it belongs to the plan, so there will be m + n − 1 = ' + (m + n - 1) + ' basic cells.', 'good');
    phase = ptr[0] >= m || ptr[1] >= n ? 'cost0' : 'nwc'; render();
  }
  root.querySelector('#hint').onclick = function () {
    api.hint();
    if (phase === 'pot') { // reveal one equation per hint, keep what the player typed
      var typed = {}; tb.querySelectorAll('[data-u],[data-v]').forEach(function (e) { typed[e.dataset.u !== undefined ? 'u' + e.dataset.u : 'v' + e.dataset.v] = e.value; });
      var nxt = order.filter(function (o) { return known[o.k][o.x] === undefined; })[0];
      if (!nxt) return api.fb(fb, 'All hidden prices are already given. Press Check.', '');
      var oth = nxt.k === 'u' ? 'v' + sub(nxt.j) + ' = ' + known.v[nxt.j] : 'u' + sub(nxt.i) + ' = ' + known.u[nxt.i];
      if ((nxt.k === 'u' ? known.v[nxt.j] : known.u[nxt.i]) === undefined) { var pp = potentials(); oth = nxt.k === 'u' ? 'v' + sub(nxt.j) + ' = ' + pp.v[nxt.j] : 'u' + sub(nxt.i) + ' = ' + pp.u[nxt.i]; }
      known[nxt.k][nxt.x] = nxt.val; potStep = order.length; render();
      tb.querySelectorAll('[data-u],[data-v]').forEach(function (e) { var k = e.dataset.u !== undefined ? 'u' + e.dataset.u : 'v' + e.dataset.v; if (!e.readOnly && typed[k] !== undefined) e.value = typed[k]; });
      return api.fb(fb, 'One equation: route ' + rt(nxt.i, nxt.j) + ' is used and costs ' + c[nxt.i][nxt.j] + ' €, and ' + oth + '. So <b>' + nxt.k + sub(nxt.x) + ' = ' + nxt.val + '</b> (now filled in). Carry on from there.', '');
    }
    var msg = { fix0: fixN ? 'Find the two groups of yellow cells that are linked by shared rows and columns. The 0 goes in an empty cell with its row in one group and its column in the other.' : 'm + n − 1 = ' + m + ' + ' + n + ' − 1.', balance: 'Σa − Σd = ' + tS + ' − ' + tD + ' crates.', nwc: 'Current corner: ' + rt(ptr[0], ptr[1]) + ' (row ' + (ptr[0] + 1) + ', column ' + (ptr[1] + 1) + '). Quantity = min(' + (remS ? remS[ptr[0]] : '') + ', ' + (remD ? remD[ptr[1]] : '') + ').', degen: 'The basis needs m + n − 1 cells; the standard method places a 0 either right or down.', cost0: 'Cost = Σ crates × € per crate over the yellow cells.', costN: 'Shortcut: new cost = old cost − f × Δ = ' + prevCost + ' − ' + lastF + ' × ' + lastD + '.',
      eval: 'f = u + v − c. Find the largest positive f.', cyc: 'Start at the +Δ cell, go along its column to a yellow cell, then along that row to another yellow cell, and so on until you are back in the starting row.', delta: 'Minimum crate count among the red cells.' }[phase];
    api.fb(fb, msg || '', '');
  };
  render();
};
