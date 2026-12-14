/* Field Ops: freight tariffs (Episode 8, Tariff War).
   kind 'sos1'       integer truck counts N = ⌈Q/K⌉, then vehicle classes as an S1 set (exactly one y_k = 1).
   kind 'degressive' S1 + big-M substitute lines ZF_k; cfg.trap = S-shaped curve, where the trick undercharges.
   kind 'sos2'       Q as a convex combination of two ADJACENT breakpoints; AURA's non-adjacent cheat; network result.
   Units: Q in tonnes (t), freight in €. Pure logic in G.modes.tariff.core, checked by tests/ep8.test.js. */
(function () {
  // ---------- pure logic ----------
  function seg(xs, Q) { for (var k = 0; k < xs.length - 2; k++) if (Q <= xs[k + 1]) return k; return xs.length - 2; }
  function lam(xs, Q) { var k = seg(xs, Q), t = (Q - xs[k]) / (xs[k + 1] - xs[k]); return [1 - t, t]; }
  function pwl(xs, ys, Q) { var k = seg(xs, Q), l = lam(xs, Q); return l[0] * ys[k] + l[1] * ys[k + 1]; }
  function line(xs, ys, k) { var b = (ys[k + 1] - ys[k]) / (xs[k + 1] - xs[k]); return { a: ys[k] - b * xs[k], b: b }; }
  function zf(xs, ys, k, Q) { var l = line(xs, ys, k); return l.a + l.b * Q; }
  // S1 + big-M with right borders only (Q ≤ Σ R_k y_k): the minimiser takes the cheapest ZF_k(Q) with R_k ≥ Q
  function s1Pick(xs, ys, Q) {
    var best = null;
    for (var k = 0; k < xs.length - 1; k++) if (xs[k + 1] >= Q) { var v = zf(xs, ys, k, Q); if (!best || v < best.v - 1e-9) best = { k: k, v: v }; }
    return best;
  }
  function chord(xs, ys, a, b, Q) { var t = (Q - xs[a]) / (xs[b] - xs[a]); return { la: 1 - t, lb: t, v: (1 - t) * ys[a] + t * ys[b] }; }
  function trucks(Q, K) { return Math.ceil(Q / K - 1e-9); }
  function vclass(cl, Q) { for (var k = 0; k < cl.length; k++) if (cl[k].R >= Q) return k; return -1; } // fees rise with R
  function num(s) {
    s = String(s).trim().replace(/[−–]/g, '-').replace(',', '.').replace(/[€\s]/g, '');
    var m = s.match(/^(-?\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
    return m ? +m[1] / +m[2] : (s === '' ? NaN : +s);
  }
  // sheet network as an LP/MILP: λ_ijk per relation and breakpoint, y_i open depot, (sos2) z_ijk segment binaries.
  function tariffNet(D, sos2) {
    var I = D.f.length, J = D.d.length, K = D.S.length, nA = I * J, nl = nA * K, nz = sos2 ? nA * (K - 1) : 0, n = nl + nz + I;
    var c = new Array(n).fill(0), A = [], ops = [], b = [], int = new Array(n).fill(false), ub = [];
    function row() { return new Array(n).fill(0); }
    for (var i = 0; i < I; i++) for (var j = 0; j < J; j++) {
      var a = i * J + j, r = row(), k;
      for (k = 0; k < K; k++) { c[a * K + k] = D.c[i][j] * D.g(D.S[k]); r[a * K + k] = 1; }
      A.push(r); ops.push('='); b.push(1);
      if (!sos2) continue;
      var rz = row();
      for (k = 0; k < K - 1; k++) { rz[nl + a * (K - 1) + k] = 1; int[nl + a * (K - 1) + k] = true; ub[nl + a * (K - 1) + k] = 1; }
      A.push(rz); ops.push('='); b.push(1);
      for (k = 0; k < K; k++) { // λ_k > 0 only next to the chosen segment
        var r3 = row(); r3[a * K + k] = 1;
        if (k > 0) r3[nl + a * (K - 1) + k - 1] = -1;
        if (k < K - 1) r3[nl + a * (K - 1) + k] = -1;
        A.push(r3); ops.push('<='); b.push(0);
      }
    }
    for (i = 0; i < I; i++) {
      var y = nl + nz + i, rs = row(); c[y] = D.f[i]; int[y] = true; ub[y] = 1;
      for (j = 0; j < J; j++) for (k = 0; k < K; k++) rs[(i * J + j) * K + k] = D.S[k];
      rs[y] = -D.o[i]; A.push(rs); ops.push('<='); b.push(0);
    }
    for (j = 0; j < J; j++) { var rd = row(); for (i = 0; i < I; i++) for (k = 0; k < K; k++) rd[(i * J + j) * K + k] = D.S[k]; A.push(rd); ops.push('>='); b.push(D.d[j]); }
    return { sense: 'min', c: c, A: A, ops: ops, b: b, int: int, ub: ub, nl: nl, nz: nz };
  }
  function netFlows(D, p, x) { // tonnes per relation from the λ solution
    var K = D.S.length;
    return D.c.map(function (r, i) { return r.map(function (_, j) { var s = 0; for (var k = 0; k < K; k++) s += D.S[k] * x[(i * r.length + j) * K + k]; return Math.round(s * 1000) / 1000; }); });
  }
  var core = { seg: seg, lam: lam, pwl: pwl, line: line, zf: zf, s1Pick: s1Pick, chord: chord, trucks: trucks, vclass: vclass, num: num, tariffNet: tariffNet, netFlows: netFlows };

  // ---------- view helpers ----------
  function r2(v) { return Math.round(v * 100) / 100; }
  function eur(v) { v = r2(v); return '€' + (v === Math.round(v) ? String(v) : v.toFixed(2)); }
  function f2(v) { return String(r2(v)); }
  function lf(v) { for (var d = 2; d <= 12; d++) if (v !== Math.round(v) && Math.abs(v * d - Math.round(v * d)) < 1e-9) return Math.round(v * d) + '/' + d; return f2(v); } // λ as 3/8, not 0.38
  function sub(k) { return String(k).replace(/\d/g, function (d) { return '₀₁₂₃₄₅₆₇₈₉'[+d]; }); }
  function near(a, b, tol) { return isFinite(a) && Math.abs(a - b) <= tol; }
  var INK = '#1b1b1e', TEAL = '#1d4e5a', MUS = '#e0a526', TOM = '#d2452f', GRN = '#3f8f4f', GREY = '#6b7a80';

  // o: {xmax, ymax, xs, ys (breakpoints, solid PWL), steps [[L,R,P,label]], ext (true: dashed ZF lines), hi (segment/line to stress),
  //     Q, pt [x,y,label], chord [a,b], pick [k...], click (breakpoints clickable)}
  function chart(o) {
    var sm = typeof window !== 'undefined' && window.innerWidth < 600, fs = sm ? 19 : 13, W = 560, H = sm ? 360 : 320, l = sm ? 72 : 58, r = 18, t = 18, bt = sm ? 60 : 48, pw = W - l - r, ph = H - t - bt;
    function X(x) { return l + x / o.xmax * pw; }
    function Y(y) { return t + ph - y / o.ymax * ph; }
    function tick(m) { var raw = m / 5, p = Math.pow(10, Math.floor(Math.log10(raw))), s = [1, 2, 2.5, 5, 10].map(function (q) { return q * p; }).filter(function (q) { return q >= raw; })[0]; return s; }
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + (o.aria || 'Tariff chart: freight in € against tonnes') + '" style="width:100%;height:auto;display:block;background:#fffdf7">';
    s += '<defs><clipPath id="tfclip"><rect x="' + l + '" y="' + t + '" width="' + pw + '" height="' + ph + '"/></clipPath></defs>';
    var dx = tick(o.xmax), dy = tick(o.ymax), v;
    for (v = 0; v <= o.xmax + 1e-9; v += dx) s += '<line x1="' + X(v) + '" y1="' + t + '" x2="' + X(v) + '" y2="' + (t + ph) + '" stroke="#e4ddcc"/><text x="' + X(v) + '" y="' + (t + ph + fs + 4) + '" font-size="' + fs + '" text-anchor="middle" fill="' + INK + '">' + v + '</text>';
    for (v = 0; v <= o.ymax + 1e-9; v += dy) s += '<line x1="' + l + '" y1="' + Y(v) + '" x2="' + (l + pw) + '" y2="' + Y(v) + '" stroke="#e4ddcc"/><text x="' + (l - 6) + '" y="' + (Y(v) + 4) + '" font-size="' + fs + '" text-anchor="end" fill="' + INK + '">' + v + '</text>';
    s += '<line x1="' + l + '" y1="' + (t + ph) + '" x2="' + (l + pw) + '" y2="' + (t + ph) + '" stroke="' + INK + '" stroke-width="2"/><line x1="' + l + '" y1="' + t + '" x2="' + l + '" y2="' + (t + ph) + '" stroke="' + INK + '" stroke-width="2"/>';
    s += '<text x="' + (l + pw / 2) + '" y="' + (H - 6) + '" font-size="' + fs + '" text-anchor="middle" fill="' + INK + '">Q = tonnes moved on the relation (t)</text>';
    s += '<text x="' + (fs + 2) + '" y="' + (t + ph / 2) + '" font-size="' + fs + '" text-anchor="middle" fill="' + INK + '" transform="rotate(-90 ' + (fs + 2) + ' ' + (t + ph / 2) + ')">freight F (€)</text>';
    s += '<g clip-path="url(#tfclip)">';
    if (o.steps) o.steps.forEach(function (st, k) {
      var on = o.hi === k;
      s += '<line x1="' + X(st[0]) + '" y1="' + Y(st[2]) + '" x2="' + X(st[1]) + '" y2="' + Y(st[2]) + '" stroke="' + (on ? TOM : TEAL) + '" stroke-width="' + (on ? 5 : 4) + '"/>' +
        '<circle cx="' + X(st[0]) + '" cy="' + Y(st[2]) + '" r="4" fill="#fffdf7" stroke="' + TEAL + '" stroke-width="2"/><circle cx="' + X(st[1]) + '" cy="' + Y(st[2]) + '" r="4" fill="' + TEAL + '"/>' +
        (st[3] ? '<text x="' + Math.max(l + 30, (X(st[0]) + X(st[1])) / 2) + '" y="' + (Y(st[2]) - 8) + '" font-size="' + (fs - 1) + '" text-anchor="middle" fill="' + INK + '">' + st[3] + '</text>' : '');
    });
    if (o.ext && o.xs) for (var k = 0; k < o.xs.length - 1; k++) {
      var L = line(o.xs, o.ys, k), on = o.hi === k || (o.hi2 === k);
      s += '<line x1="' + X(0) + '" y1="' + Y(L.a) + '" x2="' + X(o.xmax) + '" y2="' + Y(L.a + L.b * o.xmax) + '" stroke="' + (on ? (o.hi2 === k ? TOM : MUS) : GREY) + '" stroke-width="' + (on ? 2.5 : 1.3) + '" stroke-dasharray="6 5"/>';
    }
    if (o.smooth) { var pts = []; for (v = 0; v <= o.xmax; v += o.xmax / 120) pts.push(X(v) + ',' + Y(o.smooth(v))); s += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + GREY + '" stroke-width="1.5" stroke-dasharray="2 4"/>'; }
    if (o.xs) s += '<polyline points="' + o.xs.map(function (x, i) { return X(x) + ',' + Y(o.ys[i]); }).join(' ') + '" fill="none" stroke="' + TEAL + '" stroke-width="3.5"/>';
    if (o.chord) s += '<line x1="' + X(o.xs[o.chord[0]]) + '" y1="' + Y(o.ys[o.chord[0]]) + '" x2="' + X(o.xs[o.chord[1]]) + '" y2="' + Y(o.ys[o.chord[1]]) + '" stroke="' + TOM + '" stroke-width="3"/>';
    s += '</g>';
    if (o.Q !== undefined) s += '<line x1="' + X(o.Q) + '" y1="' + t + '" x2="' + X(o.Q) + '" y2="' + (t + ph) + '" stroke="' + TOM + '" stroke-width="2" stroke-dasharray="4 3"/><text x="' + (X(o.Q) + 5) + '" y="' + (t + 13) + '" font-size="' + fs + '" font-weight="700" fill="' + TOM + '">Q = ' + o.Q + ' t</text>';
    if (o.xs && !o.noDots) o.xs.forEach(function (x, i) {
      var on = o.pick && o.pick.indexOf(i) >= 0;
      s += '<g' + (o.click ? ' data-k="' + i + '" style="cursor:pointer"' : '') + '><circle cx="' + X(x) + '" cy="' + Y(o.ys[i]) + '" r="' + (o.click ? 9 : 6) + '" fill="' + (on ? MUS : '#fff') + '" stroke="' + INK + '" stroke-width="2.5"/>' +
        '<text x="' + X(x) + '" y="' + (Y(o.ys[i]) - 13) + '" font-size="' + fs + '" font-weight="700" text-anchor="middle" fill="' + INK + '">S' + sub(i + 1) + '</text></g>';
    });
    if (o.pt) s += '<circle cx="' + X(o.pt[0]) + '" cy="' + Y(o.pt[1]) + '" r="7" fill="' + (o.pt[3] || GRN) + '" stroke="' + INK + '" stroke-width="2"/><text x="' + (X(o.pt[0]) + 10) + '" y="' + (Y(o.pt[1]) + 18) + '" font-size="' + fs + '" font-weight="700" fill="' + (o.pt[3] || GRN) + '">' + o.pt[2] + '</text>';
    if (o.pt2) s += '<circle cx="' + X(o.pt2[0]) + '" cy="' + Y(o.pt2[1]) + '" r="7" fill="' + (o.pt2[3] || TOM) + '" stroke="' + INK + '" stroke-width="2"/><text x="' + (X(o.pt2[0]) + 10) + '" y="' + (Y(o.pt2[1]) + 18) + '" font-size="' + fs + '" font-weight="700" fill="' + (o.pt2[3] || TOM) + '">' + o.pt2[2] + '</text>';
    return s + '</svg>';
  }

  function css() {
    if (document.getElementById('tf-css')) return;
    var st = document.createElement('style'); st.id = 'tf-css';
    st.textContent = '.tf .role{display:inline-block;font:12px Oswald,sans-serif;letter-spacing:1px;padding:1px 8px;border-radius:10px;background:#1d4e5a;color:#fff;margin-right:6px}' +
      '.tf .say{background:#fff;border:2px dashed #1b1b1e;border-radius:6px;padding:8px 10px;margin:8px 0}.tf .say .who{font-family:Oswald,sans-serif;font-size:13px;letter-spacing:1px;color:#1d4e5a}' +
      '.tf table.tb{font-size:14px}.tf table.tb td,.tf table.tb th{padding:4px 6px;text-align:center}.tf tr.pick td{background:#fde9b0}.tf tr.no td{color:#8a8f92}.tf tr.sel{cursor:pointer}.tf tr.sel:hover td{background:#fff2cc}' +
      '.tf .ins{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;margin:8px 0}.tf .ins label{white-space:nowrap}.tf input.num{width:5.2em}' +
      '.tf .bps{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.tf .bps .btn{min-height:38px;font-size:15px;padding:2px 10px}.tf .bps .btn.on{background:#1d4e5a;color:#fff}' +
      '.tf .ycls{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.tf .ycls .btn{font-size:15px;min-height:38px;padding:2px 10px}.tf .ycls .btn.on{background:#1d4e5a;color:#fff}' +
      '.tf .mono{font-family:"IBM Plex Mono",monospace}.tf .calc{font-family:"IBM Plex Mono",monospace;font-size:15px;background:#fff;border:2px solid #1b1b1e;border-radius:6px;padding:6px 8px;margin:6px 0;overflow-x:auto}' +
      '@media(min-width:761px){.tf #ctitle{font-size:24px}.tf #ch svg{max-height:max(230px,calc(100vh - 410px));width:auto!important;max-width:100%;margin:0 auto}}' + // chart + table on one screen
      '@media(max-width:480px){.tf table.tb{font-size:12px}.tf table.tb td,.tf table.tb th{padding:3px 3px}}';
    document.head.appendChild(st);
  }

  G.modes.tariff = function (root, cfg, api) {
    css();
    var UI = Content.ui, kind = cfg.kind, step = 0, sub2 = 0, tasks = cfg.tasks, picked = [], y = null, hintText = '';
    var briefs = {
      sos1: { q: 'What does each shipment cost when the exchange charges per <b>vehicle</b>, not per tonne?', idea: 'A truck is paid whole, so the truck count N is an integer: N·K ≥ Q. With vehicle classes, one binary y<sub>k</sub> per class forms an S1 set: exactly one y<sub>k</sub> = 1, and that class must be big enough.',
        steps: ['Count the trucks: smallest whole N with N·K ≥ Q, then the freight N·P.', 'Choose the vehicle class: set exactly one y<sub>k</sub> = 1 and type its fee.'] },
      degressive: { q: cfg.trap ? 'Does the S1 + big‑M trick still find the right freight on Vane\'s new S‑shaped curve?' : 'How can a MILP charge the right freight when the price per tonne falls with volume (a degressive tariff)?',
        idea: 'Cut the curve into intervals. On interval k the curve is a straight line ZF<sub>k</sub>(Q) = a<sub>k</sub> + b<sub>k</sub>·Q. One binary y<sub>k</sub> per interval (S1 set); big‑M switches off every line whose y<sub>k</sub> = 0, and the minimiser picks the cheapest legal line.',
        steps: ['Read Q and work out which intervals are legal (R<sub>k</sub> ≥ Q).', 'Type ZF<sub>k</sub>(Q) for the legal lines.', 'Click the row the minimiser chooses (y<sub>k</sub> = 1) and type the freight b.'] },
      sos2: { q: 'What freight does an arbitrary tariff curve charge for Q tonnes, written so that a MILP can use it?', idea: 'Write Q as a weighted mix of two <b>neighbouring</b> breakpoints: Q = λ<sub>k</sub>S<sub>k</sub> + λ<sub>k+1</sub>S<sub>k+1</sub>, λ<sub>k</sub> + λ<sub>k+1</sub> = 1. The same weights mix the freights. The S2 rule (at most two λ non‑zero, and neighbours) keeps the model on the curve.',
        steps: ['Click the two neighbouring breakpoints around Q.', 'Type the weights λ.', 'Type the interpolated freight in €.'] }
    };
    var howtos = {
      sos1: '<ul><li><b>Horizontal bars</b> = the fee in € for one vehicle, valid for loads from the open circle (not included) to the filled dot (included).</li><li><b>K</b> = what one truck carries, in t. <b>P</b> = € per truck trip, full or not. <b>N</b> = number of trucks (whole).</li><li><b>Classes I–IV</b>: R<sub>k</sub> = the largest load class k may carry, P<sub>k</sub> = its fee. y<sub>k</sub> = 1 means "class k is booked".</li><li>Red dashed line = this shipment\'s Q.</li></ul>',
      degressive: '<ul><li><b>Solid teal line</b> = the tariff F(Q) in €, made of straight pieces.</li><li><b>S<sub>k</sub></b> = breakpoints. Interval I<sub>k</sub> = [L<sub>k</sub>, R<sub>k</sub>] runs from S<sub>k</sub> to S<sub>k+1</sub>.</li><li><b>Dashed lines</b> = each piece extended over the whole axis: the substitute lines ZF<sub>k</sub>. Yellow = the true piece at Q, red = the line the model picks (if different).</li><li><b>y<sub>k</sub></b> = 1: interval k is chosen. Constraint Q ≤ Σ R<sub>k</sub>y<sub>k</sub> forbids intervals that end left of Q.</li><li><b>b</b> = freight the model charges; b ≥ ZF<sub>k</sub>(Q) − (1 − y<sub>k</sub>)·M. With M = €' + (cfg.M || 2000) + ' a row with y<sub>k</sub> = 0 says nothing.</li></ul>',
      sos2: '<ul><li><b>Solid line</b> = the tariff in € through the breakpoints S<sub>k</sub> (the dotted grey curve, if shown, is the exact formula between them).</li><li><b>S<sub>k</sub></b> = breakpoint: a load in t with a known freight F(S<sub>k</sub>) in €, listed in the table.</li><li><b>λ<sub>k</sub></b> = weight of breakpoint k, between 0 and 1. All λ add up to 1. S2 rule: at most two λ are non‑zero, and they are neighbours.</li><li>Green dot = interpolated freight at Q. Red line/dot = a forbidden mix of non‑neighbours.</li></ul>'
    };
    root.innerHTML = '<div class="panel tf" style="align-self:start"><span class="tag">' + (cfg.tag || 'Freight exchange · tariff sheet') + '</span><h2 id="ctitle"></h2><div id="ch"></div>' +
      '<div class="cx-legend" id="leg"></div><div class="scroll" id="tbl"></div>' + UI.howto('tariff-' + kind, 'How to read this chart', howtos[kind], true) + '</div>' +
      '<div class="panel tf" style="align-self:start"><span class="tag">Field Ops · ' + (kind === 'sos1' ? 'Trucks & S1 classes' : kind === 'sos2' ? 'S2 interpolation' : 'S1 + big‑M') + '</span><h2>' + (cfg.title || 'Tariffs') + '</h2>' +
      '<div id="task"></div><div class="fb" id="fb"></div><div class="row" style="margin-top:10px"><button class="btn small ghost" id="hint">Hint (−€40)</button></div>' +
      UI.brief('tariff-' + kind + (cfg.trap ? '-trap' : ''), briefs[kind], true) + '</div>';
    UI.wirePaid(root, api);
    var ch = root.querySelector('#ch'), task = root.querySelector('#task'), fb = root.querySelector('#fb'), tbl = root.querySelector('#tbl'), leg = root.querySelector('#leg'), ctitle = root.querySelector('#ctitle');
    root.querySelector('#hint').onclick = function () { if (!hintText) return api.fb(fb, 'No hint needed here: read the narration and press the button.', ''); api.hint(); api.fb(fb, '<b>Hint:</b> ' + hintText, ''); };
    function role(r) { return '<span class="role">' + r + '</span>'; }
    function say(h) { return '<div class="say"><div class="who">THE PROFESSOR SHOWS</div>' + h + '</div>'; }
    function inp(id, label) { return '<label>' + label + ' <input class="num" id="' + id + '" inputmode="decimal" aria-label="' + label.replace(/<[^>]+>/g, '') + '"></label>'; }
    function val(id) { var e = task.querySelector('#' + id); return e ? num(e.value) : NaN; }
    function enter(btn) { task.querySelectorAll('input.num').forEach(function (e) { e.onkeydown = function (ev) { if (ev.key === 'Enter') task.querySelector('#' + btn).click(); }; }); var f = task.querySelector('input.num'); if (f) f.focus({ preventScroll: true }); }
    function next() { step++; sub2 = 0; picked = []; y = null; fb.className = 'fb'; fb.innerHTML = ''; render(); }
    function wrong(msg) { api.mistake(); api.fb(fb, msg, 'bad'); }
    function good(msg) { api.fb(fb, msg, 'good'); }

    // ======================= SOS1: trucks and vehicle classes =======================
    function renderSos1() {
      var T = tasks[step];
      if (!T) return finish();
      var cl = cfg.classes;
      if (T.t === 'truck') {
        var N = trucks(T.Q, cfg.K), steps = [];
        for (var n = 1; n * cfg.K <= cfg.xmaxT; n++) steps.push([(n - 1) * cfg.K, n * cfg.K, n * cfg.P, n + (n === 1 ? ' truck' : ' trucks')]);
        ctitle.innerHTML = 'Per‑truck tariff: K = ' + cfg.K + ' t per truck, P = €' + cfg.P + ' per truck';
        ch.innerHTML = chart({ xmax: cfg.xmaxT, ymax: (cfg.xmaxT / cfg.K) * cfg.P * 1.1, steps: steps, Q: T.Q, hi: T.role === 'I DO' || sub2 ? N - 1 : null, aria: 'Per-truck tariff, freight in € against tonnes' });
        leg.innerHTML = '<span><b>bar</b> = € for that many trucks</span><span>K = ' + cfg.K + ' t per truck</span><span>P = €' + cfg.P + ' per truck trip</span>';
        tbl.innerHTML = '';
        if (T.role === 'I DO') {
          hintText = '';
          task.innerHTML = role('I DO') + '<h3>' + T.rel + ': Q = ' + T.Q + ' t</h3>' + say('<p>One truck carries K = ' + cfg.K + ' t and costs P = €' + cfg.P + ' per trip, full or half empty.</p>' +
            '<p class="mono">N·K ≥ Q  →  N ≥ ' + T.Q + ' / ' + cfg.K + ' = ' + T.Q / cfg.K + '</p><p>Trucks come whole, so N is an <b>integer</b> variable: N = <b>' + N + '</b>. AURA\'s ' + T.Q / cfg.K + ' trucks would leave ' + r2(T.Q - Math.floor(T.Q / cfg.K) * cfg.K) + ' t on the ramp.</p>' +
            '<p class="mono">F = N·P = ' + N + ' · ' + cfg.P + ' = €' + N * cfg.P + '</p><p>The last truck carries only ' + r2(T.Q - (N - 1) * cfg.K) + ' t, and we still pay its full €' + cfg.P + '.</p>') +
            '<button class="btn" id="ok">Next ▸ your turn</button>';
          task.querySelector('#ok').onclick = next;
          return;
        }
        hintText = 'Divide Q by K. If the result is not whole, round <b>up</b>; if it is whole, keep it. Then multiply N by P.';
        if (!sub2) {
          task.innerHTML = role(T.role) + '<h3>' + T.rel + ': Q = ' + T.Q + ' t</h3><p>Smallest whole N with N · ' + cfg.K + ' ≥ ' + T.Q + '. How many trucks?</p><div class="ins">' + inp('n', 'N =') + '<button class="btn" id="ok">Book trucks</button></div>';
          enter('ok');
          task.querySelector('#ok').onclick = function () {
            var v = val('n');
            if (v !== Math.round(v)) return wrong('Trucks come whole. AURA booked fractions all quarter; Mila cannot drive ' + v + ' of a truck. N is an integer variable.');
            if (v * cfg.K < T.Q) return wrong(v + ' trucks carry ' + v * cfg.K + ' t, but ' + T.Q + ' t must move. N·K ≥ Q is violated.');
            if (v > N) return wrong(v + ' · ' + cfg.K + ' = ' + v * cfg.K + ' t is enough, but so is ' + N + ' · ' + cfg.K + ' = ' + N * cfg.K + ' t. The constraint is ≥, so a truck filled exactly to ' + cfg.K + ' t is fine, and the minimiser books the fewest trucks.');
            sub2 = 1; good(N + ' trucks: ' + N + ' · ' + cfg.K + ' = ' + N * cfg.K + ' t ≥ ' + T.Q + ' t. ' + (N * cfg.K === T.Q ? 'Every truck leaves full.' : '')); render();
          };
        } else {
          task.innerHTML = role(T.role) + '<h3>' + T.rel + ': Q = ' + T.Q + ' t, N = ' + N + '</h3><p>What does the exchange charge?</p><div class="ins">' + inp('f', 'F (€) =') + '<button class="btn" id="ok">Pay</button></div>';
          enter('ok');
          task.querySelector('#ok').onclick = function () {
            var v = val('f');
            if (!near(v, N * cfg.P, 0.01)) return wrong('The freight is per truck: N trucks times P = €' + cfg.P + ' each. It does not depend on the tonnes inside.');
            next(); good('€' + N * cfg.P + ' for ' + T.Q + ' t. ' + (N * cfg.K === T.Q ? 'Full trucks: the cheapest a tonne gets on this tariff.' : ''));
          };
        }
        return;
      }
      // vehicle classes (S1 set)
      var best = vclass(cl, T.Q), stp = cl.map(function (c, k) { return [k ? cl[k - 1].R : 0, c.R, c.P, 'class ' + c.n]; });
      ctitle.innerHTML = 'Vehicle classes: fee in € by load class';
      ch.innerHTML = chart({ xmax: cfg.xmaxC, ymax: cl[cl.length - 1].P * 1.15, steps: stp, Q: T.Q, hi: T.role === 'I DO' ? best : null, aria: 'Vehicle class tariff, fee in € against tonnes' });
      leg.innerHTML = '<span><b>bar</b> = fee per vehicle (€)</span><span>R<sub>k</sub> = max load of class k (t)</span><span>y<sub>k</sub> = 1: class k booked</span>';
      var showLegal = T.role !== 'YOU DO';
      tbl.innerHTML = '<table class="tb"><tr><th>class k</th><th>carries up to R<sub>k</sub></th><th>fee P<sub>k</sub></th>' + (showLegal ? '<th>R<sub>k</sub> ≥ ' + T.Q + ' t?</th>' : '') + '<th>y<sub>k</sub></th></tr>' +
        cl.map(function (c, k) {
          var on = T.role === 'I DO' ? k === best : (y && y[k]);
          return '<tr class="' + (on ? 'pick' : '') + '"><td>' + c.n + '</td><td>' + c.R + ' t</td><td>€' + c.P + '</td>' + (showLegal ? '<td>' + (c.R >= T.Q ? 'yes' : 'no, too small') + '</td>' : '') + '<td>' + (T.role === 'I DO' ? (k === best ? 1 : 0) : (y ? y[k] : 0)) + '</td></tr>';
        }).join('') + '</table>';
      if (T.role === 'I DO') {
        hintText = '';
        task.innerHTML = role('I DO') + '<h3>' + T.rel + ': Q = ' + T.Q + ' t</h3>' + say('<p>The exchange now prices whole vehicles by class. One binary per class: y<sub>I</sub>, …, y<sub>IV</sub>. They form an <b>S1 set</b>: <span class="mono">y<sub>I</sub> + y<sub>II</sub> + y<sub>III</sub> + y<sub>IV</sub> = 1</span>, exactly one vehicle.</p>' +
          '<p>Capacity: <span class="mono">Q ≤ Σ R<sub>k</sub>·y<sub>k</sub></span>. Class I carries only ' + cl[0].R + ' t &lt; ' + T.Q + ' t, so y<sub>I</sub> = 1 would break it.</p>' +
          '<p>Classes ' + cl.slice(best).map(function (c) { return c.n; }).join(', ') + ' are all big enough. The objective Σ P<sub>k</sub>·y<sub>k</sub> is minimised, so the model books the cheapest of them: class <b>' + cl[best].n + '</b>, y = (' + cl.map(function (_, k) { return k === best ? 1 : 0; }).join(', ') + '), freight <b>€' + cl[best].P + '</b>.</p>') +
          '<button class="btn" id="ok">Next ▸ your turn</button>';
        task.querySelector('#ok').onclick = next;
        return;
      }
      if (!y) y = cl.map(function () { return 0; });
      hintText = 'Strike every class whose R<sub>k</sub> is below Q. Of the rest, the cheapest wins. Exactly one y<sub>k</sub> = 1.';
      task.innerHTML = role(T.role) + '<h3>' + T.rel + ': Q = ' + T.Q + ' t</h3><p>' + (T.role === 'WE DO' ? 'Set y<sub>k</sub> by clicking the classes (click again to clear). The capacity column helps. ' : 'Set y<sub>k</sub> yourself; no helper column now. ') + 'Then type the freight.</p>' +
        '<div class="ycls">' + cl.map(function (c, k) { return '<button class="btn ghost' + (y[k] ? ' on' : '') + '" data-k="' + k + '" aria-pressed="' + !!y[k] + '">y<sub>' + c.n + '</sub> = ' + y[k] + '</button>'; }).join('') + '</div>' +
        '<p class="mono">y = (' + y.join(', ') + ')   Σ y = ' + y.reduce(function (a, b) { return a + b; }, 0) + '</p><div class="ins">' + inp('f', 'F (€) =') + '<button class="btn" id="ok">Book vehicle</button></div>';
      task.querySelectorAll('.ycls .btn').forEach(function (b) { b.onclick = function () { var k = +b.dataset.k, keep = task.querySelector('#f').value; y[k] = 1 - y[k]; render(); task.querySelector('#f').value = keep; }; });
      enter('ok');
      task.querySelector('#ok').onclick = function () {
        var on = []; y.forEach(function (v, k) { if (v) on.push(k); });
        if (on.length !== 1) return wrong(on.length ? 'Σ y = ' + on.length + '. An S1 set allows exactly one non‑zero member: one vehicle per relation, not ' + on.map(function (k) { return cl[k].n; }).join(' + ') + '.' : 'Σ y = 0: no vehicle booked, so the ' + T.Q + ' t stay in the yard. The S1 constraint demands Σ y<sub>k</sub> = 1.');
        var k = on[0];
        if (cl[k].R < T.Q) return wrong('Class ' + cl[k].n + ' carries at most ' + cl[k].R + ' t. Q ≤ Σ R<sub>k</sub>y<sub>k</sub> = ' + cl[k].R + ' is violated by ' + T.Q + ' t.');
        if (k !== best) return wrong('Class ' + cl[k].n + ' is legal, but class ' + cl[best].n + ' also carries ' + T.Q + ' t (R = ' + cl[best].R + ' t' + (cl[best].R === T.Q ? ', and "≤" allows equality' : '') + ') for less. The model minimises Σ P<sub>k</sub>y<sub>k</sub>.');
        if (!near(val('f'), cl[k].P, 0.01)) return wrong('With y<sub>' + cl[k].n + '</sub> = 1 the objective Σ P<sub>k</sub>·y<sub>k</sub> keeps only one fee: read P<sub>' + cl[k].n + '</sub> in the table.');
        next(); good('Class ' + cl[k].n + ' for ' + T.Q + ' t: €' + cl[k].P + '. ' + (cl[best].R === T.Q ? 'Loaded to the last kilo, and legal.' : 'The smaller classes would overload; the bigger ones only cost more.'));
      };
    }

    // ======================= S1 + big-M: degressive (and the S-curve trap) =======================
    function renderDeg() {
      var T = tasks[step];
      if (!T) return finish();
      var xs = cfg.xs, ys = cfg.ys, Q = T.Q, nI = xs.length - 1, pick = s1Pick(xs, ys, Q), truek = seg(xs, Q), F = pwl(xs, ys, Q), M = cfg.M || 2000;
      var legal = []; for (var k = 0; k < nI; k++) if (xs[k + 1] >= Q) legal.push(k);
      function zfTxt(k) { var L = line(xs, ys, k); return r2(L.a) + ' ' + (L.b < 0 ? '−' : '+') + ' ' + r2(Math.abs(L.b)) + '·Q'; }
      ctitle.innerHTML = cfg.chartTitle || 'Tariff in € with its substitute lines';
      var showPick = T.role === 'I DO' || sub2 >= 2;
      ch.innerHTML = chart({ xmax: xs[nI], ymax: cfg.ymax, xs: xs, ys: ys, ext: true, hi: truek, hi2: showPick && pick.k !== truek ? pick.k : null, Q: Q, smooth: cfg.smooth,
        pt: showPick ? [Q, F, 'curve ' + eur(F)] : null, pt2: showPick && pick.k !== truek ? [Q, pick.v, 'model ' + eur(pick.v)] : null });
      leg.innerHTML = '<span><b style="color:#1d4e5a">━</b> tariff F(Q) in €</span><span><b style="color:#6b7a80">╌</b> ZF<sub>k</sub> = piece k extended</span><span>S<sub>k</sub> = breakpoint (t)</span><span style="color:#d2452f">┆ Q = this load</span>';
      var filled = T.role === 'I DO' || sub2 >= 2 || (T.role === 'WE DO' && sub2 >= 1);
      tbl.innerHTML = '<table class="tb"><tr><th>k</th><th>interval I<sub>k</sub> (t)</th><th>ZF<sub>k</sub>(Q) in €</th><th>R<sub>k</sub> ≥ ' + Q + '?</th><th>ZF<sub>k</sub>(' + Q + ')</th></tr>' +
        xs.slice(0, nI).map(function (_, k) {
          var ok = xs[k + 1] >= Q, on = (T.role === 'I DO' || sub2 >= 2) ? k === pick.k : false;
          return '<tr data-k="' + k + '" class="' + (on ? 'pick' : '') + (ok ? '' : ' no') + (T.role !== 'I DO' && sub2 === 1 && ok ? ' sel' : '') + '"><td>' + (k + 1) + '</td><td>[' + xs[k] + ', ' + xs[k + 1] + ']</td><td class="mono">' + zfTxt(k) + '</td><td>' + (ok ? 'yes' : 'no: y<sub>' + (k + 1) + '</sub> = 0') + '</td><td>' + (ok ? (filled ? eur(zf(xs, ys, k, Q)) : '?') : '—') + '</td></tr>';
        }).join('') + '</table>';
      function narrateEnd() {
        if (pick.k === truek) return 'The model charges ' + eur(pick.v) + ', exactly the tariff curve at ' + Q + ' t. On a degressive tariff the true piece is the lowest line on its own interval, and lines further right are legal but dearer.';
        return 'The model charges <b>' + eur(pick.v) + '</b> (line ' + (pick.k + 1) + '). The curve says <b>' + eur(F) + '</b> (line ' + (truek + 1) + '). Under‑charged by ' + eur(F - pick.v) + ': on the rising, convex part the next line lies <i>below</i> the true one, and Q ≤ R<sub>k</sub> cannot stop it. The S1 trick only works while the curve bends downwards.';
      }
      if (T.role === 'I DO') {
        hintText = '';
        task.innerHTML = role('I DO') + '<h3>' + T.rel + ': Q = ' + Q + ' t</h3>' + say(
          '<p>One y<sub>k</sub> per interval, an S1 set: Σ y<sub>k</sub> = 1. Constraint <span class="mono">Q ≤ Σ R<sub>k</sub>y<sub>k</sub></span> rules out intervals ending left of Q: ' +
          (legal[0] > 0 ? 'interval' + (legal[0] > 1 ? 's 1–' + legal[0] : ' 1') + ' (R = ' + xs.slice(1, legal[0] + 1).join(', ') + ' t &lt; ' + Q + ' t).' : 'none here.') + '</p>' +
          '<p>Freight row per interval: <span class="mono">b ≥ ZF<sub>k</sub>(Q) − (1 − y<sub>k</sub>)·M</span>, M = €' + M + '. If y<sub>k</sub> = 0 the row reads b ≥ (something − ' + M + '): no bite. Only the chosen line counts.</p>' +
          '<p class="mono">' + legal.map(function (k) { var L = line(xs, ys, k); return 'ZF' + sub(k + 1) + '(' + Q + ') = ' + r2(L.a) + ' + ' + r2(L.b) + '·' + Q + ' = ' + f2(zf(xs, ys, k, Q)); }).join('<br>') + '</p>' +
          '<p>b → min, so the model sets y<sub>' + (pick.k + 1) + '</sub> = 1 and b = <b>' + eur(pick.v) + '</b>.</p><p>' + narrateEnd() + '</p>') +
          '<button class="btn" id="ok">Next ▸ your turn</button>';
        task.querySelector('#ok').onclick = next;
        return;
      }
      if (T.role === 'WE DO' && sub2 === 0) {
        hintText = 'Put Q = ' + Q + ' into each formula in the table: a + b·' + Q + '. Only the rows marked "yes" need a value.';
        task.innerHTML = role('WE DO') + '<h3>' + T.rel + ': Q = ' + Q + ' t</h3><p>' + (cfg.trap ? 'Same trick, new curve. ' : '') + 'Rows with R<sub>k</sub> &lt; ' + Q + ' t are already out. Evaluate the legal substitute lines at Q = ' + Q + ' t (in €, two decimals are fine):</p>' +
          '<div class="ins">' + legal.map(function (k) { return inp('z' + k, 'ZF' + sub(k + 1) + '(' + Q + ') ='); }).join('') + '<button class="btn" id="ok">Fill the table</button></div>';
        enter('ok');
        task.querySelector('#ok').onclick = function () {
          for (var i = 0; i < legal.length; i++) {
            var k = legal[i], L = line(xs, ys, k), v = val('z' + k);
            if (!near(v, zf(xs, ys, k, Q), 0.06)) return wrong('ZF' + sub(k + 1) + '(' + Q + ') = ' + r2(L.a) + ' + ' + r2(L.b) + ' · ' + Q + '. ' + (near(v, L.b * Q, 0.06) ? 'You forgot the intercept ' + r2(L.a) + '.' : 'Multiply first, then add.'));
          }
          sub2 = 1; good('Table filled. Now: which y<sub>k</sub> does the minimiser set to 1?'); render();
        };
        return;
      }
      if (sub2 <= 1) {
        hintText = 'The model does not know which piece is "true". It only makes b as small as allowed: the smallest value among the legal rows.';
        task.innerHTML = role(T.role) + '<h3>' + T.rel + ': Q = ' + Q + ' t</h3><p>' + (T.role === 'YOU DO' ? 'Alone now. ' : '') + 'Click the legal row the <b>model</b> chooses (y<sub>k</sub> = 1), then type the freight b it charges.</p>' +
          '<p class="mono" id="ysel">y<sub>k</sub> = 1 for k = ' + (y === null ? '?' : y + 1) + '</p><div class="ins">' + inp('b', 'b (€) =') + '<button class="btn" id="ok">Charge</button></div>';
        if (sub2 === 0) { sub2 = 1; render(); return; }
        tbl.querySelectorAll('tr[data-k]').forEach(function (tr) {
          tr.classList.add('sel'); tr.tabIndex = 0;
          tr.onclick = tr.onkeydown = function (e) { if (e.type === 'keydown' && e.key !== 'Enter') return; y = +tr.dataset.k; tbl.querySelectorAll('tr').forEach(function (t2) { t2.classList.toggle('pick', t2 === tr); }); task.querySelector('#ysel').innerHTML = 'y<sub>k</sub> = 1 for k = ' + (y + 1); };
        });
        enter('ok');
        task.querySelector('#ok').onclick = function () {
          if (y === null) return api.fb(fb, 'Click a row in the table first: that sets its y<sub>k</sub> = 1.', 'bad');
          if (xs[y + 1] < Q) return wrong('Interval ' + (y + 1) + ' ends at ' + xs[y + 1] + ' t, left of Q = ' + Q + ' t. Q ≤ Σ R<sub>k</sub>y<sub>k</sub> forbids it.');
          if (y !== pick.k) return wrong(cfg.trap && y === truek ? 'That is the true piece, and a human would pick it. The model is not human: line ' + (pick.k + 1) + ' is also legal and gives a smaller b. Minimisation takes it.' : 'Legal, but line ' + (pick.k + 1) + ' gives a smaller b, and b is minimised.');
          if (!near(val('b'), pick.v, 0.06)) return wrong('With y<sub>' + (y + 1) + '</sub> = 1 only row ' + (y + 1) + ' bites: b = ZF' + sub(y + 1) + '(' + Q + ').');
          sub2 = 2; render(); good(narrateEnd());
          if (cfg.trap) api.toast && api.toast('S1 trick broken: under-charged by ' + eur(F - pick.v));
        };
        return;
      }
      hintText = '';
      task.innerHTML = '<button class="btn" id="ok">' + (step + 1 < tasks.length ? 'Next load ▸' : 'Wrap up ▸') + '</button>';
      task.querySelector('#ok').onclick = next;
    }

    // ======================= SOS2 =======================
    function renderSos2() {
      var T = tasks[step];
      if (!T) return finish();
      var C = T.lect ? cfg.lect : cfg.curve, xs = C.xs, ys = C.ys, Q = T.Q, k = seg(xs, Q), L = lam(xs, Q), F = pwl(xs, ys, Q);
      ctitle.innerHTML = C.title;
      var ch0 = T.cheat ? chord(xs, ys, T.a, T.b, Q) : null, done = sub2 >= 3;
      ch.innerHTML = chart({ xmax: xs[xs.length - 1], ymax: C.ymax, xs: xs, ys: ys, Q: Q, smooth: C.smooth, click: !T.cheat && T.role !== 'I DO' && sub2 === 0,
        pick: T.cheat ? [T.a, T.b] : (T.role === 'I DO' || sub2 > 0 ? [k, k + 1] : picked), chord: T.cheat ? [T.a, T.b] : null,
        pt: (T.role === 'I DO' || done || (T.cheat && sub2 >= 2)) ? [Q, F, 'S2 ' + eur(F)] : null, pt2: T.cheat && sub2 >= 2 ? [Q, ch0.v, 'AURA ' + eur(ch0.v)] : null });
      leg.innerHTML = '<span><b style="color:#1d4e5a">━</b> tariff in € (straight between breakpoints)</span>' + (C.smooth ? '<span><b style="color:#6b7a80">┈</b> exact curve</span>' : '') + '<span>S<sub>k</sub> = breakpoint</span><span style="color:#d2452f">┆ Q = this load</span>';
      tbl.innerHTML = '<table class="tb"><tr><th>k</th>' + xs.map(function (_, i) { return '<th>S' + sub(i + 1) + '</th>'; }).join('') + '</tr><tr><th>load (t)</th>' + xs.map(function (x) { return '<td>' + x + '</td>'; }).join('') + '</tr><tr><th>F (€)</th>' + ys.map(function (v) { return '<td>' + f2(v) + '</td>'; }).join('') + '</tr></table>';
      var head = role(T.cheat ? 'AURA\'S SHORTCUT' : T.role) + '<h3>' + C.rel + ': Q = ' + Q + ' t</h3>';
      if (T.role === 'I DO') {
        hintText = '';
        task.innerHTML = head + say('<p>Q = ' + Q + ' t lies between S' + sub(k + 1) + ' = ' + xs[k] + ' t and S' + sub(k + 2) + ' = ' + xs[k + 1] + ' t: neighbours. Write Q as their mix:</p>' +
          '<p class="mono">' + Q + ' = λ' + sub(k + 1) + '·' + xs[k] + ' + λ' + sub(k + 2) + '·' + xs[k + 1] + ',  λ' + sub(k + 1) + ' + λ' + sub(k + 2) + ' = 1</p>' +
          '<p class="mono">λ' + sub(k + 2) + ' = (' + Q + ' − ' + xs[k] + ') / (' + xs[k + 1] + ' − ' + xs[k] + ') = ' + (Q - xs[k]) + '/' + (xs[k + 1] - xs[k]) + ' = ' + f2(L[1]) + '<br>λ' + sub(k + 1) + ' = 1 − ' + f2(L[1]) + ' = ' + f2(L[0]) + ' = ' + lf(L[0]) + '</p>' +
          '<p>The same weights mix the freights:</p><p class="mono">F ≈ ' + lf(L[0]) + '·' + f2(ys[k]) + ' + ' + lf(L[1]) + '·' + f2(ys[k + 1]) + ' = ' + f2(L[0] * ys[k]) + ' + ' + f2(L[1] * ys[k + 1]) + ' = <b>' + eur(F) + '</b></p>' +
          '<p>Every other λ is 0. That is the S2 rule: at most two members non‑zero, and they must be neighbours.</p>') + '<button class="btn" id="ok">Next ▸ your turn</button>';
        task.querySelector('#ok').onclick = next;
        return;
      }
      if (T.cheat) {
        var a = T.a, b = T.b;
        if (sub2 === 0) {
          hintText = 'Same formula as before, just with the far‑apart pair: λ' + sub(b + 1) + ' = (Q − S' + sub(a + 1) + ') / (S' + sub(b + 1) + ' − S' + sub(a + 1) + ').';
          task.innerHTML = head + '<p>AURA ran the network <b>without</b> the S2 rule: λ only had to add up to 1. For this relation it chose S' + sub(a + 1) + ' = ' + xs[a] + ' t and S' + sub(b + 1) + ' = ' + xs[b] + ' t (red line), skipping the breakpoints in between.</p>' +
            '<p class="mono">' + Q + ' = λ' + sub(a + 1) + '·' + xs[a] + ' + λ' + sub(b + 1) + '·' + xs[b] + '</p><div class="ins">' + inp('lb', 'λ' + sub(b + 1) + ' =') + '<button class="btn" id="ok">Check</button></div><p class="muted" style="font-size:14px">Fractions like 3/8 are fine.</p>';
          enter('ok');
          task.querySelector('#ok').onclick = function () {
            if (!near(val('lb'), ch0.lb, 0.01)) return wrong('Solve ' + Q + ' = λ·' + xs[b] + ' + (1 − λ)·' + xs[a] + ' for λ: the distance from S' + sub(a + 1) + ' to Q, over the distance from S' + sub(a + 1) + ' to S' + sub(b + 1) + '.');
            sub2 = 1; good('λ' + sub(b + 1) + ' = ' + lf(ch0.lb) + ', λ' + sub(a + 1) + ' = ' + lf(ch0.la) + '. The tonnes add up: the mix is a legal LP point.'); render();
          };
        } else if (sub2 === 1) {
          hintText = 'F = λ' + sub(a + 1) + '·F(S' + sub(a + 1) + ') + λ' + sub(b + 1) + '·F(S' + sub(b + 1) + '), with the freights from the table.';
          task.innerHTML = head + '<p>λ' + sub(a + 1) + ' = ' + lf(ch0.la) + ', λ' + sub(b + 1) + ' = ' + lf(ch0.lb) + '. What freight does AURA\'s model book for ' + Q + ' t?</p><div class="ins">' + inp('f', 'F (€) =') + '<button class="btn" id="ok">Check</button></div>';
          enter('ok');
          task.querySelector('#ok').onclick = function () {
            if (!near(val('f'), ch0.v, 0.06)) return wrong('Mix the two freights from the table with the weights: ' + lf(ch0.la) + '·' + f2(ys[a]) + ' + ' + lf(ch0.lb) + '·' + f2(ys[b]) + '.');
            sub2 = 2; render();
            good('AURA books <b>' + eur(ch0.v) + '</b>. The curve charges <b>' + eur(F) + '</b>. The red chord cuts under the bend, so the budget is ' + eur(F - ch0.v) + ' short on this relation alone. A minimiser loves that chord; only the S2 rule (non‑zero λ must be neighbours) forbids it.');
          };
        } else {
          hintText = '';
          task.innerHTML = head + '<p>Vane\'s invoice follows the curve, not AURA\'s chord. Without S2, the LP slides under every bend that curves downward and reports freight nobody will ever charge.</p><button class="btn" id="ok">Next ▸</button>';
          task.querySelector('#ok').onclick = next;
        }
        return;
      }
      var we = T.role === 'WE DO';
      if (sub2 === 0) {
        hintText = 'Find the breakpoint just left of ' + Q + ' t and the one just right of it in the table.';
        task.innerHTML = head + '<p>' + (we ? 'Click the two <b>neighbouring</b> breakpoints that enclose Q = ' + Q + ' t (on the chart or below).' : 'Alone now: pick the breakpoints.') + '</p>' +
          '<div class="bps">' + xs.map(function (x, i) { return '<button class="btn ghost' + (picked.indexOf(i) >= 0 ? ' on' : '') + '" data-k="' + i + '" aria-pressed="' + (picked.indexOf(i) >= 0) + '">S' + sub(i + 1) + ' · ' + x + ' t</button>'; }).join('') + '</div>';
        var pickBp = function (i) {
          var p = picked.indexOf(i); if (p >= 0) picked.splice(p, 1); else picked.push(i);
          if (picked.length < 2) return render();
          var lo = Math.min(picked[0], picked[1]), hi = Math.max(picked[0], picked[1]);
          picked = [];
          if (!(xs[lo] <= Q && Q <= xs[hi])) { render(); return wrong('Q = ' + Q + ' t is not between ' + xs[lo] + ' t and ' + xs[hi] + ' t. A mix of two loads always lies between them.'); }
          if (hi - lo !== 1) { render(); return wrong('S' + sub(lo + 1) + ' and S' + sub(hi + 1) + ' enclose ' + Q + ' t, but they are not neighbours. That is exactly AURA\'s trick: the mix then lies on a chord, not on the tariff. S2: the two non‑zero λ must be adjacent.'); }
          sub2 = 1; good('S' + sub(lo + 1) + ' = ' + xs[lo] + ' t and S' + sub(hi + 1) + ' = ' + xs[hi] + ' t: neighbours around ' + Q + ' t.'); render();
        };
        task.querySelectorAll('.bps .btn').forEach(function (bt) { bt.onclick = function () { pickBp(+bt.dataset.k); }; });
        ch.querySelectorAll('g[data-k]').forEach(function (g) { g.onclick = function () { pickBp(+g.getAttribute('data-k')); }; });
        return;
      }
      if (sub2 === 1) {
        hintText = 'λ' + sub(k + 2) + ' = (Q − S' + sub(k + 1) + ') / (S' + sub(k + 2) + ' − S' + sub(k + 1) + '), and λ' + sub(k + 1) + ' = 1 − λ' + sub(k + 2) + '.';
        task.innerHTML = head + '<p>Type the weights' + (we ? ' so that ' + Q + ' t = λ' + sub(k + 1) + '·' + xs[k] + ' t + λ' + sub(k + 2) + '·' + xs[k + 1] + ' t and λ' + sub(k + 1) + ' + λ' + sub(k + 2) + ' = 1' : '') + ':</p>' +
          (we ? '<p class="mono">λ' + sub(k + 2) + ' = (' + Q + ' − ' + xs[k] + ') / (' + xs[k + 1] + ' − ' + xs[k] + ')</p>' : '') +
          '<div class="ins">' + inp('l1', 'λ' + sub(k + 1) + ' =') + inp('l2', 'λ' + sub(k + 2) + ' =') + '<button class="btn" id="ok">Check</button></div><p class="muted" style="font-size:14px">Fractions like 2/5 are fine.</p>';
        enter('ok');
        task.querySelector('#ok').onclick = function () {
          var a1 = val('l1'), a2 = val('l2');
          if (near(a1, L[1], 0.01) && near(a2, L[0], 0.01) && Math.abs(L[0] - L[1]) > 0.01) return wrong('Swapped. The weight belongs to the breakpoint Q is <i>closer</i> to: ' + Q + ' t is nearer to ' + (L[1] > L[0] ? xs[k + 1] : xs[k]) + ' t, so that λ is the bigger one.');
          if (!near(a1 + a2, 1, 0.01)) return wrong('λ' + sub(k + 1) + ' + λ' + sub(k + 2) + ' = ' + f2(a1 + a2) + '. The weights of a convex combination add up to 1.');
          if (!near(a2, L[1], 0.01)) return wrong('Check the tonnes: ' + f2(a1) + '·' + xs[k] + ' + ' + f2(a2) + '·' + xs[k + 1] + ' = ' + f2(a1 * xs[k] + a2 * xs[k + 1]) + ' t, not ' + Q + ' t.');
          sub2 = 2; good('λ' + sub(k + 1) + ' = ' + lf(L[0]) + ', λ' + sub(k + 2) + ' = ' + lf(L[1]) + ': ' + lf(L[0]) + '·' + xs[k] + ' + ' + lf(L[1]) + '·' + xs[k + 1] + ' = ' + Q + ' t.'); render();
        };
        return;
      }
      if (sub2 === 2) {
        hintText = 'F ≈ λ' + sub(k + 1) + '·F(S' + sub(k + 1) + ') + λ' + sub(k + 2) + '·F(S' + sub(k + 2) + '). The two freights are in the table.';
        task.innerHTML = head + '<p>λ' + sub(k + 1) + ' = ' + lf(L[0]) + ', λ' + sub(k + 2) + ' = ' + lf(L[1]) + '. What freight does the model charge?</p>' +
          (we ? '<p class="mono">F ≈ ' + lf(L[0]) + '·' + f2(ys[k]) + ' + ' + lf(L[1]) + '·' + f2(ys[k + 1]) + '</p>' : '') + '<div class="ins">' + inp('f', 'F (€) =') + '<button class="btn" id="ok">Check</button></div>';
        enter('ok');
        task.querySelector('#ok').onclick = function () {
          if (!near(val('f'), F, 0.06)) return wrong('Use the same weights on the freights (row F in the table), not on the tonnes: ' + lf(L[0]) + '·F(S' + sub(k + 1) + ') + ' + lf(L[1]) + '·F(S' + sub(k + 2) + ').');
          sub2 = 3; render(); good('F(' + Q + ' t) ≈ <b>' + eur(F) + '</b>. ' + (T.say || ''));
        };
        return;
      }
      hintText = '';
      task.innerHTML = '<button class="btn" id="ok">' + (step + 1 < tasks.length ? 'Next ▸' : 'Wrap up ▸') + '</button>';
      task.querySelector('#ok').onclick = next;
    }

    function finish() {
      hintText = '';
      var html = '', N = cfg.net;
      if (N) html += '<div class="calc">' + N.html + '</div>';
      task.innerHTML = html + '<button class="btn" id="fin">' + (cfg.finBtn || 'Continue ▸') + '</button>' + Content.ui.recap(cfg.recap);
      task.querySelector('#fin').onclick = api.done;
    }
    function render() { if (kind === 'sos1') renderSos1(); else if (kind === 'degressive') renderDeg(); else renderSos2(); if (api.focus) api.focus(task.querySelector('input,button') || task); }
    render();
  };
  G.modes.tariff.core = core;
})();
