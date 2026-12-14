/* Field Ops: graphical LP: half-planes → feasible region → predict the corner → iso-revenue line → corner.
   Plus shadow-price deals (typed: € per extra unit) and Vane's constraint. Every number carries its unit. */
G.lpData = {
  pallets: { vars: ['x₁', 'x₂'], c: [20, 30], X: 10, Y: 6, unit: '€',
    xlab: 'x₁ = light pallets (offer 1: 1 t, €20 each)', ylab: 'x₂ = heavy pallets (offer 2: 3 t, €30 each)',
    xshort: 'x₁ light pallets', yshort: 'x₂ heavy pallets',
    load: function (x) { return x[0] + ' light + ' + x[1] + ' heavy pallet' + (x[0] + x[1] === 1 ? '' : 's'); },
    cons: [{ a: [1, 1], b: 5, name: 'pallet spaces', col: '#1d4e5a', u: 'spaces', per: 'pallet space', short: 'spaces' },
      { a: [1, 3], b: 9, name: 'tonnes', col: '#b88317', u: 't', per: 'tonne', short: 't' }],
    vane: { a: [0, 1], b: 1, name: 'Vane\'s crane', col: '#d2452f', u: 'heavy pallet', per: 'extra heavy‑pallet lift', short: 'crane' } }
};
G.modes.lpgraph = function (root, cfg, api) {
  var D = G.lpData[cfg.id], sab = cfg.phase === 'sabotage', UI = Content.ui;
  var cons = D.cons.map(function (k) { return { a: k.a, b: k.b, name: k.name, col: k.col, u: k.u, per: k.per, short: k.short, drawn: sab }; });
  if (sab) cons.push({ a: D.vane.a, b: D.vane.b, name: D.vane.name, col: D.vane.col, u: D.vane.u, per: D.vane.per, short: D.vane.short, drawn: false });
  function lin(a) { var t = []; if (a[0]) t.push((a[0] === 1 ? '' : a[0]) + 'x₁'); if (a[1]) t.push((a[1] === 1 ? '' : a[1]) + 'x₂'); return t.join(' + '); }
  var phase = 'draw', z = 0, deals = 0, best = null, baseOpt = null, pred = null, dealStep = 'type';
  var pad = function (s, n) { while (s.length < n) s += ' '; return s; };
  var model = pad('max F = ' + lin(D.c), 22) + '(revenue in €)\n' +
    cons.map(function (k) { return pad(lin(k.a) + ' ≤ ' + k.b, 22) + '(' + k.name + ')'; }).join('\n') + '\n' + pad('x₁, x₂ ≥ 0', 22) + '(pallets)';

  var legend = '<div class="cx-legend"><span><span class="cx-sw" style="background:#5cc8c0;border-radius:2px"></span>shaded = feasible: every load here fits</span>' +
    cons.map(function (k) { return '<span><span class="cx-sw" style="background:' + k.col + ';border-radius:2px;height:5px"></span>' + lin(k.a) + ' ≤ ' + k.b + ' ' + k.u + '</span>'; }).join('') +
    '<span><span class="cx-sw" style="background:#d2452f;border-radius:2px;height:4px;border-style:dotted"></span>revenue line: loads earning the same €F</span>' +
    '<span><span class="cx-sw" style="background:#fff"></span>corner</span><span><span class="cx-sw" style="background:#e0a526"></span>optimum</span>' +
    '<span style="white-space:normal">Axes count pallets: ' + D.xlab + '; ' + D.ylab + '.</span></div>';

  if (matchMedia('(max-width:760px)').matches) legend = '<details style="background:#fffdf7;padding:4px 12px"><summary>Legend</summary>' + legend + '</details>'; // narrow: the step prompt follows the graph
  root.innerHTML = '<div class="fig" id="lpf" style="display:flex;flex-direction:column;min-height:520px"><svg style="position:relative;inset:auto;flex:1 1 auto;width:100%;min-height:380px"></svg>' + legend + '</div>' +
    '<div class="panel"><span class="tag">' + (sab ? 'Threat level T2 · Sabotage' : 'Field Ops · Graphical method') + '</span>' +
    '<h2>' + (sab ? 'Redraw the region' : 'Find the best load') + '</h2>' +
    '<div id="task"></div><div class="fb" id="fb"></div><div class="row" style="margin:10px 0 14px"><button class="btn small ghost" id="hint">Hint (−€40)</button></div>' +
    UI.brief(sab ? 'lp-sab' : 'lp-base', sab ? {
      q: 'Vane allows at most one heavy pallet (x₂ ≤ 1). What is the best load now, and how many € does that cost us?',
      idea: 'A new constraint is one more half‑plane. It can only shrink the region, so the optimum can only stay or get worse.',
      steps: ['Shade the feasible side of the new line x₂ = 1.', 'Predict the new best corner.', 'Slide the revenue line and click the corner where it leaves the region.', 'Type the cost of the sabotage in €.']
    } : {
      q: 'How many light (x₁) and heavy (x₂) pallets should go on the truck to earn the most €, with only 5 spaces and 9 t?',
      idea: 'Each limit cuts the plane in half. The loads that respect all limits form a region, and a straight revenue line always leaves that region last at a corner.',
      steps: ['Shade the feasible side of each limit (spaces, then tonnes).', 'Predict which corner earns the most.', 'Slide the revenue line outwards and click the last corner it touches.', 'Use shadow prices (€ per extra unit) to judge Vane\'s rental offers.']
    }) +
    '<pre class="mono" style="background:#fff;border:2px solid #1b1b1e;padding:10px;border-radius:6px;overflow-x:auto;margin:0 0 6px;font-size:14px">' + model + '</pre>' +
    '<p class="muted" style="font-size:14px;margin:0 0 8px">x₁ = light pallets (1 t, €20 each) · x₂ = heavy pallets (3 t, €30 each)</p>' +
    UI.howto('lp-graph', 'How to read the graph', '<ul>' +
      '<li>Each point (x₁, x₂) is a <b>load plan</b>: x₁ light pallets and x₂ heavy pallets. The axes count pallets.</li>' +
      '<li>A line such as x₁ + x₂ = 5 is where a limit is used <b>exactly</b> (all 5 spaces full). One side keeps the limit; the other breaks it.</li>' +
      '<li>The <b>shaded region</b> = loads that respect every limit at once: the feasible region.</li>' +
      '<li><b>Corners</b> = points where two limits (or an axis) meet.</li>' +
      '<li>The <b>red dotted line</b> joins all loads with the same revenue F in €. Moving it up and right raises F.</li></ul>') + '</div>';
  if (!document.getElementById('cx-lp-style')) { var st = document.createElement('style'); st.id = 'cx-lp-style'; st.textContent = '@media(min-width:761px){#lpf{position:sticky;top:12px;align-self:start;height:calc(100vh - 100px)}}@media(max-width:760px){#lpf{min-height:0!important}}'; document.head.appendChild(st); }
  var svg = root.querySelector('svg'), task = root.querySelector('#task'), fb = root.querySelector('#fb'), M = {};

  function clip(poly, a, b) {
    var out = [];
    for (var i = 0; i < poly.length; i++) {
      var P = poly[i], Q = poly[(i + 1) % poly.length], fp = a[0] * P[0] + a[1] * P[1] - b, fq = a[0] * Q[0] + a[1] * Q[1] - b;
      if (fp <= 1e-9) out.push(P);
      if ((fp < -1e-9 && fq > 1e-9) || (fp > 1e-9 && fq < -1e-9)) { var t = fp / (fp - fq); out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]); }
    }
    return out;
  }
  function seg(a, b) { // line a·x = b clipped to the box
    var c = [], add = function (x, y) { if (x >= -1e-9 && x <= D.X + 1e-9 && y >= -1e-9 && y <= D.Y + 1e-9 && !c.some(function (q) { return Math.abs(q[0] - x) < 1e-9 && Math.abs(q[1] - y) < 1e-9; })) c.push([x, y]); };
    if (a[1]) { add(0, b / a[1]); add(D.X, (b - a[0] * D.X) / a[1]); }
    if (a[0]) { add(b / a[0], 0); add((b - a[1] * D.Y) / a[0], D.Y); }
    return c.slice(0, 2);
  }
  function region(list) { var p = [[0, 0], [D.X, 0], [D.X, D.Y], [0, D.Y]]; list.forEach(function (k) { p = clip(p, k.a, k.b); }); return p; }
  function fmt(v) { return Math.abs(v - Math.round(v)) < 1e-6 ? String(Math.round(v)) : v.toFixed(2); }
  function corners() {
    var p = region(cons), seen = {}, out = [];
    p.forEach(function (q) { var k = fmt(q[0]) + ',' + fmt(q[1]); if (!seen[k]) { seen[k] = 1; out.push(q); } });
    return out;
  }
  function Fv(x, y) { return D.c[0] * x + D.c[1] * y; }
  function Fcalc(x, y) { return 'F = ' + D.c[0] + '·' + fmt(x) + ' + ' + D.c[1] + '·' + fmt(y) + ' = €' + fmt(Fv(x, y)); }
  function usage(x, y) { return cons.map(function (k) { var u = k.a[0] * x + k.a[1] * y; return fmt(u) + ' of ' + k.b + ' ' + k.u; }).join(', '); }
  function solve(list) { return ORSolver.solveLP({ sense: 'max', c: D.c, A: list.map(function (k) { return k.a; }), ops: list.map(function () { return '<='; }), b: list.map(function (k) { return k.b; }) }); }
  best = solve(cons);
  var base0 = solve(D.cons).obj;
  if (sab) baseOpt = solve(D.cons);
  var showCorners = function () { return phase !== 'draw'; };

  function draw() { if (!svg.clientWidth || !svg.isConnected) return;
    var W = svg.clientWidth, H = svg.clientHeight, narrow = W < 460, l = 50, r = 20, t = 38, bt = 48;
    var sx = function (x) { return l + x / D.X * (W - l - r); }, sy = function (y) { return H - bt - y / D.Y * (H - t - bt); };
    M = { sx: sx, sy: sy, ix: function (px) { return (px - l) / (W - l - r) * D.X; }, iy: function (py) { return (H - bt - py) / (H - t - bt) * D.Y; } };
    var o = '<rect width="' + W + '" height="' + H + '" fill="#efe8da"/>';
    for (var x = 0; x <= D.X; x++) o += '<line x1="' + sx(x) + '" y1="' + sy(0) + '" x2="' + sx(x) + '" y2="' + sy(D.Y) + '" stroke="#ddd3bf"/>' + (!narrow || x % 2 === 0 ? '<text x="' + sx(x) + '" y="' + (sy(0) + 20) + '" text-anchor="middle" font-size="13" fill="#6b7a80">' + x + '</text>' : '');
    for (var y = 0; y <= D.Y; y++) o += '<line x1="' + sx(0) + '" y1="' + sy(y) + '" x2="' + sx(D.X) + '" y2="' + sy(y) + '" stroke="#ddd3bf"/><text x="' + (sx(0) - 12) + '" y="' + (sy(y) + 5) + '" text-anchor="end" font-size="13" fill="#6b7a80">' + y + '</text>';
    o += '<line x1="' + sx(0) + '" y1="' + sy(0) + '" x2="' + sx(D.X) + '" y2="' + sy(0) + '" stroke="#1b1b1e" stroke-width="2"/><line x1="' + sx(0) + '" y1="' + sy(0) + '" x2="' + sx(0) + '" y2="' + sy(D.Y) + '" stroke="#1b1b1e" stroke-width="2"/>';
    o += '<text x="' + sx(D.X) + '" y="' + (H - 6) + '" text-anchor="end" font-size="14" font-weight="600" fill="#1b1b1e">' + (narrow ? D.xshort : D.xlab) + ' →</text>' +
      '<text x="' + (l - 10) + '" y="' + (t - 16) + '" font-size="14" font-weight="600" fill="#1b1b1e">↑ ' + (narrow ? D.yshort : D.ylab) + '</text>';
    var drawn = cons.filter(function (k) { return k.drawn; }), reg = region(drawn);
    if (drawn.length) {
      o += '<polygon points="' + reg.map(function (p) { return sx(p[0]) + ',' + sy(p[1]); }).join(' ') + '" fill="#5cc8c0" fill-opacity=".55" stroke="#143841" stroke-width="2"/>';
      if (drawn.length === cons.length) {
        var cx = 0, cy = 0; reg.forEach(function (p) { cx += p[0]; cy += p[1]; }); cx /= reg.length; cy /= reg.length;
        o += '<text x="' + sx(cx * 0.8) + '" y="' + sy(cy * 0.7) + '" text-anchor="middle" font-size="13" font-weight="600" fill="#143841" style="paint-order:stroke;stroke:#bfe5df;stroke-width:4px">loads that fit</text>';
      }
    }
    cons.forEach(function (k, i) {
      var pts = seg(k.a, k.b); if (pts.length < 2) return;
      o += '<line x1="' + sx(pts[0][0]) + '" y1="' + sy(pts[0][1]) + '" x2="' + sx(pts[1][0]) + '" y2="' + sy(pts[1][1]) + '" stroke="' + k.col + '" stroke-width="' + (k.drawn ? 4 : 3) + '" stroke-dasharray="' + (k.drawn ? '' : '8 6') + '"/>';
      var tq = [0.1, 0.62, 0.02][i % 3], lx = pts[0][0] + tq * (pts[1][0] - pts[0][0]), ly = pts[0][1] + tq * (pts[1][1] - pts[0][1]);
      var txt = lin(k.a) + ' ≤ ' + k.b + ' ' + (narrow ? k.short : k.u);
      if (k.a[0] === 0) txt = 'x₂ ≤ ' + k.b + ' (crane)';
      o += '<text x="' + Math.min(sx(lx) + 6, W - 8) + '" y="' + (sy(ly) - 8) + '" text-anchor="' + (sx(lx) + 8 * txt.length > W ? 'end' : 'start') + '" font-size="' + (narrow ? 12 : 14) + '" font-weight="600" fill="' + k.col + '" style="paint-order:stroke;stroke:#efe8da;stroke-width:5px">' + txt + '</text>';
    });
    if (phase === 'opt' || phase === 'deal' || phase === 'cost' || phase === 'done') {
      var iso = seg(D.c, z);
      if (iso.length === 2) {
        o += '<line x1="' + sx(iso[0][0]) + '" y1="' + sy(iso[0][1]) + '" x2="' + sx(iso[1][0]) + '" y2="' + sy(iso[1][1]) + '" stroke="#d2452f" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/>';
        var top = iso[0][1] > iso[1][1] ? iso[0] : iso[1];
        o += '<text x="' + (sx(top[0]) + 10) + '" y="' + (sy(top[1]) + 16) + '" font-size="14" font-weight="600" fill="#d2452f" style="paint-order:stroke;stroke:#efe8da;stroke-width:5px">F = €' + z + '</text>';
      }
    }
    if (showCorners()) {
      corners().forEach(function (p) {
        var win = (phase === 'deal' || phase === 'cost' || phase === 'done') && Math.abs(p[0] - best.x[0]) < 1e-6 && Math.abs(p[1] - best.x[1]) < 1e-6;
        var isPred = pred && Math.abs(p[0] - pred[0]) < 1e-6 && Math.abs(p[1] - pred[1]) < 1e-6 && !win;
        o += '<circle class="cn" data-x="' + p[0] + '" data-y="' + p[1] + '" cx="' + sx(p[0]) + '" cy="' + sy(p[1]) + '" r="' + (win ? 12 : 10) + '" fill="' + (win ? '#e0a526' : '#fff') + '" stroke="' + (isPred ? '#d2452f' : '#1b1b1e') + '" stroke-width="' + (isPred ? 4 : 3) + '" style="cursor:pointer"/>';
        if (win) o += '<text x="' + (sx(p[0]) + 14) + '" y="' + (sy(p[1]) - 12) + '" font-size="15" font-weight="700" fill="#1b1b1e" style="paint-order:stroke;stroke:#efe8da;stroke-width:5px">(' + fmt(p[0]) + ', ' + fmt(p[1]) + ')  F = €' + fmt(best.obj) + '</text>';
      });
    }
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.innerHTML = o;
    svg.querySelectorAll('.cn').forEach(function (c) { c.onclick = function (e) { e.stopPropagation(); corner(+c.dataset.x, +c.dataset.y); }; });
  }
  var ro = new ResizeObserver(draw); ro.observe(svg);
  svg.onclick = function (e) {
    if (phase !== 'draw') return;
    var rc = svg.getBoundingClientRect(), x = M.ix(e.clientX - rc.left), y = M.iy(e.clientY - rc.top);
    var k = cons.filter(function (q) { return !q.drawn; })[0];
    if (x < 0 || y < 0) { api.mistake(); return api.fb(fb, 'Points with negative coordinates mean a negative number of pallets, which breaks x ≥ 0. Click inside the first quadrant.', 'bad'); }
    var val = k.a[0] * x + k.a[1] * y;
    if (val > k.b) { api.mistake(); return api.fb(fb, 'At (' + x.toFixed(1) + ', ' + y.toFixed(1) + ') the load needs ' + lin(k.a) + ' = ' + fmt(val) + ' ' + k.u + ', more than the ' + k.b + ' ' + k.u + ' available, so that side breaks the ' + k.name + ' limit. Test the origin: an empty truck needs 0 ≤ ' + k.b + ', so the origin\'s side is feasible.', 'bad'); }
    k.drawn = true;
    api.fb(fb, 'Right side. Shaded: every load that needs at most ' + k.b + ' ' + k.u + (cons.filter(function (q) { return q.drawn; }).length > 1 ? '. Only where all shadings overlap does a load fit the truck: that is the feasible region.' : '.'), 'good');
    if (cons.every(function (q) { return q.drawn; })) phase = 'predict';
    render();
  };
  function cornerList() { return corners().map(function (p) { return '(' + fmt(p[0]) + ', ' + fmt(p[1]) + ') €' + fmt(Fv(p[0], p[1])); }).join(' · '); }
  function corner(x, y) {
    if (phase === 'predict') {
      pred = [x, y]; phase = 'opt';
      api.fb(fb, 'Prediction noted: (' + fmt(x) + ', ' + fmt(y) + '), that is ' + D.load([+fmt(x), +fmt(y)]) + ', using ' + usage(x, y) + '. Now test it with the revenue line.', '');
      return render();
    }
    if (phase !== 'opt') return;
    var F = Fv(x, y);
    if (Math.abs(F - best.obj) > 1e-6) { api.mistake(); return api.fb(fb, 'At (' + fmt(x) + ', ' + fmt(y) + ') ' + Fcalc(x, y) + '. Push the red line further: the line for a higher revenue still touches the region beyond this corner.', 'bad'); }
    z = best.obj;
    var hit = pred && Math.abs(pred[0] - x) < 1e-6 && Math.abs(pred[1] - y) < 1e-6;
    api.fb(fb, '<b>Optimal corner (' + fmt(x) + ', ' + fmt(y) + ')</b>: ' + D.load([+fmt(x), +fmt(y)]) + '. ' + Fcalc(x, y) + '. It uses ' + usage(x, y) + '. ' +
      (hit ? 'Your prediction was right.' : 'You predicted (' + fmt(pred[0]) + ', ' + fmt(pred[1]) + '), which earns only €' + fmt(Fv(pred[0], pred[1])) + '.') +
      '<br>All corners: ' + cornerList() + '. The sliding line just does this comparison for you.', 'good');
    phase = sab ? 'cost' : 'deal'; render();
  }
  function render() {
    if (phase === 'draw') {
      var k = cons.filter(function (q) { return !q.drawn; })[0], first = !sab && !cons[0].drawn;
      task.innerHTML = '<div class="cx-step"><div class="k">Step 1 · shade a limit</div>The dashed line <span class="mono">' + lin(k.a) + ' = ' + k.b + '</span> holds the loads that use exactly ' + k.b + ' ' + k.u + ' (' + k.name + '). <b>Click any point on the side that stays within ' + k.b + ' ' + k.u + '.</b>' +
        (first ? '<div class="cx-calc" style="font-size:15px">Tip: test the origin (empty truck): 0 + 0 = 0 ≤ 5 spaces ✓, so the origin\'s side is the feasible one.</div>' : '') + '</div>';
    } else if (phase === 'predict') {
      task.innerHTML = '<div class="cx-step"><div class="k">Step 2 · predict</div>The region\'s corners are marked. <b>Which corner do you expect to earn the most €?</b> Click it. (A guess is fine: you will test it next.)<div style="font-size:14px;margin-top:4px" class="muted">Heavy pallets pay more each (€30 vs €20) but eat 3 t of the 9 t.</div></div>';
    } else if (phase === 'opt') {
      task.innerHTML = '<div class="cx-step"><div class="k">Step 3 · revenue line</div>The red dotted line joins every load that earns exactly <b>€<span id="zv2">' + z + '</span></b>. Slide it outwards (more €). <b>Click the corner where it last touches the region.</b></div><label class="mono" for="zr">F = €<b id="zv">' + z + '</b></label><input id="zr" type="range" min="0" max="' + Math.ceil(best.obj * 1.4 / 10) * 10 + '" step="5" value="' + z + '" style="width:100%;accent-color:#d2452f;min-height:44px">';
      var zr = task.querySelector('#zr'); zr.oninput = function () { z = +zr.value; task.querySelector('#zv').textContent = z; task.querySelector('#zv2').textContent = z; draw(); };
    } else if (phase === 'deal') {
      var offers = [{ i: 1, price: 8, what: 'one extra <b>tonne</b> of payload (a lighter trailer)' }, { i: 0, price: 12, what: 'one extra <b>pallet space</b> (a longer trailer)' }], of = offers[deals];
      if (!of) { phase = 'done'; return render(); }
      var k2 = cons[of.i], b0 = D.cons[of.i].b;
      task.innerHTML = '<div class="vcard"><div>NULLPUNKT RENTAL OFFER ' + (deals + 1) + ' of 2</div><div class="eq">+1 ' + k2.per + ' for €' + of.price + '</div><div>"I can rent you ' + of.what + ' for tonight. Only €' + of.price + '." — C.V.</div></div>' +
        '<div class="cx-step" style="margin-top:10px"><div class="k">Step 4 · what is one more ' + k2.per + ' worth?</div>Raise the ' + k2.name + ' limit from ' + b0 + ' to ' + (b0 + 1) + ' ' + k2.u + ' and watch the best revenue F*.' +
        '<div class="row" style="margin-top:6px"><label class="mono" for="bs">' + k2.name + ': b = <b id="bv">' + k2.b + '</b> ' + k2.u + '</label><input id="bs" type="range" min="' + (b0 - 2) + '" max="' + (b0 + 2) + '" step="1" value="' + k2.b + '" style="flex:1;accent-color:#1d4e5a;min-height:44px"></div><p class="mono" id="fx" style="margin:4px 0">F* = €' + fmt(best.obj) + '</p>' +
        '<div class="cx-calc"><label for="sp">one extra ' + k2.per + ' adds €</label><input class="num" id="sp" inputmode="decimal" autocomplete="off" aria-label="value of one extra unit in euros"> of revenue <button class="btn small" id="spok">Check</button></div></div>' +
        '<div class="row" id="dec" style="display:' + (dealStep === 'decide' ? 'flex' : 'none') + '"><button class="btn" id="acc">Accept the deal</button><button class="btn red" id="rej">Refuse</button></div>';
      var bs = task.querySelector('#bs');
      bs.oninput = function () { k2.b = +bs.value; best = solve(cons); z = best.obj; task.querySelector('#bv').textContent = bs.value; task.querySelector('#fx').textContent = 'F* = €' + fmt(best.obj) + '  (Δ = ' + (best.obj - base0 >= 0 ? '+€' : '−€') + fmt(Math.abs(best.obj - base0)) + ' at ' + bs.value + ' ' + k2.u + ')'; draw(); };
      var dual = solve(D.cons).duals[of.i];
      var chk = function () {
        var v = parseFloat(String(task.querySelector('#sp').value).replace(',', '.'));
        if (isNaN(v)) return api.fb(fb, 'Type a number of euros: how much F* grows when the limit rises by one ' + k2.per + '.', 'bad');
        if (Math.abs(v - dual) > 1e-6) { api.mistake(); return api.fb(fb, 'Set the slider to ' + (b0 + 1) + ' ' + k2.u + ': F* goes from €' + fmt(base0) + ' to €' + fmt(base0 + dual) + ', so one extra ' + k2.per + ' adds <b>€' + fmt(dual) + '</b>.', 'bad'); }
        dealStep = 'decide'; task.querySelector('#dec').style.display = 'flex';
        api.fb(fb, 'Yes: <b>€' + fmt(dual) + ' per extra ' + k2.per + '</b>. That is the <b>shadow price</b> of the ' + k2.name + ' limit (GAMS calls it the marginal, capa.M). Vane asks €' + of.price + '. Accept or refuse?', 'good');
      };
      task.querySelector('#spok').onclick = chk;
      task.querySelector('#sp').onkeydown = function (e) { if (e.key === 'Enter') chk(); };
      var answer = function (acc) {
        var good = dual > of.price;
        if (acc !== good) { api.mistake(); return api.fb(fb, 'One more ' + k2.per + ' is worth exactly €' + fmt(dual) + ' of revenue. Paying €' + of.price + ' would ' + (good ? 'still earn us €' + fmt(dual - of.price) + '. Accept!' : 'lose €' + fmt(of.price - dual) + '. Refuse!'), 'bad'); }
        api.fb(fb, (acc ? '<b>Accepted.</b> The extra ' + k2.per + ' earns €' + fmt(dual) + ' and costs €' + of.price + ': <b>+€' + fmt(dual - of.price) + '</b> for Kranich tonight.'
          : '<b>Refused.</b> Paying €' + of.price + ' for a ' + k2.per + ' that earns only €' + fmt(dual) + ' would have lost <b>€' + fmt(of.price - dual) + '</b>.'), 'good');
        cons.forEach(function (k, j) { k.b = D.cons[j].b; }); best = solve(cons); z = best.obj; deals++; dealStep = 'type'; render();
      };
      task.querySelector('#acc').onclick = function () { answer(true); };
      task.querySelector('#rej').onclick = function () { answer(false); };
    } else if (phase === 'cost') {
      task.innerHTML = '<div class="cx-step"><div class="k">Step 4 · price the sabotage</div>Before the sabotage the best load was (3, 2) earning <b>€' + fmt(baseOpt.obj) + '</b>. Now it earns €' + fmt(best.obj) + '. <b>How many euros did Vane\'s constraint cost us tonight?</b>' +
        '<div class="cx-calc"><label for="ans">cost = €</label><input class="num" id="ans" inputmode="decimal" aria-label="cost of sabotage in euros"> <button class="btn small" id="ok">Check</button></div></div>';
      var okf = function () {
        var v = parseFloat(String(task.querySelector('#ans').value).replace(',', '.')), want = baseOpt.obj - best.obj;
        if (Math.abs(v - want) > 1e-6) { api.mistake(); return api.fb(fb, 'Compare the two best revenues: €' + fmt(baseOpt.obj) + ' before and €' + fmt(best.obj) + ' now. The difference is what the crane rule cost.', 'bad'); }
        phase = 'done'; api.fb(fb, 'Exactly <b>€' + fmt(want) + '</b>. The rule x₂ ≤ 1 cut off the old corner (3, 2), so the best remaining corner is (' + fmt(best.x[0]) + ', ' + fmt(best.x[1]) + '): ' + D.load([+fmt(best.x[0]), +fmt(best.x[1])]) + '.', 'good'); render();
      };
      task.querySelector('#ok').onclick = okf;
      task.querySelector('#ans').onkeydown = function (e) { if (e.key === 'Enter') okf(); };
    } else {
      var du = best.duals || [], bx = [+fmt(best.x[0]), +fmt(best.x[1])];
      var sp = cons.map(function (k, i) { return '<b>€' + fmt(du[i] || 0) + '</b> per ' + k.per + (Math.abs(du[i] || 0) < 1e-9 ? ' (not a bottleneck: ' + fmt(k.b - (k.a[0] * best.x[0] + k.a[1] * best.x[1])) + ' ' + k.u + ' left over)' : ''); }).join(', ');
      task.innerHTML = UI.recap(sab ? {
        title: 'Recap: the crane sabotage',
        computed: 'With x₂ ≤ 1 the best load is ' + D.load(bx) + ' = <b>€' + fmt(best.obj) + '</b>, €' + fmt(baseOpt.obj - best.obj) + ' less than before. Shadow prices now: ' + sp + '.',
        why: 'An extra constraint can only shrink the feasible region, so the optimum can only stay or get worse. Here it got worse because the old best corner (3, 2) was cut off.',
        drill: '<b>Practice task</b>: add a constraint, redraw, read the new corner and say which limits are binding (shadow price &gt; 0) and which have slack.',
        pit: 'A limit with slack has shadow price €0: extra tonnes are now worthless, even though they were worth €5 each before.'
      } : {
        title: 'Recap: graphical method',
        computed: 'Best load: ' + D.load(bx) + ' (x = (' + bx[0] + ', ' + bx[1] + ')), using all 5 spaces and all 9 t, revenue <b>€' + fmt(best.obj) + '</b>. Shadow prices: ' + sp + '.',
        why: 'The revenue is linear and the feasible region is convex, so the revenue line always leaves the region last at a corner: comparing the corners is enough.',
        drill: '<b>Practice task</b>: write the pallet LP, draw the constraints, shade the region, use an iso‑revenue line to find the optimum, and interpret the shadow prices (in GAMS: the marginals, capa.M).',
        pit: 'Shading the wrong side (always test the origin), and trusting a shadow price outside its range: €15 per space holds only while the same corner stays optimal.'
      }) + '<button class="btn" id="nx">Continue ▸</button>';
      task.querySelector('#nx').onclick = function () { ro.disconnect(); api.done(); };
    }
    draw();
    api.focus(task.offsetHeight < innerHeight - 40 ? task : task.firstElementChild || task);
  }
  root.querySelector('#hint').onclick = function () {
    api.hint();
    api.fb(fb, phase === 'draw' ? 'Plug the origin (0, 0), an empty truck, into the inequality. If it holds, the origin\'s side is feasible.' :
      phase === 'predict' ? 'Any corner is a valid prediction. Think: spaces and tonnes both run out at the same time somewhere.' :
      phase === 'opt' ? 'Compare F at the corners: the optimum is the corner with the largest ' + lin(D.c) + ' (in €).' :
      phase === 'deal' ? 'Move the slider by +1 and read Δ. That is the value, in €, of one more unit.' : 'Subtract the new best revenue from the old one.', '');
  };
  render();
};
