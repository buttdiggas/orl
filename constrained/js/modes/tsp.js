/* Field Ops: TSP on the Rhine-Ruhr instance (a classic textbook example).
   G.modes.subtour   : AURA solves with R1/R2 only (assignment relaxation, 262 = six 2-city loops).
                       The player picks a short cycle S and adds the short-cycle cut  sum_{i,j in S} x_ij <= |S|-1
                       (short-cycle prevention); AURA re-solves live (ORSolver.solveMILP, 132 binaries,
                       < 30 ms per solve, every cut path ends at 314: see tests/ep10.test.js). Then MTZ (R3).
   G.modes.tourbuild : BONUS / OUTLOOK (beyond the exact model): build a tour by hand, compare with 314 and
                       nearest neighbour 321, optional 2-opt move hint. */
var TSPKit = (function () {
  var names = ['Düsseldorf', 'Wuppertal', 'Hagen', 'Dortmund', 'Bochum', 'Essen', 'Mülheim', 'Duisburg', 'Krefeld', 'Mönchengladbach', 'Köln', 'Leverkusen'];
  var abbr = ['DÜS', 'W', 'HA', 'DO', 'BO', 'E', 'MH', 'DU', 'KR', 'MG', 'K', 'LEV'];
  var upper = [[0, 33, 61, 72, 50, 36, 35, 33, 28, 36, 38, 27], [0, 31, 58, 40, 57, 68, 66, 61, 69, 64, 46], [0, 27, 50, 67, 79, 90, 89, 97, 77, 59],
    [0, 23, 40, 52, 63, 93, 116, 104, 86], [0, 17, 29, 40, 70, 86, 88, 77], [0, 12, 23, 53, 72, 74, 63], [0, 11, 41, 66, 73, 62], [0, 30, 55, 71, 60],
    [0, 25, 66, 55], [0, 70, 63], [0, 18], [0]];
  var n = 12, D = [], i, j, k;
  for (i = 0; i < n; i++) D.push(new Array(n).fill(0));
  for (i = 0; i < n; i++) for (k = 0; k < upper[i].length; k++) { D[i][i + k] = upper[i][k]; D[i + k][i] = upper[i][k]; }
  // geographic positions (lon, lat) for the stylised map only
  var geo = [[6.78, 51.23], [7.15, 51.26], [7.47, 51.36], [7.47, 51.51], [7.22, 51.48], [7.01, 51.46], [6.88, 51.43], [6.76, 51.43], [6.56, 51.33], [6.44, 51.19], [6.96, 50.94], [6.99, 51.03]];
  function km(p) { return [(p[0] - 6.78) * 70, (51.23 - p[1]) * 111]; }
  var arcs = [];
  for (i = 0; i < n; i++) for (j = 0; j < n; j++) if (i !== j) arcs.push([i, j]);

  function model(cuts) { // min sum d_ij x_ij, R1 arrive once, R2 leave once, + short-cycle cuts, x binary
    var A = [], ops = [], b = [];
    for (var v = 0; v < n; v++) {
      A.push(arcs.map(function (a) { return a[1] === v ? 1 : 0; })); ops.push('='); b.push(1); // R1
      A.push(arcs.map(function (a) { return a[0] === v ? 1 : 0; })); ops.push('='); b.push(1); // R2
    }
    (cuts || []).forEach(function (S) {
      A.push(arcs.map(function (a) { return S.indexOf(a[0]) >= 0 && S.indexOf(a[1]) >= 0 ? 1 : 0; })); ops.push('<='); b.push(S.length - 1);
    });
    return { sense: 'min', c: arcs.map(function (a) { return D[a[0]][a[1]]; }), A: A, ops: ops, b: b, int: arcs.map(function () { return true; }) };
  }
  function loops(succ) { // node sets of the cycles, depot loop first, each starting at its smallest city
    var seen = {}, L = [];
    for (var s = 0; s < n; s++) {
      if (seen[s]) continue;
      var c = [], v = s;
      while (!seen[v]) { seen[v] = true; c.push(v); v = succ[v]; }
      L.push(c);
    }
    return L;
  }
  function solve(cuts) {
    var r = ORSolver.solveMILP(model(cuts), { nodeLimit: 4000 });
    if (r.status !== 'optimal') return null;
    var succ = [];
    arcs.forEach(function (a, q) { if (r.x[q] > 0.5) succ[a[0]] = a[1]; });
    return { obj: r.obj, succ: succ, loops: loops(succ), nodes: r.tree.length };
  }
  function tourLen(t) { var s = 0; for (var q = 0; q < t.length; q++) s += D[t[q]][t[(q + 1) % t.length]]; return s; }
  function nearest(start) {
    var t = [start], used = {}; used[start] = true;
    while (t.length < n) {
      var last = t[t.length - 1], best = -1;
      for (var v = 0; v < n; v++) if (!used[v] && (best < 0 || D[last][v] < D[last][best])) best = v;
      t.push(best); used[best] = true;
    }
    return t;
  }
  function best2opt(t) { // best improving move: remove (t[a],t[a+1]) and (t[b],t[b+1]), reverse t[a+1..b]
    var m = t.length, best = null;
    for (var a = 0; a < m - 1; a++) for (var b2 = a + 2; b2 < m; b2++) {
      if (a === 0 && b2 === m - 1) continue;
      var p = t[a], q = t[a + 1], r = t[b2], s = t[(b2 + 1) % m];
      var gain = D[p][q] + D[r][s] - D[p][r] - D[q][s];
      if (gain > 0 && (!best || gain > best.gain)) best = { a: a, b: b2, gain: gain, out: [[p, q], [r, s]], inn: [[p, r], [q, s]] };
    }
    return best;
  }
  function apply2opt(t, mv) { return t.slice(0, mv.a + 1).concat(t.slice(mv.a + 1, mv.b + 1).reverse(), t.slice(mv.b + 1)); }
  return { n: n, D: D, names: names, abbr: abbr, geo: geo, km: km, arcs: arcs, model: model, loops: loops, solve: solve,
    tourLen: tourLen, nearest: nearest, best2opt: best2opt, apply2opt: apply2opt, OPT: 314, NN: 321, RELAX: 262 };
})();
if (typeof module !== 'undefined') module.exports = TSPKit;

(function () {
  if (typeof G === 'undefined') return;
  var K = TSPKit, INK = '#1b1b1e', PAPER = '#efe8da', PETROL = '#1d4e5a', MUSTARD = '#e0a526', TOMATO = '#d2452f', TEAL = '#5cc8c0';
  var RHINE = [[7.03, 50.8], [6.96, 50.94], [6.99, 51.03], [6.9, 51.12], [6.77, 51.2], [6.74, 51.3], [6.73, 51.43], [6.65, 51.55], [6.55, 51.68]];
  var RUHR = [[7.65, 51.43], [7.47, 51.4], [7.3, 51.42], [7.1, 51.39], [6.95, 51.42], [6.84, 51.42], [6.74, 51.44]];

  /* Paint the stylised map. o = { edges:[{a,b,col,dash,label}], sel:{v:true}, tint:{v:col}, onClick } */
  function paint(svg, o) {
    var W = svg.clientWidth || 600, H = svg.clientHeight || 460, pad = 54;
    var pts = K.geo.map(K.km), minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
    pts.forEach(function (p) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); });
    var sc = Math.min((W - 2 * pad) / (maxx - minx), (H - 2 * pad - 20) / (maxy - miny));
    var ox = (W - sc * (maxx - minx)) / 2, oy = (H - sc * (maxy - miny)) / 2 + 10;
    function P(g) { var p = K.km(g); return [ox + (p[0] - minx) * sc, oy + (p[1] - miny) * sc]; }
    var pos = K.geo.map(P), big = W > 560;
    function line(pl) { return pl.map(function (g, q) { var p = P(g); return (q ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' '); }
    var s = '<rect width="' + W + '" height="' + H + '" fill="' + PAPER + '"/>';
    s += '<g fill="#e4dcc8" stroke="#d6cbb2" stroke-width="2"><circle cx="' + (W * 0.82) + '" cy="' + (H * 0.8) + '" r="' + (H * 0.16) + '"/><circle cx="' + (W * 0.12) + '" cy="' + (H * 0.14) + '" r="' + (H * 0.1) + '"/></g>';
    s += '<path d="' + line(RHINE) + '" fill="none" stroke="' + INK + '" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/><path d="' + line(RHINE) + '" fill="none" stroke="' + PETROL + '" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>';
    s += '<path d="' + line(RUHR) + '" fill="none" stroke="' + PETROL + '" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/>';
    s += '<text x="18" y="34" font-family="Oswald,sans-serif" font-size="24" font-weight="700" fill="' + INK + '">RHEIN · RUHR</text><text x="18" y="54" font-size="12" fill="#6b7a80">distances in km</text>';
    (o.edges || []).forEach(function (e) {
      var a = pos[e.a], b = pos[e.b];
      s += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + INK + '" stroke-width="11" stroke-linecap="round"' + (e.dash ? ' stroke-dasharray="2 14"' : '') + '/>';
      s += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + e.col + '" stroke-width="6" stroke-linecap="round"' + (e.dash ? ' stroke-dasharray="2 14"' : '') + '/>';
    });
    (o.edges || []).forEach(function (e) {
      if (e.label === undefined) return;
      var mx = (pos[e.a][0] + pos[e.b][0]) / 2, my = (pos[e.a][1] + pos[e.b][1]) / 2, w = 10 + String(e.label).length * 8;
      s += '<rect x="' + (mx - w / 2) + '" y="' + (my - 11) + '" width="' + w + '" height="22" rx="3" fill="#fff" stroke="' + INK + '" stroke-width="2"/><text x="' + mx + '" y="' + (my + 5) + '" text-anchor="middle" font-size="13" font-weight="600" fill="' + INK + '">' + e.label + '</text>';
    });
    pos.forEach(function (p, v) {
      var fill = (o.sel && o.sel[v]) ? MUSTARD : (o.tint && o.tint[v]) || '#fff', r = 14;
      s += '<g class="city" data-v="' + v + '" style="cursor:pointer" role="button" aria-label="' + K.names[v] + '">';
      s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="26" fill="transparent"/>';
      if (v === 0) s += '<rect x="' + (p[0] - 15) + '" y="' + (p[1] - 11) + '" width="30" height="30" fill="' + INK + '"/><rect x="' + (p[0] - 17) + '" y="' + (p[1] - 15) + '" width="30" height="30" fill="' + (o.sel && o.sel[v] ? TOMATO : MUSTARD) + '" stroke="' + INK + '" stroke-width="4"/><path d="M' + (p[0] - 9) + ' ' + (p[1] + 6) + ' L' + (p[0] - 2) + ' ' + (p[1] - 7) + ' L' + (p[0] + 5) + ' ' + (p[1] + 6) + '" fill="none" stroke="' + INK + '" stroke-width="3"/>';
      else s += '<circle cx="' + (p[0] + 2) + '" cy="' + (p[1] + 4) + '" r="' + r + '" fill="' + INK + '"/><circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + r + '" fill="' + fill + '" stroke="' + INK + '" stroke-width="4"/>' +
        (o.sel && o.sel[v] ? '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (r + 7) + '" fill="none" stroke="' + INK + '" stroke-width="3" stroke-dasharray="5 4"/>' : '') +
        '<text x="' + p[0] + '" y="' + (p[1] + 5) + '" text-anchor="middle" font-size="12" font-weight="600" fill="' + INK + '">' + v + '</text>';
      var below = v === 10 || v === 0 || v === 1 || v === 9 || v === 11 ? 1 : -1, ly = p[1] + below * (v === 0 ? 34 : 30) + (below > 0 ? 4 : 0);
      s += '<text x="' + p[0] + '" y="' + ly + '" text-anchor="middle" font-size="' + (big ? 14 : 12) + '" font-weight="600" fill="' + INK + '" style="paint-order:stroke;stroke:' + PAPER + ';stroke-width:5px">' + (big ? K.names[v] : K.abbr[v]) + '</text></g>';
    });
    if (o.legend) s += '<g font-size="12" fill="' + INK + '">' + o.legend.map(function (L, q) {
      var y = H - 18 - q * 22; return '<rect x="18" y="' + (y - 9) + '" width="26" height="10" fill="' + L[0] + '" stroke="' + INK + '" stroke-width="2"/><text x="52" y="' + y + '">' + L[1] + '</text>';
    }).join('') + '</g>';
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.innerHTML = s;
    svg.querySelectorAll('.city').forEach(function (g) { g.onclick = function () { if (o.onClick) o.onClick(+g.dataset.v); }; });
  }

  function setLabel(S) { return '{' + S.map(function (v) { return K.names[v]; }).join(', ') + '}'; }
  function eqBox(html) { return '<div class="vcard" style="background:#fff;color:#1b1b1e;border-color:#1b1b1e;box-shadow:4px 4px 0 #1b1b1e;margin:8px 0">' + html + '</div>'; }

  // ------------------------------------------------------------------ subtour elimination
  G.modes.subtour = function (root, cfg, api) {
    cfg = cfg || {};
    var E = window.EduKit9;
    var cuts = [], hist = [], sol = K.solve([]), sel = {}, phase = 'i0', S = null, mq = 0, mtzOpen = E.open('h:mtz');
    hist.push(sol.obj);
    var first = sol.loops.filter(function (L) { return L.indexOf(0) < 0; }), demo = first.filter(function (L) { return L.join() === '4,5'; })[0] || first[0];
    function nmS(Sx) { return Sx.map(function (v) { return K.names[v] + ' (' + v + ')'; }).join(', '); }
    root.innerHTML = '<div class="fig e9-fig" style="min-height:480px"><svg></svg></div><div class="panel"><span class="tag">Field Ops · Short‑cycle prevention</span>' +
      '<h2>Six little loops</h2>' +
      '<div id="task"></div><div class="fb" id="fb"></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn small ghost" id="hint">Hint (−€40)</button></div>' +
      '<div class="mono" style="background:#fff;border:2px solid #1b1b1e;border-radius:6px;padding:8px 10px;font-size:14px;line-height:1.6;margin-top:12px">min Z = Σ<sub>i</sub>Σ<sub>j</sub> d(i;j)·x<sub>ij</sub> &nbsp;(km)<br>R1 arrive once · R2 leave once<br><span id="cuts" style="color:#d2452f"></span>x<sub>ij</sub> ∈ {0,1}</div>' +
      '<h3 style="margin-top:12px">AURA\'s value Z per solve (km)</h3><svg id="meter" viewBox="0 0 380 140" style="width:100%;height:auto;display:block;background:#fffdf7;border:2px solid #1b1b1e;border-radius:6px" role="img" aria-label="Objective after each solve"></svg>' +
      E.howto('tsp-meter', 'the km meter', '<p>Each dot is one solve by AURA: its value Z in km, first with R1 + R2 only, then after each cut. A cut only removes options, so Z can only stay or rise. Every value with more than one loop is a <b>lower bound</b>: no real round trip can be shorter. The yellow dot is the first plan with a single loop, the true optimum.</p>') +
      E.brief('tsp-subtour',
        'What is the shortest single round trip (in km) that starts at our Düsseldorf depot, visits all 11 customer cities exactly once and comes back?',
        'AURA solves the model with only R1 and R2. Its answer splits into little loops. For each loop without the depot we add one cut that forbids exactly that loop (but no real tour) and let AURA re‑solve, until one loop is left.',
        ['Read AURA\'s plan on the map: count the loops.', 'Pick one loop without the depot: its cities form the subset S. I show you the first cut, we do the second, you do the rest.', 'Type the right‑hand side |S| − 1 of the cut; AURA re‑solves and the km meter moves.', 'Repeat until one round trip is left, then meet MTZ, the other way to write R3.']) +
      E.howto('tsp-model', 'the model',
        '<div class="mono" style="background:#fff;border:2px solid #1b1b1e;border-radius:6px;padding:8px 10px;font-size:14px;line-height:1.6;margin-bottom:6px">min Z = Σ<sub>i</sub>Σ<sub>j</sub> d(i;j)·x<sub>ij</sub><br>R1 Σ<sub>j</sub> x<sub>ji</sub> = 1 ∀i (arrive once)<br>R2 Σ<sub>j</sub> x<sub>ij</sub> = 1 ∀i (leave once)<br>x<sub>ij</sub> ∈ {0,1}</div>' +
        '<ul><li><b>i, j</b> = the 12 cities, numbered on the map: 0 = Düsseldorf (our depot), 1–11 = customers.</li>' +
        '<li><b>d(i;j)</b> = road distance from i to j in km, e.g. d(4;5) = 17 km Bochum–Essen. <b>Z</b> = total km driven.</li>' +
        '<li><b>x<sub>ij</sub></b> = 1 if the truck drives from i straight to j without a stop, 0 otherwise.</li>' +
        '<li><b>R1</b> in plain words: every city is <b>entered</b> exactly once. <b>R2</b>: every city is <b>left</b> exactly once.</li></ul>' +
        '<p><b>Why six 2‑city loops pass R1 and R2:</b> Düsseldorf → Wuppertal → Düsseldorf enters and leaves each of the two cities exactly once. Do that for six pairs and all 12 cities are satisfied, yet five of the trips never see the depot. Total: 2·(33 + 27 + 17 + 11 + 25 + 18) = 262 km. Nothing in R1/R2 says "one connected trip"; that is R3\'s job.</p>' +
        '<p><b>Map:</b> a tag <span class="e9-key">17 ×2</span> = 17 km, driven there and back. Tomato = loop without the depot (a short cycle); mustard = the loop through the depot.</p>') +
      '</div>';
    var svg = root.querySelector('svg'), task = root.querySelector('#task'), fb = root.querySelector('#fb');

    function draw() {
      var edges = [], tint = {};
      if (sol) sol.loops.forEach(function (L) {
        var depot = L.indexOf(0) >= 0, col = sol.loops.length === 1 ? MUSTARD : depot ? MUSTARD : TOMATO;
        if (L.length === 2) edges.push({ a: L[0], b: L[1], col: col, label: K.D[L[0]][L[1]] + ' ×2' });
        else L.forEach(function (v, q) { var w = L[(q + 1) % L.length]; edges.push({ a: v, b: w, col: col, label: K.D[v][w] }); });
        if (!depot) L.forEach(function (v) { tint[v] = '#f6c9bf'; });
      });
      paint(svg, { edges: edges, sel: sel, tint: tint, onClick: click,
        legend: sol.loops.length > 1 ? [[TOMATO, 'loop without depot = short cycle'], [MUSTARD, 'loop through depot 0'], ['#fff', 'tag = km (×2: there and back)']] : [[MUSTARD, 'one round trip · tags in km']] });
    }
    var ro = new ResizeObserver(draw); ro.observe(svg);

    function meter() {
      var lo = 255, hi = 320, x0 = 46, x1 = 366, y = function (v) { return 112 - (v - lo) / (hi - lo) * 92; };
      var step = hist.length > 1 ? Math.min(52, (x1 - x0) / (hist.length - 1)) : 0, o = '';
      [260, 280, 300, 320].forEach(function (v) { o += '<line x1="' + x0 + '" x2="' + x1 + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#ddd3bf" stroke-width="1"/><text x="' + (x0 - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end" font-size="10" fill="#6b7a80">' + v + '</text>'; });
      o += '<text x="10" y="66" transform="rotate(-90 10 66)" text-anchor="middle" font-size="10" fill="#6b7a80">Z in km</text>';
      o += '<line x1="' + x0 + '" x2="' + x1 + '" y1="' + y(314) + '" y2="' + y(314) + '" stroke="' + MUSTARD + '" stroke-width="1.5" stroke-dasharray="4 4" opacity="' + (sol.loops.length === 1 ? 1 : 0) + '"/>';
      var d = '';
      hist.forEach(function (v, q) { var X = x0 + q * step; d += (q ? 'L' + X + ' ' + y(hist[q - 1]) + ' L' : 'M') + X + ' ' + y(v) + ' '; });
      if (hist.length) d += 'L' + (x0 + (hist.length - 1) * step + 14) + ' ' + y(hist[hist.length - 1]);
      o += '<path d="' + d + '" fill="none" stroke="' + PETROL + '" stroke-width="4" stroke-linejoin="round"/>';
      hist.forEach(function (v, q) {
        var X = x0 + q * step, last = q === hist.length - 1, done = last && sol.loops.length === 1;
        o += '<circle cx="' + X + '" cy="' + y(v) + '" r="5" fill="' + (done ? MUSTARD : TOMATO) + '" stroke="' + INK + '" stroke-width="2"/><text x="' + X + '" y="' + (y(v) - 9) + '" text-anchor="middle" font-size="11" font-weight="600" fill="' + INK + '">' + v + '</text>';
        o += '<text x="' + X + '" y="126" text-anchor="middle" font-size="9" fill="#6b7a80">' + (q === 0 ? 'R1+R2' : 'cut ' + q) + '</text>';
      });
      o += '<text x="' + x1 + '" y="137" text-anchor="end" font-size="9" fill="#6b7a80">solve →</text>';
      root.querySelector('#meter').innerHTML = o;
    }
    function cutsHtml() {
      return cuts.map(function (C, q) { return 'R3.' + (q + 1) + ' Σ<sub>i,j∈S' + (q + 1) + '</sub> x<sub>ij</sub> ≤ ' + (C.length - 1) + '  S' + (q + 1) + ' = {' + C.join(',') + '}<br>'; }).join('');
    }
    function selList() { return Object.keys(sel).map(Number).sort(function (a, b) { return a - b; }); }
    function inside(Sx) { var c = 0; for (var v = 0; v < K.n; v++) if (Sx.indexOf(v) >= 0 && Sx.indexOf(sol.succ[v]) >= 0) c++; return c; }
    function forbids(Sx) {
      return Sx.length === 2 ? 'Of the two directions ' + K.names[Sx[0]] + ' → ' + K.names[Sx[1]] + ' and back, the truck may drive at most <b>one</b>. The ping‑pong between them is gone; the truck has to reach and leave the pair via other cities.'
        : 'Among the one‑way connections between these ' + Sx.length + ' cities, the truck may use at most ' + (Sx.length - 1) + ': enough to drive through them in a line, one short of closing the loop.';
    }
    var auraSays = ['NEW ROUND TRIP: {Z} KM. LOOPS: {L}. CONFIDENCE 109 %.', 'CORRECTED PLAN: {Z} KM. LOOPS: {L}. THIS ONE IS DEFINITELY A TOUR.', 'RE‑SOLVED: {Z} KM. LOOPS: {L}. CONFIDENCE 101 %.', 'PLAN {Z} KM. LOOPS: {L}. AURA REQUESTS A SHORT REST.'];
    var vaneSays = ['Vane, on the wire: "Delete one loop and another hatches. Charming, isn\'t it?"', 'Vane: "Every cut costs you kilometres, dispatcher. I set that price."', 'Vane: "Still more than one loop. My backdoor is very thorough."', 'Vane: "How many subsets does Kranich have? Two thousand and thirty‑six. I have time."'];

    function render() {
      root.querySelector('#cuts').innerHTML = cutsHtml();
      meter(); draw();
      var nl = sol.loops.length, stage = cuts.length === 1 ? 1 : 2;
      if (phase === 'i0') {
        sel = {}; demo.forEach(function (v) { sel[v] = true; }); draw();
        task.innerHTML = E.stage(0) + '<p>AURA\'s plan: <b>' + nl + ' separate loops</b>, Z = <b>' + sol.obj + ' km</b>. Every city is entered once and left once, so R1 and R2 hold, yet no single truck can drive it.</p>' +
          '<div class="e9-box">Take the tomato loop ' + nmS(demo) + ' (circled): x<sub>' + demo[0] + demo[1] + '</sub> = 1 and x<sub>' + demo[1] + demo[0] + '</sub> = 1. The truck drives ' + K.D[demo[0]][demo[1]] + ' km there and ' + K.D[demo[0]][demo[1]] + ' km back, and never touches the depot.<br>' +
          '<b>S = {' + demo.join(', ') + '}</b>, |S| = ' + demo.length + ' cities. Connections the plan uses inside S: <b>' + inside(demo) + '</b>.</div><button class="btn" id="nx">Next ▸ write its cut</button>';
        task.querySelector('#nx').onclick = function () { phase = 'i1'; render(); };
      } else if (phase === 'i1') {
        task.innerHTML = E.stage(0) + '<div class="e9-box">A real tour drives <i>through</i> ' + nmS(demo) + ' as a line: enter one city, cross once to the other, leave. That uses |S| − 1 = ' + demo.length + ' − 1 = <b>' + (demo.length - 1) + '</b> connection inside S. AURA\'s loop uses ' + demo.length + '.<br>' +
          '<div class="big" style="margin:6px 0">x<sub>' + demo[0] + ',' + demo[1] + '</sub> + x<sub>' + demo[1] + ',' + demo[0] + '</sub> ≤ ' + (demo.length - 1) + '</div>In story terms: ' + forbids(demo) + ' Every real round trip still satisfies it.</div>' +
          '<button class="btn" id="nx">Next ▸ add the cut, AURA re‑solves</button>';
        task.querySelector('#nx').onclick = function () { S = demo.slice(); addCut(); };
      } else if (phase === 'pick') {
        var Sx = selList();
        task.innerHTML = E.stage(stage) + '<p>AURA\'s plan now has <b>' + nl + ' separate loops</b>, Z = <b>' + sol.obj + '</b> km.</p>' +
          (stage === 1 ? '<ol class="e9-scaf"><li>Find a <b>tomato</b> loop on the map: its cities are tinted, and it never touches the yellow depot square 0.</li><li>Click <b>every</b> city of that one loop, no more, no less. They form S.</li><li>Then press the button and state the cut.</li></ol>'
            : '<p>Click all cities of <b>one loop without the depot</b>. They form the subset S.</p>') +
          '<p class="mono">S = ' + (Sx.length ? '{' + Sx.join(', ') + '}' : '∅') + ' · |S| = ' + Sx.length + '</p>' +
          '<div class="row"><button class="btn" id="go"' + (Sx.length ? '' : ' disabled') + '>Write the cut for S ▸</button><button class="btn small ghost" id="clr">Clear</button></div>';
        task.querySelector('#go').onclick = checkS;
        task.querySelector('#clr').onclick = function () { sel = {}; api.fb(fb, '', ''); render(); };
      } else if (phase === 'rhs') {
        var terms = S.length === 2 ? 'x<sub>' + S[0] + ',' + S[1] + '</sub> + x<sub>' + S[1] + ',' + S[0] + '</sub>' : 'Σ<sub>i∈S</sub> Σ<sub>j∈S, j≠i</sub> x<sub>ij</sub>';
        task.innerHTML = E.stage(stage) + '<p>S = ' + setLabel(S) + ', |S| = ' + S.length + '. AURA\'s plan uses <b>' + inside(S) + '</b> connections inside S' + (S.length > 2 ? ' (of ' + S.length * (S.length - 1) + ' possible one‑way arcs)' : '') + '.</p>' +
          (stage === 1 ? '<p class="e9-scaf">A real tour drives through these ' + S.length + ' cities as a line: how many connections does a line through ' + S.length + ' cities have? That number is the most we can allow.</p>' : '') +
          eqBox('<div>Short‑cycle cut:</div><div class="eq" style="color:#1b1b1e">' + terms + ' ≤ <input class="num" id="rhs" inputmode="numeric" aria-label="right-hand side"></div>') +
          '<div class="row"><button class="btn" id="add">Add cut &amp; re‑solve ▸</button><button class="btn small ghost" id="back">Pick another S</button></div>';
        var inp = task.querySelector('#rhs');
        task.querySelector('#add').onclick = checkRhs;
        inp.onkeydown = function (e) { if (e.key === 'Enter') checkRhs(); };
        task.querySelector('#back').onclick = function () { phase = 'pick'; sel = {}; api.fb(fb, '', ''); render(); };
        inp.focus();
      } else if (phase === 'tour') {
        var t = [0], v = sol.succ[0]; while (v !== 0) { t.push(v); v = sol.succ[v]; } t.push(0);
        task.innerHTML = '<p><b>One loop left.</b> AURA\'s plan is now a real round trip through all 12 cities:</p><p class="mono" style="font-size:16px">' + t.join('‑') + ' = ' + sol.obj + ' km</p>' +
          '<p>Z climbed ' + hist.join(' → ') + ' km in ' + cuts.length + ' cuts. Adding a constraint to a minimisation can never lower Z, so every value on the way was a <b>lower bound</b>. 262 km was a bound, never a plan.</p>' +
          '<p class="muted">You needed only ' + cuts.length + ' of the 2 036 possible subsets S (|S| ≥ 2 among the 11 customers).</p>' +
          (cfg.mtz === false ? '<button class="btn" id="fin">File the tour ▸</button>' : '<button class="btn" id="fin">The Professor\'s other way ▸</button>');
        task.querySelector('#fin').onclick = function () { if (cfg.mtz === false) { phase = 'end'; api.fb(fb, '', ''); render(); } else { phase = 'mtz'; api.fb(fb, '', ''); render(); } };
      } else if (phase === 'mtz') {
        var Q = MTZQ[mq];
        task.innerHTML = eqBox('<div>R3 as Miller–Tucker–Zemlin:</div><div class="eq" style="color:#1b1b1e;font-size:17px">w<sub>i</sub> − w<sub>j</sub> + (|Λ|−1)·x<sub>ij</sub> ≤ |Λ|−2</div><div style="font-size:13px">∀ customers i ≠ j (here 1,…,11) · w<sub>i</sub> ∈ [1; |Λ|−1] real</div><div style="font-size:12px">The notes number the depot 1 and therefore write i, j ∈ {2,…,|Λ|}; with our depot 0 that set is the customers 1,…,11.</div>') +
          '<details class="e9"' + (mtzOpen ? ' open' : '') + ' id="mtzx"><summary>How to read MTZ</summary><ul>' +
          '<li><b>w<sub>i</sub></b> = position of customer i in the trip: the first customer after the depot gets w = 1, the next w = 2, … (textbooks often write u<sub>i</sub>). Real numbers are enough.</li>' +
          '<li><b>|Λ|</b> = number of cities including the depot, here 12. So positions run from 1 to |Λ| − 1 = 11.</li>' +
          '<li><b>The row is a switch</b> on x<sub>ij</sub>: if the truck drives i → j it turns into an order rule "j comes after i"; if not, it is so loose that any positions pass.</li>' +
          '<li>A loop that never visits the depot would need positions that keep rising and still return to where they started. That is impossible, so every short cycle dies, the subset cuts are not needed.</li></ul></details>' +
          '<p><b>Question ' + (mq + 1) + '/' + MTZQ.length + ':</b> ' + Q.q + '</p><div class="opts">' + Q.o.map(function (x, q) { return '<button class="opt" data-k="' + q + '">' + x[0] + '</button>'; }).join('') + '</div>';
        task.querySelector('#mtzx').ontoggle = function () { mtzOpen = this.open; };
        task.querySelectorAll('.opt').forEach(function (b) { b.onclick = function () { answer(+b.dataset.k, b); }; });
      } else {
        task.innerHTML = (cfg.mtz === false ? '' : '<p><b>Two ways to write R3.</b> The subset rule: one row per subset S, added only when AURA trips over it. MTZ: 11 · 10 = 110 rows and 11 position variables w, written once. Both cut off every short cycle; both leave the 314‑km tour.</p>') +
          E.recap({
            what: 'the shortest round trip Düsseldorf → all 11 customers → Düsseldorf: <b>' + K.OPT + ' km</b>. R1 + R2 alone gave <b>' + K.RELAX + ' km</b>, a lower bound made of six 2‑city loops, ' + (K.OPT - K.RELAX) + ' km too optimistic.',
            why: 'each cut forbids the loop AURA just built while every real tour still satisfies it (a tour crosses S as a line, |S| − 1 connections). So Z only rises, and the first plan with a single loop is the optimal tour.',
            drill: 'Formulate the TSP with R1, R2 and R3 (subset cut or MTZ), explain in words why R1 + R2 alone allow short cycles, and write the cut for a given loop.',
            pit: 'cutting the loop through the depot instead of a depot‑free one (by convention one cut per depot‑free loop is enough), writing ≤ |S| instead of ≤ |S| − 1 (the loop survives), or writing MTZ rows for the depot (the closing arc home becomes impossible).'
          }) + '<button class="btn" id="fin">Close the dossier ▸</button>';
        task.querySelector('#fin').onclick = function () { ro.disconnect(); api.done(); };
      }
      api.focus(task);
    }
    var MTZQ = [
      { q: 'Our instance has |Λ| = 12 cities. The row for arc (i;j) reads w<sub>i</sub> − w<sub>j</sub> + 11·x<sub>ij</sub> ≤ ?', o: [['10', 1, 'Right: |Λ| − 2 = 12 − 2 = 10.'], ['11', 0, 'That is |Λ| − 1, the coefficient of x<sub>ij</sub>. The right‑hand side is |Λ| − 2.'], ['12', 0, '|Λ| itself is too loose. The right‑hand side is |Λ| − 2 = 10.'], ['1', 0, 'No: check the standard form, the right‑hand side is |Λ| − 2.']] },
      { q: 'The truck drives i → j, so x<sub>ij</sub> = 1. What does the row say?', o: [['w<sub>i</sub> − w<sub>j</sub> ≤ −1, i.e. w<sub>j</sub> ≥ w<sub>i</sub> + 1: j comes later', 1, 'Exactly: 11 moves to the right, 10 − 11 = −1. With x<sub>ij</sub> = 0 the row is w<sub>i</sub> − w<sub>j</sub> ≤ 10, always true for w in [1; 11].'], ['w<sub>i</sub> = w<sub>j</sub>', 0, 'Move 11·x<sub>ij</sub> = 11 to the right side: w<sub>i</sub> − w<sub>j</sub> ≤ −1.'], ['Nothing: the row is switched off', 0, 'It is switched off when x<sub>ij</sub> = 0. With x<sub>ij</sub> = 1 it gives w<sub>i</sub> − w<sub>j</sub> ≤ −1.'], ['w<sub>i</sub> ≥ w<sub>j</sub> + 1', 0, 'Sign slip: w<sub>i</sub> − w<sub>j</sub> ≤ −1 means j is <i>later</i>, w<sub>j</sub> ≥ w<sub>i</sub> + 1.']] },
      { q: 'Why can AURA\'s old loop Essen → Bochum → Essen (5 → 4 → 5) not survive MTZ?', o: [['It would need w<sub>4</sub> ≥ w<sub>5</sub> + 1 and w<sub>5</sub> ≥ w<sub>4</sub> + 1 at once', 1, 'Yes: positions must strictly increase along every arc, and a loop comes back to where it began. Impossible.'], ['Essen and Bochum are too far apart', 0, 'Only 17 km. MTZ never looks at distances, only at positions.'], ['It breaks R1', 0, 'No, the 2‑city loop satisfies R1 and R2. That is the whole problem.'], ['It can: MTZ allows it', 0, 'Add the two rows for (5;4) and (4;5) and see: w<sub>4</sub> ≥ w<sub>5</sub> + 1 ≥ w<sub>4</sub> + 2.']] },
      { q: 'Why are MTZ rows written only for customers, never for the depot Düsseldorf?', o: [['The trip returns to the depot, so with the depot included the real tour would be a forbidden loop too', 1, 'Right. Positions start after the depot; the arc back home would need w<sub>0</sub> to be both first and last.'], ['To save paper', 0, 'It would also forbid every real tour. The trip must close at the depot.'], ['Because the depot has distance 0', 0, 'Distances play no part in MTZ. The issue is the closing arc back to the depot.'], ['Because w for the depot is fixed at 12', 0, 'There is no w for the depot in the standard model: i, j run over the customers only (here 1,…,11; the notes number the depot 1 and write {2,…,|Λ|}).']] }
    ];
    function answer(q, b) {
      var o = MTZQ[mq].o[q];
      if (!o[1]) { api.mistake(); b.classList.add('no'); return api.fb(fb, o[2], 'bad'); }
      mq++; api.fb(fb, o[2], 'good');
      if (mq >= MTZQ.length) phase = 'end';
      render();
    }
    function click(v) {
      if (phase !== 'pick') return;
      if (sel[v]) delete sel[v]; else sel[v] = true;
      api.fb(fb, '', ''); render();
    }
    function checkS() {
      var Sx = selList();
      if (!Sx.length) return;
      if (Sx.indexOf(0) >= 0) { return api.fb(fb, 'Convention: one cut per loop <b>without</b> the depot is enough, so S holds customers only. (A cut for a set that contains the depot would not be wrong, but it is not needed.) The loop through Düsseldorf is the truck\'s real trip; cut a loop that never sees the depot.', ''); }
      var hit = sol.loops.filter(function (L) { return L.length === Sx.length && L.every(function (v) { return sel[v]; }); })[0];
      if (hit) { S = Sx; phase = 'rhs'; api.fb(fb, 'S = ' + setLabel(S) + ' is a short cycle: ' + S.length + ' cities, ' + S.length + ' connections inside, no depot. Now the right‑hand side.', 'good'); return render(); }
      var c = inside(Sx);
      if (c === Sx.length) return api.fb(fb, 'That S holds several whole loops, so its cut would be valid, but take <b>one loop at a time</b>: S = the cities of a single tomato loop.', '');
      api.mistake();
      api.fb(fb, 'AURA uses only ' + c + ' connection' + (c === 1 ? '' : 's') + ' inside this S, so "≤ |S| − 1 = ' + (Sx.length - 1) + '" already holds: the cut would remove nothing. Select <b>exactly</b> the cities of one loop.', 'bad');
    }
    function checkRhs() {
      var raw = task.querySelector('#rhs').value.trim(), val = Number(raw);
      if (raw === '' || !isFinite(val)) return api.fb(fb, 'Type a number for the right‑hand side.', 'bad');
      if (val !== S.length - 1) {
        api.mistake();
        if (val >= S.length) return api.fb(fb, 'AURA\'s loop uses exactly ' + S.length + ' connections inside S. "≤ ' + val + '" still allows it. The loop needs |S| arcs, so the cut must allow <b>strictly fewer</b>.', 'bad');
        return api.fb(fb, 'Too tight. A real tour enters S, visits its ' + S.length + ' cities as a line and leaves: that line uses |S| − 1 = ' + (S.length - 1) + ' connections inside S. "≤ ' + val + '" would forbid real tours too.', 'bad');
      }
      addCut();
    }
    function addCut() {
      var Sc = S.slice();
      cuts.push(Sc);
      var prev = sol.obj;
      sol = K.solve(cuts);
      hist.push(sol.obj); sel = {}; S = null;
      var nl = sol.loops.length, r = cuts.length - 1;
      var story = 'Z rose ' + prev + ' → ' + sol.obj + ' km (+' + (sol.obj - prev) + ' km): ' + forbids(Sc).replace(/<\/?b>/g, '') + ' ';
      if (nl === 1) { phase = 'tour'; api.fb(fb, story + '<br>AURA: "ROUND TRIP: ' + sol.obj + ' KM. LOOPS: 1. CONFIDENCE … NOT REQUIRED. THE MODEL IS COMPLETE."', 'good'); }
      else {
        phase = 'pick';
        api.fb(fb, story + 'Still ' + nl + ' loops.<br>AURA: "' + auraSays[r % auraSays.length].replace('{Z}', sol.obj).replace('{L}', nl) + '" ' + vaneSays[r % vaneSays.length] +
          (cuts.length === 1 ? '<br><b>That was the first cut, shown in full.</b> The next one we do together.' : cuts.length === 2 ? '<br><b>From now on you cut alone.</b>' : ''), 'good');
      }
      render();
    }
    root.querySelector('#hint').onclick = function () {
      api.hint();
      if (phase === 'pick') {
        var cand = sol.loops.filter(function (L) { return L.indexOf(0) < 0; });
        api.fb(fb, 'Short cycles right now (no depot): ' + cand.map(function (L) { return '{' + L.join(',') + '}'; }).join(', ') + '. Pick any one of them.', '');
      } else if (phase === 'rhs') api.fb(fb, 'A tour may pass through S as a line: |S| cities, |S| − 1 connections. Right‑hand side = ' + S.length + ' − 1.', '');
      else if (phase === 'mtz') api.fb(fb, 'Plug x<sub>ij</sub> = 1 into the row and move the constant to the right‑hand side. |Λ| = 12.', '');
      else api.fb(fb, 'Nothing to hint here. Read and continue.', '');
    };
    render();
  };

  // ------------------------------------------------------------------ bonus / outlook: build a tour
  G.modes.tourbuild = function (root, cfg, api) {
    var tour = [0], mv = null, shown = '';
    root.innerHTML = '<div class="fig e9-fig" style="min-height:480px"><svg></svg></div><div class="panel"><span class="tag teal">Bonus · Outlook beyond the model</span>' +
      '<h2>Plan it with a pencil</h2>' +
      '<p style="margin:4px 0 6px">Click the cities on the map in visiting order, starting after Düsseldorf (0). The trip closes back at the depot by itself.</p>' +
      '<p class="mono" id="seq"></p><div class="fb" id="fb"></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn small ghost" id="undo">Undo</button><button class="btn small ghost" id="reset">Reset</button>' +
      '<button class="btn small dark" id="nn">Nearest neighbour (outlook)</button><button class="btn small dark" id="opt">2‑opt hint (outlook)</button></div>' +
      '<div class="row" style="margin-top:14px"><button class="btn" id="fin" disabled>File the bonus ▸</button></div>' + window.EduKit9.brief('tsp-build', 'Can you find a short round trip (in km) by hand, and how close to the proven 314 km do you get?', 'Pick the next city one at a time. Each click adds the road distance in km from the last city; the trip closes back at the depot by itself.', ['Start in Düsseldorf (0) and click the cities in the order the truck should visit them.', 'Read the running total in km under the title.', 'Compare with the optimum 314 km; optionally try the nearest‑neighbour rule and a 2‑opt move.']) +
      '<p class="muted" style="font-size:14px">Nearest neighbour and 2‑opt are <b>not part of the exact method</b>. They are a preview of heuristics; exercises want the model.</p></div>';
    var svg = root.querySelector('svg'), fb = root.querySelector('#fb');
    function complete() { return tour.length === K.n; }
    function draw() {
      var edges = [];
      for (var q = 0; q + 1 < tour.length; q++) edges.push({ a: tour[q], b: tour[q + 1], col: MUSTARD, label: K.D[tour[q]][tour[q + 1]] });
      if (complete()) edges.push({ a: tour[K.n - 1], b: 0, col: MUSTARD, label: K.D[tour[K.n - 1]][0] });
      if (mv) {
        edges = edges.map(function (e) { var hit = mv.out.some(function (p) { return (p[0] === e.a && p[1] === e.b) || (p[0] === e.b && p[1] === e.a); }); return hit ? { a: e.a, b: e.b, col: TOMATO, label: e.label } : e; });
        mv.inn.forEach(function (p) { edges.push({ a: p[0], b: p[1], col: TEAL, dash: true, label: K.D[p[0]][p[1]] }); });
      }
      var tint = {}; tour.forEach(function (v) { tint[v] = '#fde9b0'; });
      paint(svg, { edges: edges, tint: tint, onClick: click, legend: mv ? [[TEAL, 'new connections'], [TOMATO, 'remove']] : null });
    }
    var ro = new ResizeObserver(draw); ro.observe(svg);
    function render() {
      var len = K.tourLen(tour) - (complete() ? 0 : K.D[tour[tour.length - 1]][0]);
      root.querySelector('#seq').innerHTML = tour.join('‑') + (complete() ? '‑0' : '') + ' &nbsp;·&nbsp; ' + (complete() ? 'tour length <b>' + len + '</b> km' : 'so far ' + len + ' km, ' + (K.n - tour.length) + ' cities left');
      root.querySelector('#fin').disabled = !complete();
      draw();
    }
    function verdict() {
      var L = K.tourLen(tour);
      if (L === K.OPT) return api.fb(fb, (shown ? shown + '<br>' : '') + '<b>' + L + ' km: optimal.</b> The same length the subtour cuts proved. Nearest neighbour gets ' + K.NN + '.', 'good');
      api.fb(fb, (shown ? shown + '<br>' : '') + 'Your tour: <b>' + L + '</b> km. Proven optimum: 314 (gap ' + (L - K.OPT) + '). Nearest neighbour: 321. ' + (L < K.NN ? 'You beat the greedy rule.' : 'Try the 2‑opt hint.'), L < K.NN ? 'good' : '');
      shown = '';
    }
    function click(v) {
      if (complete()) return api.fb(fb, 'The tour is complete. Undo or Reset to change it.', '');
      if (tour.indexOf(v) >= 0) return api.fb(fb, K.names[v] + ' is already on the trip. Each city exactly once.', 'bad');
      tour.push(v); mv = null; api.fb(fb, '', '');
      if (complete()) verdict();
      render();
    }
    root.querySelector('#undo').onclick = function () { if (tour.length > 1) tour.pop(); mv = null; api.fb(fb, '', ''); render(); };
    root.querySelector('#reset').onclick = function () { tour = [0]; mv = null; api.fb(fb, '', ''); render(); };
    root.querySelector('#nn').onclick = function () {
      tour = K.nearest(0); mv = null;
      shown = '<b>Nearest neighbour</b> (outlook): always drive to the closest city not yet visited. Düsseldorf → Leverkusen 27 → Köln 18 → Wuppertal <b>64</b> → … The Köln → Wuppertal jump is the price of greed.';
      verdict(); render();
    };
    root.querySelector('#opt').onclick = function () {
      if (!complete()) return api.fb(fb, 'Finish a tour first. 2‑opt improves a complete tour.', '');
      if (mv) { tour = K.apply2opt(tour, mv); mv = null; shown = '2‑opt move applied.'; verdict(); return render(); }
      mv = K.best2opt(tour);
      if (!mv) return api.fb(fb, 'No 2‑opt move shortens this tour any more. (In general that does not prove optimality; here the subtour cuts already did.)', ''), render();
      api.fb(fb, '<b>2‑opt</b> (outlook): remove ' + mv.out.map(function (p) { return K.abbr[p[0]] + '–' + K.abbr[p[1]]; }).join(' and ') + ', reconnect ' + mv.inn.map(function (p) { return K.abbr[p[0]] + '–' + K.abbr[p[1]]; }).join(' and ') + ' (reverse the stretch between). Saves <b>' + mv.gain + '</b> km. Press the button again to apply.', '');
      render();
    };
    root.querySelector('#fin').onclick = function () { ro.disconnect(); api.done(); };
    render();
  };
})();
